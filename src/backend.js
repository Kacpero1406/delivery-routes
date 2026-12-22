import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApp, getApps, initializeApp } from 'firebase/app';
import * as FirebaseAuth from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getFirestore,
  initializeFirestore,
  onSnapshot,
  runTransaction,
  setDoc,
  updateDoc,
} from 'firebase/firestore';

const DRIVERS = 'drivers';
const LOCAL_DB_KEY = 'routes_local_db_v1';
const AUTH_RETRY_MS = 5000;

export function identityError(name, plate) {
  if (typeof name !== 'string' || name.trim().length < 1 || name.length > 100) {
    return 'Imię i nazwisko musi mieć od 1 do 100 znaków.';
  }
  if (typeof plate !== 'string' || plate.trim().length < 1 || plate.length > 20) {
    return 'Numer rejestracyjny musi mieć od 1 do 20 znaków.';
  }
  return null;
}

function invalid(message) {
  const err = new Error(message);
  err.code = 'invalid-argument';
  return err;
}

function checkFullDoc(data) {
  const msg = identityError(data?.name, data?.plate);
  if (msg) throw invalid(msg);
}

function checkPatch(patch) {
  if ('name' in patch || 'plate' in patch) {
    const msg = identityError('name' in patch ? patch.name : 'x', 'plate' in patch ? patch.plate : 'x');
    if (msg) throw invalid(msg);
  }
}

export function sanitize(value) {
  return JSON.parse(JSON.stringify(value === undefined ? null : value));
}

export function isFirebaseConfigured(config) {
  if (!config) return false;
  const required = ['apiKey', 'projectId', 'appId'];
  return required.every((key) => {
    const v = config[key];
    return typeof v === 'string' && v.trim() !== '' && !/^(TWOJ|YOUR)/i.test(v.trim());
  });
}

function createAuth(app) {
  try {
    const persistence = FirebaseAuth.getReactNativePersistence
      ? FirebaseAuth.getReactNativePersistence(AsyncStorage)
      : undefined;
    return persistence ? FirebaseAuth.initializeAuth(app, { persistence }) : FirebaseAuth.getAuth(app);
  } catch (e) {
    return FirebaseAuth.getAuth(app);
  }
}

function createCloudBackend(firebaseConfig) {
  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  const auth = createAuth(app);

  let authPromise = null;
  const ensureAuth = () => {
    if (!authPromise) {
      authPromise = (async () => {
        if (auth.authStateReady) await auth.authStateReady();
        if (auth.currentUser) return auth.currentUser;
        const cred = await FirebaseAuth.signInAnonymously(auth);
        return cred.user;
      })().catch((err) => {
        authPromise = null;
        throw err;
      });
    }
    return authPromise;
  };
  ensureAuth().catch(() => {});

  const listenWhenSignedIn = (start, onError) => {
    let unsubscribe = null;
    let cancelled = false;
    let timer = null;
    const attempt = () => {
      ensureAuth()
        .then(() => {
          if (!cancelled) unsubscribe = start();
        })
        .catch((err) => {
          if (cancelled) return;
          if (onError) onError(err);
          timer = setTimeout(attempt, AUTH_RETRY_MS);
        });
    };
    attempt();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      if (unsubscribe) unsubscribe();
    };
  };
  let db;
  try {
    db = initializeFirestore(app, { experimentalForceLongPolling: true });
  } catch (e) {
    db = getFirestore(app);
  }

  const driverRef = (id) => doc(db, DRIVERS, id);

  return {
    mode: 'cloud',
    projectId: firebaseConfig.projectId,
    supportsMeta: false,
    async getDriver(id) {
      await ensureAuth();
      const snap = await getDoc(driverRef(id));
      return snap.exists() ? { ...snap.data(), id: snap.id } : null;
    },
    async setDriver(id, data) {
      checkFullDoc(data);
      await ensureAuth();
      return setDoc(driverRef(id), sanitize({ ...data, id }));
    },
    async updateDriver(id, patch) {
      checkPatch(patch);
      await ensureAuth();
      return updateDoc(driverRef(id), sanitize(patch));
    },
    async deleteDriver(id) {
      await ensureAuth();
      return deleteDoc(driverRef(id));
    },
    async transactDriver(id, buildPatch) {
      await ensureAuth();
      return runTransaction(db, async (tx) => {
        const ref = driverRef(id);
        const snap = await tx.get(ref);
        if (!snap.exists()) {
          const err = new Error('Dokument pracownika nie istnieje.');
          err.code = 'not-found';
          throw err;
        }
        const current = { ...snap.data(), id: snap.id };
        const patch = buildPatch(current);
        if (!patch) return;
        checkPatch(patch);
        checkFullDoc({ name: patch.name ?? current.name, plate: patch.plate ?? current.plate });
        tx.update(ref, sanitize(patch));
      });
    },
    async transferRoute(fromId, toId, build) {
      await ensureAuth();
      return runTransaction(db, async (tx) => {
        const srcRef = driverRef(fromId);
        const dstRef = driverRef(toId);
        const srcSnap = await tx.get(srcRef);
        const dstSnap = await tx.get(dstRef);
        if (!srcSnap.exists()) {
          const err = new Error('Dokument pracownika nie istnieje.');
          err.code = 'not-found';
          throw err;
        }
        const src = { ...srcSnap.data(), id: srcSnap.id };
        const dst = dstSnap.exists() ? { ...dstSnap.data(), id: dstSnap.id } : null;
        const { src: srcPatch, dst: dstDoc } = build(src, dst);
        checkPatch(srcPatch);
        checkFullDoc({ name: srcPatch.name ?? src.name, plate: srcPatch.plate ?? src.plate });
        checkFullDoc(dstDoc);
        tx.set(dstRef, sanitize({ ...dstDoc, id: toId }));
        tx.update(srcRef, sanitize(srcPatch));
      });
    },
    subscribeDrivers(onNext, onError) {
      return listenWhenSignedIn(() => onSnapshot(
        collection(db, DRIVERS),
        { includeMetadataChanges: true },
        (snap) => {
          const pendingIds = [];
          const docs = snap.docs.map((d) => {
            if (d.metadata.hasPendingWrites) pendingIds.push(d.id);
            return { ...d.data(), id: d.id };
          });
          onNext(docs, { fromCache: snap.metadata.fromCache, pendingIds });
        },
        onError
      ), onError);
    },
    subscribeDriver(id, onNext, onError) {
      return listenWhenSignedIn(() => onSnapshot(
        driverRef(id),
        { includeMetadataChanges: true },
        (snap) =>
          onNext(snap.exists() ? { ...snap.data(), id: snap.id } : null, {
            fromCache: snap.metadata.fromCache,
            pending: snap.metadata.hasPendingWrites,
          }),
        onError
      ), onError);
    },
  };
}

function setByPath(target, path, value) {
  const keys = path.split('.');
  let node = target;
  for (let i = 0; i < keys.length - 1; i += 1) {
    if (node[keys[i]] == null || typeof node[keys[i]] !== 'object') node[keys[i]] = {};
    node = node[keys[i]];
  }
  node[keys[keys.length - 1]] = value;
}

function createLocalBackend() {
  let data = { drivers: {}, meta: null };
  let loaded = null;
  const listeners = new Set();

  const load = () => {
    if (!loaded) {
      loaded = AsyncStorage.getItem(LOCAL_DB_KEY)
        .then((raw) => {
          if (raw) {
            const parsed = JSON.parse(raw);
            data = { drivers: parsed.drivers || {}, meta: parsed.meta || null };
          }
        })
        .catch(() => {});
    }
    return loaded;
  };

  const emit = () => {
    AsyncStorage.setItem(LOCAL_DB_KEY, JSON.stringify(data)).catch(() => {});
    listeners.forEach((fn) => fn());
  };

  const copy = (v) => (v == null ? null : JSON.parse(JSON.stringify(v)));

  return {
    mode: 'local',
    projectId: null,
    supportsMeta: true,
    async getDriver(id) {
      await load();
      return copy(data.drivers[id]);
    },
    async setDriver(id, doc) {
      checkFullDoc(doc);
      await load();
      data.drivers[id] = sanitize({ ...doc, id });
      emit();
    },
    async updateDriver(id, patch) {
      checkPatch(patch);
      await load();
      if (!data.drivers[id]) throw new Error('Dokument pracownika nie istnieje.');
      const next = copy(data.drivers[id]);
      Object.entries(sanitize(patch)).forEach(([path, value]) => setByPath(next, path, value));
      data.drivers[id] = next;
      emit();
    },
    async deleteDriver(id) {
      await load();
      delete data.drivers[id];
      emit();
    },
    async transactDriver(id, buildPatch) {
      await load();
      if (!data.drivers[id]) throw new Error('Dokument pracownika nie istnieje.');
      const patch = buildPatch(copy(data.drivers[id]));
      if (!patch) return;
      checkPatch(patch);
      const next = copy(data.drivers[id]);
      Object.entries(sanitize(patch)).forEach(([path, value]) => setByPath(next, path, value));
      data.drivers[id] = next;
      emit();
    },
    async transferRoute(fromId, toId, build) {
      await load();
      if (!data.drivers[fromId]) throw new Error('Dokument pracownika nie istnieje.');
      const { src: srcPatch, dst: dstDoc } = build(copy(data.drivers[fromId]), copy(data.drivers[toId]));
      checkPatch(srcPatch);
      checkFullDoc(dstDoc);
      const nextSrc = copy(data.drivers[fromId]);
      Object.entries(sanitize(srcPatch)).forEach(([path, value]) => setByPath(nextSrc, path, value));
      data.drivers[toId] = sanitize({ ...dstDoc, id: toId });
      data.drivers[fromId] = nextSrc;
      emit();
    },
    async getMeta() {
      await load();
      return copy(data.meta);
    },
    async setMeta(meta) {
      await load();
      data.meta = { ...(data.meta || {}), ...sanitize(meta) };
      emit();
    },
    subscribeDrivers(onNext) {
      let active = true;
      const fn = () => active && onNext(Object.values(data.drivers).map(copy), { fromCache: false, pendingIds: [] });
      listeners.add(fn);
      load().then(fn);
      return () => {
        active = false;
        listeners.delete(fn);
      };
    },
    subscribeDriver(id, onNext) {
      let active = true;
      const fn = () => active && onNext(copy(data.drivers[id]), { fromCache: false, pending: false });
      listeners.add(fn);
      load().then(fn);
      return () => {
        active = false;
        listeners.delete(fn);
      };
    },
  };
}

export function createBackend(firebaseConfig) {
  if (isFirebaseConfigured(firebaseConfig)) {
    try {
      return { backend: createCloudBackend(firebaseConfig), error: null };
    } catch (e) {
      return {
        backend: createLocalBackend(),
        error: 'Nie udało się połączyć z serwerem. Dane są zapisywane tylko na tym telefonie.',
      };
    }
  }
  return { backend: createLocalBackend(), error: null };
}

export function isOfflineError(err) {
  return err?.code === 'unavailable' || err?.code === 'deadline-exceeded' || /offline/i.test(err?.message || '');
}

export function describeFirebaseError(err) {
  const code = err?.code || '';
  if (code === 'invalid-argument') return err.message;
  if (code === 'auth/network-request-failed' || isOfflineError(err)) {
    return 'Błąd połączenia z internetem. Zmiany zostaną wysłane po odzyskaniu sieci.';
  }
  if (code === 'not-found') return 'Pracownik nie istnieje (mógł zostać usunięty przez administratora).';
  if (code === 'permission-denied' || code.startsWith('auth/')) {
    return 'Brak połączenia z serwerem. Aplikacja ponawia próbę co kilka sekund – jeśli problem nie znika, skontaktuj się z biurem.';
  }
  return 'Błąd połączenia z serwerem. Spróbuj ponownie za chwilę.';
}
