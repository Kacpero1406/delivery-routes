import { START_BASE } from './theme';

const OSRM_URL = 'https://router.project-osrm.org/route/v1/driving/';
const ROAD_FACTOR = 1.3;
const TIMEOUT_MS = 8000;
const cache = new Map();

export function hasCoords(p) {
  if (!p || p.lat == null || p.lng == null || p.lat === '' || p.lng === '') return false;
  const lat = Number(String(p.lat).replace(',', '.'));
  const lng = Number(String(p.lng).replace(',', '.'));
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}

const toStop = (p) => ({ lat: Number(String(p.lat).replace(',', '.')), lng: Number(String(p.lng).replace(',', '.')) });

export function haversineKm(a, b) {
  const R = 6371;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

async function osrmKm(stops) {
  const coords = stops.map((s) => `${s.lng.toFixed(6)},${s.lat.toFixed(6)}`).join(';');
  const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS));
  const res = await Promise.race([fetch(`${OSRM_URL}${coords}?overview=false`), timeout]);
  if (!res.ok) return null;
  const json = await res.json();
  const meters = json?.code === 'Ok' ? json.routes?.[0]?.distance : null;
  return Number.isFinite(meters) ? meters / 1000 : null;
}

export async function estimateKm(stops) {
  if (stops.length < 2) return { km: 0, source: 'road' };
  const key = stops.map((s) => `${s.lat.toFixed(5)},${s.lng.toFixed(5)}`).join(';');
  if (cache.has(key)) return cache.get(key);
  let result = null;
  try {
    const km = await osrmKm(stops);
    if (km != null) result = { km, source: 'road' };
  } catch (e) {
  }
  if (!result) {
    let line = 0;
    for (let i = 1; i < stops.length; i += 1) line += haversineKm(stops[i - 1], stops[i]);
    return { km: line * ROAD_FACTOR, source: 'line' };
  }
  cache.set(key, result);
  return result;
}

export async function estimateFromBase(points) {
  const located = points.filter(hasCoords);
  const res = located.length ? await estimateKm([START_BASE, ...located.map(toStop)]) : { km: 0, source: 'road' };
  return { ...res, counted: located.length, missing: points.length - located.length };
}

export async function estimateLeg(previousPoints, point) {
  const prev = [...previousPoints].reverse().find(hasCoords);
  const from = prev ? toStop(prev) : START_BASE;
  const res = await estimateKm([from, toStop(point)]);
  return { ...res, fromName: prev ? prev.name : null };
}

export function formatKmEstimate(km) {
  const value = km < 10 ? Math.round(km * 10) / 10 : Math.round(km);
  return `~${String(value).replace('.', ',')} km`;
}

export function kmFieldValue(km) {
  return String(km > 0 ? Math.max(1, Math.round(km)) : 0);
}
