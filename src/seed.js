import { todayKey, uid } from './utils';

export const DEMO_DRIVER_ID = 'DW00000';

export function makePoint(overrides = {}) {
  return {
    id: uid('pt'),
    order: 0,
    systemNumber: '',
    name: '',
    street: '',
    postalCode: '',
    city: '',
    country: 'PL',
    lat: null,
    lng: null,
    timeWindow: '08:00-16:00',
    distanceKm: 0,
    driveMin: null,
    serviceMin: 15,
    waitMin: 0,
    weightKg: 0,
    orderNumber: '',
    cash: 0,
    phone: '',
    note: '',
    status: 'pending',
    doneAt: null,
    skippedAt: null,
    skipReason: '',
    ...overrides,
  };
}

export function newRoute({ date = todayKey(), plannedStart = '06:00', points = {} } = {}) {
  return {
    id: uid('rt'),
    date,
    plannedStart,
    plannedEnd: '',
    plannedDuration: '',
    totalKm: null,
    totalKg: null,
    status: 'planned',
    loginAt: null,
    finishedAt: null,
    declaredCash: null,
    savedAt: null,
    points,
  };
}

export function newDriverDoc({ id, name, plate, createdBy, loginAt = null, isDemo = false, route }) {
  const r = route || newRoute();
  if (loginAt) {
    r.loginAt = loginAt;
    r.status = 'active';
  }
  return {
    id,
    name,
    plate,
    createdBy,
    isDemo,
    createdAt: Date.now(),
    lastLoginAt: loginAt,
    route: r,
  };
}

export function pointsToMap(list) {
  const map = {};
  list.forEach((p, index) => {
    map[p.id] = { ...p, order: index };
  });
  return map;
}

export function buildDemoDriver() {
  const points = [
    makePoint({
      systemNumber: 'TEST-0000000001',
      name: 'Firma Przykładowa Sp. z o.o.',
      street: 'ul. Testowa 1',
      postalCode: '50-001',
      city: 'Wrocław',
      lat: 51.1101,
      lng: 17.0326,
      timeWindow: '08:00-12:00',
      distanceKm: 12,
      serviceMin: 15,
      weightKg: 120,
      orderNumber: 'ZAM/TEST/0001',
      cash: 250,
      phone: '+48000000000',
      note: 'Punkt testowy – przykładowa notatka od administratora',
    }),
    makePoint({
      systemNumber: 'TEST-0000000002',
      name: 'Hurtownia Testowa Sp. z o.o.',
      street: 'ul. Przykładowa 2',
      postalCode: '50-002',
      city: 'Wrocław',
      lat: 51.0985,
      lng: 17.0605,
      timeWindow: '09:00-14:00',
      distanceKm: 6,
      serviceMin: 20,
      weightKg: 80,
      orderNumber: 'ZAM/TEST/0002',
      cash: 0,
      phone: '',
      note: '',
    }),
  ];
  return newDriverDoc({
    id: DEMO_DRIVER_ID,
    name: 'Jan Testowy',
    plate: 'DW 00000',
    createdBy: 'seed',
    isDemo: true,
    route: newRoute({ points: pointsToMap(points) }),
  });
}
