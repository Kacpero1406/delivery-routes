const DAYS = ['Niedziela', 'Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota'];
const MONTHS_SHORT = ['STY', 'LUT', 'MAR', 'KWI', 'MAJ', 'CZE', 'LIP', 'SIE', 'WRZ', 'PAŹ', 'LIS', 'GRU'];
const MONTHS_GEN = [
  'stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca',
  'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia',
];

const DEFAULT_SPEED_KMH = 50;
const DEFAULT_SERVICE_MIN = 15;

export const pad = (n) => String(n).padStart(2, '0');

export const uid = (prefix = 'id') =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

export function todayKey(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function dateFromKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function formatDateDots(key) {
  const d = dateFromKey(key);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}

export function dayName(key) {
  return DAYS[dateFromKey(key).getDay()];
}

export function monthShort(key) {
  return MONTHS_SHORT[dateFromKey(key).getMonth()];
}

export function dayNumber(key) {
  return dateFromKey(key).getDate();
}

export function formatLongDate(key) {
  const d = dateFromKey(key);
  return `${d.getDate()} ${MONTHS_GEN[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatClock(ts, withSeconds = false) {
  if (!ts) return '--:--';
  const d = new Date(ts);
  const base = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return withSeconds ? `${base}:${pad(d.getSeconds())}` : base;
}

export function hhmmToMinutes(str) {
  if (!str || typeof str !== 'string') return null;
  const m = str.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

export function minutesToHHMM(total) {
  if (total == null || Number.isNaN(total)) return '--:--';
  const t = ((Math.round(total) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`;
}

export function durationHHMM(minutes) {
  if (minutes == null || minutes <= 0) return '--';
  const m = Math.round(minutes);
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

export function formatWorkTime(ms, withSeconds = true) {
  if (!ms || ms < 0) return withSeconds ? '00h 00m 00s' : '00h 00m';
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return withSeconds ? `${pad(h)}h ${pad(m)}m ${pad(s)}s` : `${pad(h)}h ${pad(m)}m`;
}

export function parseWindow(win) {
  if (!win) return null;
  const parts = String(win).split('-');
  if (parts.length !== 2) return null;
  const from = hhmmToMinutes(parts[0]);
  const to = hhmmToMinutes(parts[1]);
  if (from == null || to == null) return null;
  return { from, to };
}

export function isValidWindow(win) {
  const w = parseWindow(win);
  return !!w && w.to > w.from;
}

export function toNumber(value) {
  if (value == null || value === '') return 0;
  const n = Number(String(value).replace(',', '.').replace(/\s/g, ''));
  return Number.isFinite(n) ? n : 0;
}

export function formatPLN(value) {
  const n = Math.round(toNumber(value) * 100) / 100;
  const [int, dec] = n.toFixed(2).split('.');
  const spaced = int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${spaced},${dec} PLN`;
}

export function formatQty(value) {
  const n = Math.round(toNumber(value) * 10) / 10;
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ',');
}

export function formatAddress(p) {
  const parts = [p.city, p.street, p.postalCode, p.country || 'PL'].filter(Boolean);
  return parts.join(', ');
}

export function driveMinutesFor(point) {
  if (point.driveMin != null && point.driveMin !== '') return toNumber(point.driveMin);
  return Math.round((toNumber(point.distanceKm) / DEFAULT_SPEED_KMH) * 60);
}

export function serviceMinutesFor(point) {
  if (point.serviceMin != null && point.serviceMin !== '') return toNumber(point.serviceMin);
  return DEFAULT_SERVICE_MIN;
}

export function computeSchedule(route) {
  const start = hhmmToMinutes(route.plannedStart) ?? 360;
  let clock = start;
  const items = route.points.map((p) => {
    const eta = clock + driveMinutesFor(p);
    const win = parseWindow(p.timeWindow);
    const wait = toNumber(p.waitMin);
    const service = serviceMinutesFor(p);
    clock = eta + wait + service;
    return { id: p.id, eta, wait, service, outsideWindow: !!win && (eta < win.from || eta > win.to) };
  });
  const end = clock;
  return {
    start,
    end,
    duration: end - start,
    byId: Object.fromEntries(items.map((i) => [i.id, i])),
  };
}

export const isCompleted = (p) => p.status === 'completed' || p.status === 'done';

export function routeTotals(route) {
  const active = route.points;
  const sum = (arr, key) => arr.reduce((acc, p) => acc + toNumber(p[key]), 0);
  const done = active.filter(isCompleted);
  const skipped = active.filter((p) => p.status === 'skipped');
  return {
    stops: active.length,
    distanceKm: sum(active, 'distanceKm'),
    weightKg: sum(active, 'weightKg'),
    cashTotal: sum(active, 'cash'),
    cashFromDone: sum(done, 'cash'),
    cashSkipped: sum(skipped, 'cash'),
    doneCount: done.length,
    skippedCount: skipped.length,
    handledCount: done.length + skipped.length,
  };
}

export function normalizePlate(plate) {
  return String(plate || '').toUpperCase().replace(/\s+/g, '');
}

export function cleanPhone(phone) {
  return String(phone || '').replace(/[^\d+]/g, '');
}

export function formatPlate(plate) {
  return String(plate || '').toUpperCase().trim().replace(/\s+/g, ' ');
}

export function pointsOf(route) {
  const map = route?.points || {};
  return Object.values(map)
    .filter((p) => p && typeof p.name === 'string' && p.name !== '')
    .map((p) => (p.status === 'done' ? { ...p, status: 'completed' } : p))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

export function routeView(driver) {
  const route = driver?.route || {};
  return {
    ...route,
    points: pointsOf(route),
    vehicle: driver?.plate || driver?.id || '',
    driverName: driver?.name || '',
    date: route.date || todayKey(),
    plannedStart: route.plannedStart || '06:00',
    status: route.status || 'planned',
  };
}

export function formatNavAddress(p) {
  const cityPart = [p.postalCode, p.city].filter(Boolean).join(' ');
  return [p.street, cityPart, 'Polska'].filter(Boolean).join(', ');
}

export function parseDuration(value) {
  const str = String(value ?? '').trim().toLowerCase().replace(',', '.');
  if (!str) return null;
  let m = str.match(/^(\d{1,2}):(\d{2})$/);
  if (m) return Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : null;
  m = str.match(/^(?:(\d+(?:\.\d+)?)\s*h)?\s*(?:(\d+)\s*(?:m|min))?$/);
  if (m && (m[1] || m[2])) return Math.round(Number(m[1] || 0) * 60 + Number(m[2] || 0));
  return null;
}

const hasValue = (v) => v != null && String(v).trim() !== '';

export function routeSummary(route) {
  const schedule = computeSchedule(route);
  const totals = routeTotals(route);
  const start = schedule.start;
  let end = schedule.end;
  let duration = schedule.duration;
  const manualEnd = hhmmToMinutes(route.plannedEnd);
  const manualDuration = parseDuration(route.plannedDuration);
  if (manualEnd != null) {
    end = manualEnd;
    duration = (((manualEnd - start) % 1440) + 1440) % 1440;
  } else if (manualDuration != null) {
    duration = manualDuration;
    end = start + manualDuration;
  }
  return {
    schedule,
    totals,
    start,
    end,
    duration,
    distanceKm: hasValue(route.totalKm) ? toNumber(route.totalKm) : totals.distanceKm,
    weightKg: hasValue(route.totalKg) ? toNumber(route.totalKg) : totals.weightKg,
    manual: {
      time: manualEnd != null || manualDuration != null,
      km: hasValue(route.totalKm),
      kg: hasValue(route.totalKg),
    },
  };
}

export function cashSettlement(route) {
  const totals = routeTotals(route);
  const completed = route.status === 'completed';
  const declared = route.declaredCash;
  const required = Math.round((totals.cashTotal - totals.cashSkipped) * 100) / 100;
  const diff = completed && declared != null ? Math.round((toNumber(declared) - required) * 100) / 100 : 0;
  return { totals, completed, declared, required, diff, mismatch: completed && Math.abs(diff) >= 0.01 };
}
