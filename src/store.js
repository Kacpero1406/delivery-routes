import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ADMIN_LOGIN, ADMIN_PASSWORD } from './theme';
import { createBackend, describeFirebaseError, identityError, isOfflineError } from './backend';
import { buildDemoDriver, DEMO_DRIVER_ID, newDriverDoc, newRoute, pointsToMap } from './seed';
import { formatPlate, normalizePlate, pointsOf, todayKey, toNumber } from './utils';

const SESSION_KEY = 'routes_session_v1';
const STATUS_FIELDS = ['status', 'doneAt', 'skippedAt', 'skipReason'];

function buildRouteSavePatch(live, { date, plannedStart, plannedEnd = '', plannedDuration = '', totalKm = null, totalKg = null, points }) {
  const livePoints = live?.route?.points || {};
  const merged = points.map((p) => {
    const remote = livePoints[p.id];
    const statusFields = {};
    STATUS_FIELDS.forEach((f) => {
      statusFields[f] = remote && remote.name ? remote[f] ?? null : p[f] ?? null;
    });
    if (!statusFields.status) statusFields.status = 'pending';
    if (statusFields.skipReason == null) statusFields.skipReason = '';
    return { ...p, ...statusFields };
  });
  const params = { date, plannedStart, plannedEnd, plannedDuration, totalKm, totalKg, savedAt: Date.now() };
  if (!live?.route?.id) {
    return { route: { ...newRoute({ date, plannedStart }), ...(live?.route || {}), ...params, points: pointsToMap(merged) } };
  }
  const patch = { 'route.points': pointsToMap(merged) };
  Object.entries(params).forEach(([k, v]) => {
    patch[`route.${k}`] = v;
  });
  return patch;
}

const AppContext = createContext(null);

export function AppProvider({ firebaseConfig, children }) {
  const [{ backend, error: initError }] = useState(() => createBackend(firebaseConfig));
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState(null);
  const [drivers, setDrivers] = useState([]);
  const [driversLoaded, setDriversLoaded] = useState(false);
  const [myDriver, setMyDriver] = useState(undefined);
  const [sync, setSync] = useState({ fromCache: false, pendingIds: [], pending: false });
  const [dbError, setDbError] = useState(initError);
  const driversRef = useRef([]);
  driversRef.current = drivers;
  const myDriverRef = useRef(null);
  myDriverRef.current = myDriver;

  const reportError = useCallback((err) => setDbError(describeFirebaseError(err)), []);
  const connErrorRef = useRef(null);
  const reportConnError = useCallback((err) => {
    const message = describeFirebaseError(err);
    connErrorRef.current = message;
    setDbError(message);
  }, []);
  const connected = useCallback((fromCache) => {
    if (fromCache || !connErrorRef.current) return;
    const message = connErrorRef.current;
    connErrorRef.current = null;
    setDbError((current) => (current === message ? null : current));
  }, []);
  const run = useCallback(
    (promise) =>
      Promise.resolve(promise).catch((err) => {
        reportError(err);
        throw err;
      }),
    [reportError]
  );
  const fire = useCallback((promise) => {
    run(promise).catch(() => {});
  }, [run]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(SESSION_KEY);
        if (raw && !cancelled) setSession(JSON.parse(raw));
      } catch (e) {
      }
      if (!cancelled) setReady(true);
      if (!backend.supportsMeta) return;
      try {
        const meta = await backend.getMeta();
        if (!meta?.seeded) {
          const existing = await backend.getDriver(DEMO_DRIVER_ID);
          if (!existing) await backend.setDriver(DEMO_DRIVER_ID, buildDemoDriver());
          await backend.setMeta({ seeded: true, seededAt: Date.now() });
        }
      } catch (err) {
        if (err?.code === 'permission-denied') reportError(err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [backend, reportError]);

  useEffect(() => {
    if (!ready) return;
    if (session) AsyncStorage.setItem(SESSION_KEY, JSON.stringify(session)).catch(() => {});
    else AsyncStorage.removeItem(SESSION_KEY).catch(() => {});
  }, [session, ready]);

  const role = session?.role;
  const sessionDriverId = session?.driverId;
  useEffect(() => {
    if (role === 'admin') {
      setDriversLoaded(false);
      return backend.subscribeDrivers(
        (docs, meta) => {
          setDrivers(docs.sort((a, b) => String(a.name).localeCompare(String(b.name), 'pl')));
          setDriversLoaded(true);
          setSync({ fromCache: meta.fromCache, pendingIds: meta.pendingIds, pending: meta.pendingIds.length > 0 });
          connected(meta.fromCache);
        },
        reportConnError
      );
    }
    if (role === 'driver' && sessionDriverId) {
      setMyDriver(undefined);
      return backend.subscribeDriver(
        sessionDriverId,
        (docData, meta) => {
          setMyDriver(docData);
          setSync({ fromCache: meta.fromCache, pendingIds: [], pending: meta.pending });
          connected(meta.fromCache);
        },
        reportConnError
      );
    }
    setDrivers([]);
    setMyDriver(undefined);
    return undefined;
  }, [backend, role, sessionDriverId, reportConnError, connected]);

  const loginDriver = useCallback(
    async (nameRaw, plateRaw) => {
      const name = nameRaw.trim().replace(/\s+/g, ' ');
      const plate = formatPlate(plateRaw);
      const id = normalizePlate(plateRaw);
      const now = Date.now();
      const invalidMsg = identityError(name, plate);
      if (invalidMsg) return { ok: false, error: invalidMsg };
      try {
        const existing = await backend.getDriver(id);
        if (existing) {
          const patch = { name, plate, lastLoginAt: now };
          if (!existing.route) patch.route = newRoute();
          fire(backend.updateDriver(id, patch));
        } else {
          fire(backend.setDriver(id, newDriverDoc({ id, name, plate, createdBy: 'self' })));
        }
        setSession({ role: 'driver', driverId: id, driverName: name, plate, loginAt: now });
        return { ok: true };
      } catch (err) {
        return { ok: false, error: describeFirebaseError(err) };
      }
    },
    [backend, fire]
  );

  const loginAdmin = useCallback((login, password) => {
    if (login.trim() === ADMIN_LOGIN && password === ADMIN_PASSWORD) {
      setSession({ role: 'admin', login: ADMIN_LOGIN, loginAt: Date.now() });
      return true;
    }
    return false;
  }, []);

  const logout = useCallback(() => setSession(null), []);

  const pointPatch = (pointId, fields) => {
    const patch = {};
    Object.entries(fields).forEach(([k, v]) => {
      patch[`route.points.${pointId}.${k}`] = v;
    });
    return patch;
  };

  const startRoute = useCallback(() => {
    if (!sessionDriverId) return;
    const now = Date.now();
    const buildPatch = (live) =>
      live?.route?.loginAt || live?.route?.status === 'completed'
        ? null
        : { 'route.loginAt': now, 'route.status': 'active' };
    const write = backend.transactDriver(sessionDriverId, buildPatch).catch((err) => {
      if (!isOfflineError(err)) throw err;
      const patch = buildPatch(myDriverRef.current);
      return patch ? backend.updateDriver(sessionDriverId, patch) : undefined;
    });
    fire(write);
  }, [backend, fire, sessionDriverId]);

  const markPointDone = useCallback(
    (pointId) =>
      fire(
        backend.updateDriver(
          sessionDriverId,
          pointPatch(pointId, { status: 'completed', doneAt: Date.now(), skippedAt: null, skipReason: '' })
        )
      ),
    [backend, fire, sessionDriverId]
  );

  const skipPoint = useCallback(
    (pointId, reason) =>
      fire(
        backend.updateDriver(
          sessionDriverId,
          pointPatch(pointId, { status: 'skipped', skippedAt: Date.now(), skipReason: reason.trim(), doneAt: null })
        )
      ),
    [backend, fire, sessionDriverId]
  );

  const resetPointStatus = useCallback(
    (pointId) =>
      fire(
        backend.updateDriver(
          sessionDriverId,
          pointPatch(pointId, { status: 'pending', doneAt: null, skippedAt: null, skipReason: '' })
        )
      ),
    [backend, fire, sessionDriverId]
  );

  const finishRoute = useCallback(
    (declaredCash) =>
      fire(
        backend.updateDriver(sessionDriverId, {
          'route.status': 'completed',
          'route.finishedAt': Date.now(),
          'route.declaredCash': toNumber(declaredCash),
        })
      ),
    [backend, fire, sessionDriverId]
  );

  const addDriver = useCallback(
    async (nameRaw, plateRaw) => {
      const name = nameRaw.trim().replace(/\s+/g, ' ');
      const id = normalizePlate(plateRaw);
      const invalidMsg = identityError(name, formatPlate(plateRaw));
      if (invalidMsg) return { ok: false, error: invalidMsg };
      try {
        const existing = await backend.getDriver(id);
        if (existing) return { ok: false, error: `Pracownik z pojazdem ${id} już istnieje (${existing.name}).` };
        fire(backend.setDriver(id, newDriverDoc({ id, name, plate: formatPlate(plateRaw), createdBy: 'admin' })));
        return { ok: true, id };
      } catch (err) {
        return { ok: false, error: describeFirebaseError(err) };
      }
    },
    [backend, fire]
  );

  const deleteDriver = useCallback((id) => fire(backend.deleteDriver(id)), [backend, fire]);

  const deleteDemoData = useCallback(() => {
    driversRef.current.filter((d) => d.isDemo).forEach((d) => fire(backend.deleteDriver(d.id)));
  }, [backend, fire]);

  const saveRoute = useCallback(
    (driverId, args) => {
      const buildPatch = (live) => buildRouteSavePatch(live, args);
      const write = backend.transactDriver(driverId, buildPatch).catch((err) => {
        if (!isOfflineError(err)) throw err;
        const live = driversRef.current.find((d) => d.id === driverId);
        return backend.updateDriver(driverId, buildPatch(live));
      });
      return run(write);
    },
    [backend, run]
  );

  const startNewRoute = useCallback(
    (driverId, { date = todayKey(), plannedStart = '06:00' } = {}) =>
      run(backend.updateDriver(driverId, { route: newRoute({ date, plannedStart }) })),
    [backend, run]
  );

  const reopenRoute = useCallback(
    (driverId) => {
      const live = driversRef.current.find((d) => d.id === driverId);
      return run(
        backend.updateDriver(driverId, {
          'route.status': live?.route?.loginAt ? 'active' : 'planned',
          'route.finishedAt': null,
          'route.declaredCash': null,
        })
      );
    },
    [backend, run]
  );

  const handoverRoute = useCallback(
    async (fromId, nameRaw, plateRaw) => {
      const name = String(nameRaw || '').trim().replace(/\s+/g, ' ');
      const plate = formatPlate(plateRaw || '');
      const toId = normalizePlate(plateRaw || '');
      const invalidMsg = identityError(name, plate);
      if (invalidMsg) return { ok: false, error: invalidMsg };
      const at = Date.now();
      const entry = (src) => ({ at, fromName: src.name || '', fromPlate: src.plate || src.id, toName: name, toPlate: plate });
      const userError = (message) => Object.assign(new Error(message), { code: 'invalid-argument' });
      try {
        if (toId === fromId) {
          await backend.transactDriver(fromId, (live) => ({
            name,
            plate,
            'route.handovers': [...(live.route?.handovers || []), entry(live)],
          }));
        } else {
          await backend.transferRoute(fromId, toId, (src, dst) => {
            if (!src.route) throw userError('Ten pracownik nie ma trasy do przekazania.');
            if (dst?.route && dst.route.status !== 'completed' && pointsOf(dst.route).length > 0) {
              throw userError(
                `${dst.name} (${dst.plate || dst.id}) ma już przypisaną niezakończoną trasę. Najpierw ją zakończ albo wyczyść przyciskiem „NOWA TRASA”.`
              );
            }
            const route = { ...src.route, handovers: [...(src.route.handovers || []), entry(src)] };
            const dstDoc = dst
              ? { ...dst, name, plate, route }
              : newDriverDoc({ id: toId, name, plate, createdBy: 'admin', route });
            const emptyRoute = newRoute({ date: src.route.date, plannedStart: src.route.plannedStart || '06:00' });
            return { src: { route: emptyRoute }, dst: dstDoc };
          });
        }
        return { ok: true, id: toId };
      } catch (err) {
        return { ok: false, error: describeFirebaseError(err) };
      }
    },
    [backend]
  );

  const clearError = useCallback(() => setDbError(null), []);

  const value = useMemo(
    () => ({
      ready,
      mode: backend.mode,
      projectId: backend.projectId,
      session,
      drivers,
      driversLoaded,
      myDriver,
      myPoints: myDriver ? pointsOf(myDriver.route) : [],
      sync,
      dbError,
      clearError,
      loginDriver,
      loginAdmin,
      logout,
      startRoute,
      markPointDone,
      skipPoint,
      resetPointStatus,
      finishRoute,
      addDriver,
      deleteDriver,
      deleteDemoData,
      saveRoute,
      startNewRoute,
      reopenRoute,
      handoverRoute,
    }),
    [
      ready, backend, session, drivers, driversLoaded, myDriver, sync, dbError, clearError, loginDriver,
      loginAdmin, logout, startRoute, markPointDone, skipPoint, resetPointStatus, finishRoute, addDriver,
      deleteDriver, deleteDemoData, saveRoute, startNewRoute, reopenRoute, handoverRoute,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
