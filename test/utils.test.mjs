import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cashSettlement, computeSchedule, formatPLN, hhmmToMinutes, normalizePlate, parseDuration, routeTotals,
} from '../src/utils.js';

const point = (over) => ({ id: 'a', status: 'pending', distanceKm: 0, weightKg: 0, cash: 0, serviceMin: 15, ...over });

test('godziny i czas trwania', () => {
  assert.equal(hhmmToMinutes('06:30'), 390);
  assert.equal(hhmmToMinutes('25:00'), null);
  assert.equal(parseDuration('5h 30m'), 330);
  assert.equal(parseDuration('5,5h'), 330);
  assert.equal(parseDuration('abc'), null);
});

test('numer rejestracyjny bez spacji i wielkimi literami', () => {
  assert.equal(normalizePlate(' dw 00000 '), 'DW00000');
});

test('kwoty po polsku', () => {
  assert.equal(formatPLN(1234.5), '1 234,50 PLN');
});

test('harmonogram oznacza przyjazd poza oknem dostawy', () => {
  const s = computeSchedule({
    plannedStart: '06:00',
    points: [point({ id: 'a', driveMin: 30, timeWindow: '08:00-12:00' }), point({ id: 'b', driveMin: 120, timeWindow: '08:00-12:00' })],
  });
  assert.equal(s.byId.a.eta, 390);
  assert.equal(s.byId.a.outsideWindow, true);
  assert.equal(s.byId.b.eta, 525);
  assert.equal(s.byId.b.outsideWindow, false);
});

test('rozliczenie gotówki pomija punkty pominięte', () => {
  const route = {
    status: 'completed', declaredCash: 100,
    points: [point({ status: 'completed', cash: 100 }), point({ id: 'b', status: 'skipped', cash: 50 })],
  };
  assert.equal(routeTotals(route).cashTotal, 150);
  assert.equal(cashSettlement(route).required, 100);
  assert.equal(cashSettlement(route).mismatch, false);
  assert.equal(cashSettlement({ ...route, declaredCash: 90 }).diff, -10);
});
