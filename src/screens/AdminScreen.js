import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, START_BASE, modalAnimation } from '../theme';
import { useApp } from '../store';
import { makePoint } from '../seed';
import { appAlert } from '../dialog';
import { estimateFromBase, estimateLeg, formatKmEstimate, hasCoords, kmFieldValue } from '../distance';
import {
  cashSettlement,
  cleanPhone,
  dateFromKey,
  durationHHMM,
  formatAddress,
  formatClock,
  formatDateDots,
  formatPLN,
  formatQty,
  formatWorkTime,
  hhmmToMinutes,
  isCompleted,
  isValidWindow,
  minutesToHHMM,
  normalizePlate,
  parseDuration,
  routeSummary,
  routeTotals,
  routeView,
  todayKey,
  toNumber,
} from '../utils';
import { AppHeader, Field, Footer, GreenButton, ModeBanner, YellowBar } from '../components/common';
import PdfButton from '../components/PdfButton';

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

function tomorrowKey() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return todayKey(d);
}

function isValidDateKey(key) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const d = dateFromKey(key);
  return todayKey(d) === key;
}

const cashCheck = cashSettlement;

const STATUS = {
  planned: { text: 'Zaplanowana', color: COLORS.textMuted },
  active: { text: 'W trasie', color: COLORS.blue },
  completed: { text: 'Zakończona', color: COLORS.green },
};

function DriverTile({ driver, now, onOpen, onDelete, pending }) {
  const route = routeView(driver);
  const summary = routeSummary(route);
  const { totals, completed, declared, required, diff, mismatch } = cashCheck(route);
  const started = !!route.loginAt;
  const workMs = started ? (route.finishedAt || now) - route.loginAt : 0;
  const status = !started && !completed ? { text: 'Nie rozpoczęta', color: COLORS.textMuted } : STATUS[route.status] || STATUS.planned;
  const skipped = route.points.filter((p) => p.status === 'skipped');

  return (
    <Pressable
      onPress={onOpen}
      style={({ pressed }) => [styles.tile, mismatch && styles.tileAlarm, pressed && { opacity: 0.9 }]}
    >
      <View style={styles.tileHead}>
        <MaterialCommunityIcons name="account-circle" size={42} color={COLORS.silver} />
        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text style={styles.tileName}>
            {driver.name || '— bez nazwy —'}
            {driver.isDemo ? '  (konto testowe)' : ''}
          </Text>
          <Text style={styles.tileSub}>
            {driver.plate || driver.id} • trasa {formatDateDots(route.date)}
            {driver.createdBy === 'self' ? ' • dodał się sam' : ''}
          </Text>
        </View>
        <View style={[styles.chip, { borderColor: status.color }]}>
          {route.status === 'active' && <View style={[styles.liveDot, { backgroundColor: status.color }]} />}
          <Text style={[styles.chipText, { color: status.color }]}>{status.text}</Text>
        </View>
      </View>

      <View style={styles.grid}>
        <Info label="Rozpoczęcie pracy" icon="timer-outline" value={started ? formatClock(route.loginAt) : '--:--'} />
        <Info
          label={completed ? 'Łączny czas pracy' : 'Czas pracy (na żywo)'}
          icon={completed ? 'clock-check-outline' : 'timer-sand'}
          color={completed ? COLORS.green : COLORS.blue}
          value={started ? formatWorkTime(workMs, !completed) : '--'}
        />
        <Info
          label="Zakończenie trasy"
          icon="flag-checkered"
          color={completed ? COLORS.green : COLORS.yellow}
          value={completed ? formatClock(route.finishedAt) : started ? 'W trasie' : '--'}
        />
        <Info label="Postęp" icon="map-marker-check" color={COLORS.text} value={`${totals.handledCount}/${totals.stops} punktów`} />
      </View>

      <Text style={styles.tileParams}>
        Trasa {minutesToHHMM(summary.start)}–{minutesToHHMM(summary.end)} ({durationHHMM(summary.duration)}) •{' '}
        {formatQty(summary.distanceKm)} km • {formatQty(summary.weightKg)} kg
      </Text>
      <HandoverNote route={route} />

      <View style={styles.track}>
        <View style={[styles.fill, { width: `${totals.stops ? (totals.doneCount / totals.stops) * 100 : 0}%` }]} />
        <View
          style={[
            styles.fill,
            { backgroundColor: COLORS.red, width: `${totals.stops ? (totals.skippedCount / totals.stops) * 100 : 0}%` },
          ]}
        />
      </View>

      <View style={[styles.cashBox, mismatch && styles.cashAlarm]}>
        <Text style={styles.cashTitle}>{mismatch ? '⚠ ALARM – NIEZGODNOŚĆ GOTÓWKI' : 'Gotówka'}</Text>
        <View style={{ flexDirection: 'row', marginTop: 6 }}>
          <CashCell label="Gotówka wymagana (suma z punktów)" value={formatPLN(required)} />
          <CashCell
            label="Gotówka pobrana (wpisana przez kierowcę)"
            value={completed && declared != null ? formatPLN(declared) : 'Oczekuje…'}
            color={mismatch ? '#FF6B6B' : COLORS.text}
          />
        </View>
        {totals.cashSkipped > 0 && (
          <Text style={styles.tileParams}>Kwota z pominiętych punktów nie jest wliczana ({formatPLN(totals.cashSkipped)}).</Text>
        )}
        {mismatch && (
          <Text style={styles.cashDiff}>
            Różnica: {diff > 0 ? '+' : ''}
            {formatPLN(diff)} ({diff < 0 ? 'brakuje gotówki' : 'nadwyżka'})
          </Text>
        )}
        {completed && !mismatch && <Text style={styles.cashOk}>✔ Kwota pobrana zgodna z wymaganą</Text>}
      </View>

      {skipped.length > 0 && (
        <View style={styles.skippedBox}>
          <Text style={styles.skippedTitle}>Pominięte punkty ({skipped.length})</Text>
          {skipped.map((p) => (
            <Text key={p.id} style={styles.skippedItem}>
              <Text style={{ color: COLORS.text, fontWeight: '600' }}>
                {route.points.indexOf(p) + 1}. {p.name} • {formatClock(p.skippedAt)}
              </Text>
              {'\n'}Powód: {p.skipReason || '—'}
            </Text>
          ))}
        </View>
      )}

      <PdfButton driver={driver} style={{ marginTop: 12, minHeight: 44 }} />

      <View style={styles.tileFoot}>
        <Text style={styles.tileHint}>
          {pending ? '⏳ Wysyłanie zmian…' : 'Dotknij, aby edytować trasę'}
        </Text>
        <Pressable onPress={onDelete} hitSlop={10} style={styles.trash}>
          <MaterialCommunityIcons name="trash-can-outline" size={22} color={COLORS.red} />
        </Pressable>
      </View>
    </Pressable>
  );
}

function HandoverNote({ route }) {
  const list = route.handovers || [];
  if (!list.length) return null;
  const last = list[list.length - 1];
  return (
    <Text style={[styles.tileParams, { color: COLORS.blue }]}>
      ⇄ Trasa przekazana {formatClock(last.at)}: {last.fromName} ({last.fromPlate}) → {last.toName} ({last.toPlate})
      {list.length > 1 ? ` • przekazań: ${list.length}` : ''}
    </Text>
  );
}

function Info({ label, value, icon, color = COLORS.green }) {
  return (
    <View style={styles.infoCell}>
      <Text style={styles.infoLabel}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <MaterialCommunityIcons name={icon} size={18} color={color} />
        <Text style={[styles.infoValue, color !== COLORS.green && { color }]}>{value}</Text>
      </View>
    </View>
  );
}

function CashCell({ label, value, color = COLORS.text }) {
  return (
    <View style={{ flex: 1, paddingRight: 6 }}>
      <Text style={styles.cashLabel}>{label}</Text>
      <Text style={[styles.cashValue, { color }]}>{value}</Text>
    </View>
  );
}

function AddDriverModal({ visible, onClose }) {
  const { addDriver } = useApp();
  const [name, setName] = useState('');
  const [plate, setPlate] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  useEffect(() => {
    if (visible) {
      setName('');
      setPlate('');
      setError('');
      setBusy(false);
    }
  }, [visible]);

  const submit = async () => {
    if (inFlight.current) return;
    if (name.trim().split(/\s+/).length < 2) {
      setError('Podaj imię i nazwisko pracownika.');
      return;
    }
    if (!/^[A-Z0-9]{4,10}$/.test(normalizePlate(plate))) {
      setError('Podaj poprawny numer rejestracyjny (4–10 liter i cyfr).');
      return;
    }
    inFlight.current = true;
    setBusy(true);
    const result = await addDriver(name, plate);
    setBusy(false);
    inFlight.current = false;
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onClose(result.id);
  };

  return (
    <Modal visible={visible} transparent animationType={modalAnimation('fade')} onRequestClose={() => onClose(null)} statusBarTranslucent>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.sheet}>
          <View style={styles.sheetHead}>
            <Text style={styles.sheetTitle}>+ Dodaj Pracownika</Text>
            <Pressable onPress={() => onClose(null)} hitSlop={12}>
              <MaterialCommunityIcons name="close" size={26} color={COLORS.textMuted} />
            </Pressable>
          </View>
          <Field label="Imię i Nazwisko" placeholder="np. Jan Testowy" value={name} onChangeText={setName} autoCapitalize="words" maxLength={100} />
          <Field
            label="Numer rejestracyjny pojazdu"
            placeholder="np. DW 00000"
            value={plate}
            onChangeText={(t) => setPlate(t.toUpperCase())}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={20}
          />
          {!!plate && <Text style={styles.hint}>ID w bazie: {normalizePlate(plate)}</Text>}
          {!!error && <Text style={styles.error}>{error}</Text>}
          <GreenButton
            icon="account-plus"
            label={busy ? 'Zapisywanie…' : 'Dodaj pracownika'}
            onPress={submit}
            disabled={busy}
            style={{ flex: 0, marginTop: 6 }}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const EMPTY_FORM = {
  name: '',
  street: '',
  postalCode: '',
  city: '',
  lat: '',
  lng: '',
  timeWindow: '08:00-16:00',
  distanceKm: '',
  serviceMin: '15',
  weightKg: '',
  orderNumber: '',
  cash: '0',
  phone: '',
  note: '',
  systemNumber: '',
};

const NUMERIC_FIELDS = {
  distanceKm: 'Odległość (km)',
  serviceMin: 'Czas u klienta',
  weightKg: 'Waga (Kg)',
  cash: 'Gotówka (PLN)',
  lat: 'Szer. geogr.',
  lng: 'Dł. geogr.',
};

const isNumberLike = (v) => v === '' || /^-?\d+([.,]\d+)?$/.test(String(v).trim());
const isNonNegative = (v) => v === '' || /^\d+([.,]\d+)?$/.test(String(v).trim());
const NON_NEGATIVE = ['distanceKm', 'serviceMin', 'weightKg', 'cash'];

function pointToForm(p) {
  const s = (v) => (v == null ? '' : String(v));
  const form = {};
  Object.keys(EMPTY_FORM).forEach((k) => {
    form[k] = s(p[k]);
  });
  return form;
}

function generateSystemNumber() {
  const digits = `${Date.now()}${Math.floor(Math.random() * 1e6)}`.slice(0, 19).padEnd(19, '0');
  const suffix = Math.random().toString(36).slice(2, 10).toUpperCase().padEnd(8, 'X');
  return `${digits}-${suffix}`;
}

async function geocode(form) {
  const q = [form.street, form.postalCode, form.city, 'Polska'].filter(Boolean).join(', ');
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=pl&q=${encodeURIComponent(q)}`;
  const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 7000));
  const res = await Promise.race([
    fetch(url, { headers: { 'User-Agent': 'delivery-routes/1.0', 'Accept-Language': 'pl' } }),
    timeout,
  ]);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  if (!Array.isArray(json) || json.length === 0) return null;
  return { lat: Number(json[0].lat).toFixed(5), lng: Number(json[0].lon).toFixed(5) };
}

const coordsKeyOf = (list) => list.map((p) => `${p.lat ?? ''},${p.lng ?? ''}`).join(';');

function PointFormModal({ visible, initial, before = [], after = [], onClose, onSubmit }) {
  const insets = useSafeAreaInsets();
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);
  const [showCoords, setShowCoords] = useState(false);
  const [geo, setGeo] = useState({ status: 'idle' });
  const autoCoords = useRef(null);

  useEffect(() => {
    if (visible) {
      setForm(initial ? pointToForm(initial) : EMPTY_FORM);
      setErrors([]);
      setBusy(false);
      setShowCoords(false);
      setGeo({ status: 'idle' });
      autoCoords.current = null;
    }
  }, [visible, initial]);

  const set = (field) => (value) => setForm((f) => ({ ...f, [field]: value }));

  const addressKey = `${form.street.trim()}|${form.postalCode.trim()}|${form.city.trim()}`;
  const initialKey = initial ? `${initial.street || ''}|${initial.postalCode || ''}|${initial.city || ''}` : null;
  const [geoTick, setGeoTick] = useState(0);
  useEffect(() => {
    if (!visible) return undefined;
    if (!form.street.trim() || !form.city.trim()) {
      if (!hasCoords(form)) setGeo({ status: 'idle' });
      return undefined;
    }
    if (initial && addressKey === initialKey && hasCoords(form)) return undefined;
    let cancelled = false;
    setGeo({ status: 'loading' });
    const timer = setTimeout(async () => {
      let found;
      try {
        found = await geocode(form);
      } catch (e) {
        found = undefined;
      }
      if (cancelled) return;
      if (!found) {
        setGeo({ status: found === null ? 'notfound' : 'offline' });
        setForm((f) => {
          const isAuto = autoCoords.current && f.lat === autoCoords.current.lat && f.lng === autoCoords.current.lng;
          if (!isAuto) return f;
          autoCoords.current = null;
          return { ...f, lat: '', lng: '' };
        });
        return;
      }
      setForm((f) => {
        const isAuto = autoCoords.current && f.lat === autoCoords.current.lat && f.lng === autoCoords.current.lng;
        const isInitial = initial && f.lat === String(initial.lat ?? '') && f.lng === String(initial.lng ?? '');
        if (f.lat !== '' && !isAuto && !isInitial) return f;
        autoCoords.current = found;
        return { ...f, lat: found.lat, lng: found.lng };
      });
      setGeoTick((t) => t + 1);
    }, 1200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [visible, addressKey]);

  const beforeKey = coordsKeyOf(before);
  const afterKey = coordsKeyOf(after);
  useEffect(() => {
    if (!visible || !hasCoords(form)) return undefined;
    let cancelled = false;
    setGeo({ status: 'loading' });
    const me = { name: form.name, lat: form.lat, lng: form.lng };
    Promise.all([estimateLeg(before, me), estimateFromBase([...before, me, ...after])]).then(([leg, total]) => {
      if (!cancelled) setGeo({ status: 'ok', leg, total });
    });
    return () => {
      cancelled = true;
    };
  }, [visible, form.lat, form.lng, beforeKey, afterKey, geoTick]);

  const submitting = useRef(false);

  const submit = async () => {
    if (submitting.current) return;
    const errs = [];
    if (!form.name.trim()) errs.push('Nazwa klienta jest wymagana.');
    if (!form.street.trim()) errs.push('Ulica i numer są wymagane.');
    if (!form.city.trim()) errs.push('Miasto jest wymagane.');
    if (form.postalCode.trim() && !/^\d{2}-?\d{3}$/.test(form.postalCode.trim())) errs.push('Kod pocztowy w formacie 00-000.');
    if (!isValidWindow(form.timeWindow)) errs.push('Okno godzinowe w formacie GG:MM-GG:MM (np. 08:00-11:00).');
    Object.entries(NUMERIC_FIELDS).forEach(([f, label]) => {
      if (!isNumberLike(form[f])) errs.push(`Pole „${label}” musi być liczbą.`);
      else if (NON_NEGATIVE.includes(f) && !isNonNegative(form[f])) errs.push(`Pole „${label}” nie może być ujemne.`);
    });
    if ((form.lat === '') !== (form.lng === '')) errs.push('Podaj obie współrzędne albo żadnej.');
    setErrors(errs);
    if (errs.length) return;
    submitting.current = true;

    let { lat, lng } = form;
    const addressChanged =
      !initial ||
      initial.street !== form.street.trim() ||
      initial.city !== form.city.trim() ||
      initial.postalCode !== form.postalCode.trim();
    if (lat === '' || (addressChanged && initial && String(initial.lat ?? '') === lat)) {
      setBusy(true);
      try {
        const found = await geocode(form);
        if (found) ({ lat, lng } = found);
      } catch (e) {
      }
      setBusy(false);
    }

    const postal = form.postalCode.trim().replace(/^(\d{2})(\d{3})$/, '$1-$2');
    const data = {
      name: form.name.trim(),
      street: form.street.trim(),
      postalCode: postal,
      city: form.city.trim(),
      country: 'PL',
      lat: lat === '' ? null : toNumber(lat),
      lng: lng === '' ? null : toNumber(lng),
      timeWindow: form.timeWindow.replace(/\s/g, ''),
      distanceKm: toNumber(form.distanceKm),
      serviceMin: form.serviceMin === '' ? 15 : toNumber(form.serviceMin),
      weightKg: toNumber(form.weightKg),
      orderNumber: form.orderNumber.trim(),
      cash: Math.round(toNumber(form.cash) * 100) / 100,
      phone: form.phone.trim(),
      note: form.note.trim(),
      systemNumber: form.systemNumber.trim() || generateSystemNumber(),
    };
    data.driveMin = initial && toNumber(initial.distanceKm) === data.distanceKm ? initial.driveMin ?? null : null;
    onSubmit(data);
    submitting.current = false;
  };

  return (
    <Modal visible={visible} animationType={modalAnimation('slide')} onRequestClose={onClose}>
      <View style={[styles.formScreen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={styles.formHead}>
          <Text style={styles.formTitle}>{initial ? 'Edycja punktu' : 'Nowy punkt'}</Text>
          <Pressable onPress={onClose} hitSlop={12}>
            <MaterialCommunityIcons name="close" size={28} color={COLORS.text} />
          </Pressable>
        </View>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
            <Field label="Nazwa klienta *" value={form.name} onChangeText={set('name')} placeholder="np. Firma Przykładowa Sp. z o.o." />
            <Field label="Ulica i numer *" value={form.street} onChangeText={set('street')} placeholder="np. ul. Testowa 1" />
            <View style={styles.row2}>
              <Field label="Kod pocztowy" value={form.postalCode} onChangeText={set('postalCode')} placeholder="50-001" keyboardType="numbers-and-punctuation" style={styles.col} />
              <View style={{ width: 10 }} />
              <Field label="Miasto *" value={form.city} onChangeText={set('city')} placeholder="Wrocław" style={styles.col} />
            </View>
            <PointDistanceBox geo={geo} onUseLeg={(km) => set('distanceKm')(kmFieldValue(km))} distanceField={form.distanceKm} />
            <View style={styles.row2}>
              <Field label="Okno godzinowe *" value={form.timeWindow} onChangeText={set('timeWindow')} placeholder="08:00-11:00" keyboardType="numbers-and-punctuation" style={styles.col} />
              <View style={{ width: 10 }} />
              <Field label="Dystans (km)" value={form.distanceKm} onChangeText={set('distanceKm')} placeholder="12" keyboardType="decimal-pad" style={styles.col} />
            </View>
            <View style={styles.row2}>
              <Field label="Waga (Kg)" value={form.weightKg} onChangeText={set('weightKg')} placeholder="120" keyboardType="decimal-pad" style={styles.col} />
              <View style={{ width: 10 }} />
              <Field label="Czas u klienta (min)" value={form.serviceMin} onChangeText={set('serviceMin')} placeholder="15" keyboardType="number-pad" style={styles.col} />
            </View>
            <View style={styles.cashField}>
              <Field
                label="Gotówka do pobrania od klienta (PLN)"
                value={form.cash}
                onChangeText={set('cash')}
                placeholder="0"
                keyboardType="decimal-pad"
                style={{ marginBottom: 4 }}
              />
              <Text style={styles.hint}>Wpisz 0, jeśli klient nie płaci gotówką. Kwota pokaże się kierowcy na karcie punktu.</Text>
            </View>
            <Field label="Numer zamówienia" value={form.orderNumber} onChangeText={set('orderNumber')} placeholder="ZAM/2026/0001" autoCapitalize="characters" />
            <Field
              label="Numer telefonu do klienta"
              value={form.phone}
              onChangeText={set('phone')}
              placeholder="+48 600 000 000"
              keyboardType="phone-pad"
            />
            {!!form.phone && (
              <Text style={[styles.hint, { marginTop: -6 }]}>
                Kierowca zadzwoni pod: {cleanPhone(form.phone) || '—'} (żółty pasek i przycisk „Zadzwoń”).
              </Text>
            )}
            <Field
              label="Notatka / Opis od Admina (żółty pasek)"
              value={form.note}
              onChangeText={set('note')}
              placeholder="np. kod do bramy 1234, zamiennik ustalony telefonicznie"
              multiline
            />
            {(!!form.note || !!form.phone) && (
              <View style={{ marginBottom: 12 }}>
                <Text style={styles.hint}>Podgląd u kierowcy:</Text>
                {!!form.note && <YellowBar>{form.note}</YellowBar>}
                {!!form.phone && <YellowBar>Tel {form.phone}</YellowBar>}
              </View>
            )}

            <Pressable onPress={() => setShowCoords((v) => !v)} style={styles.coordsToggle}>
              <MaterialCommunityIcons name="map-marker-radius" size={20} color={COLORS.textMuted} />
              <Text style={styles.coordsToggleText}>
                Współrzędne na mapie {form.lat ? `(${form.lat}, ${form.lng})` : '(uzupełnią się same z adresu)'}
              </Text>
              <MaterialCommunityIcons name={showCoords ? 'chevron-up' : 'chevron-down'} size={20} color={COLORS.textMuted} />
            </Pressable>
            {showCoords && (
              <>
                <View style={styles.row2}>
                  <Field label="Szer. geogr. (lat)" value={form.lat} onChangeText={set('lat')} placeholder="51.11010" keyboardType="numbers-and-punctuation" style={styles.col} />
                  <View style={{ width: 10 }} />
                  <Field label="Dł. geogr. (lng)" value={form.lng} onChangeText={set('lng')} placeholder="17.03260" keyboardType="numbers-and-punctuation" style={styles.col} />
                </View>
                <Field
                  label="Numer systemowy (puste = automatyczny)"
                  value={form.systemNumber}
                  onChangeText={set('systemNumber')}
                  autoCapitalize="characters"
                />
              </>
            )}

            {errors.length > 0 && (
              <View style={styles.errorBox}>
                {errors.map((e) => (
                  <Text key={e} style={styles.errorText}>
                    • {e}
                  </Text>
                ))}
              </View>
            )}
            <GreenButton
              icon={busy ? undefined : initial ? 'content-save' : 'plus'}
              label={busy ? 'Szukam adresu na mapie…' : initial ? 'Zapisz punkt' : 'Dodaj punkt'}
              onPress={submit}
              disabled={busy}
              style={{ flex: 0 }}
            />
            <Text style={[styles.hint, { marginTop: 10, textAlign: 'center' }]}>
              Punkt trafi do bazy po naciśnięciu „ZAPISZ TRASĘ”.
            </Text>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const sourceNote = (source) =>
  source === 'line' ? 'szacunek w linii prostej ×1,3 (serwis tras niedostępny)' : 'wg sieci dróg';

function PointDistanceBox({ geo, onUseLeg, distanceField }) {
  if (geo.status === 'idle') {
    return <Text style={[styles.hint, { marginTop: -4 }]}>Po wpisaniu adresu policzę dystans od bazy startowej.</Text>;
  }
  if (geo.status === 'loading') {
    return (
      <View style={[styles.estimateBox, { flexDirection: 'row', alignItems: 'center' }]}>
        <ActivityIndicator color={COLORS.green} size="small" />
        <Text style={[styles.estimateText, { marginLeft: 8 }]}>Szukam adresu na mapie i liczę dystans…</Text>
      </View>
    );
  }
  if (geo.status !== 'ok') {
    return (
      <View style={[styles.estimateBox, { borderColor: COLORS.yellow }]}>
        <Text style={styles.estimateText}>
          {geo.status === 'notfound'
            ? 'Nie znaleziono adresu na mapie – dystansu nie da się policzyć (punkt zapiszesz bez pinezki).'
            : 'Brak połączenia z internetem – nie udało się sprawdzić adresu.'}
        </Text>
      </View>
    );
  }
  const { leg, total } = geo;
  const legValue = kmFieldValue(leg.km);
  return (
    <View style={styles.estimateBox}>
      <Text style={styles.estimateText}>
        Od {leg.fromName ? `poprzedniego punktu (${leg.fromName})` : 'bazy startowej'}:{' '}
        <Text style={styles.estimateValue}>{formatKmEstimate(leg.km)}</Text>
      </Text>
      <Text style={styles.estimateText}>
        Szacowany dystans od bazy (przez wszystkie punkty): <Text style={styles.estimateValue}>{formatKmEstimate(total.km)}</Text>
      </Text>
      <Text style={styles.hint}>{sourceNote(leg.source)}</Text>
      {String(distanceField).trim() !== legValue && (
        <Pressable onPress={() => onUseLeg(leg.km)} style={styles.estimateBtn}>
          <MaterialCommunityIcons name="arrow-down-bold-box-outline" size={18} color={COLORS.green} />
          <Text style={styles.estimateBtnText}>Wpisz {legValue} km w pole „Dystans (km)”</Text>
        </Pressable>
      )}
    </View>
  );
}

function RouteEstimateBox({ estimate, pointCount, totalKmField, onUse }) {
  if (pointCount === 0) {
    return (
      <View style={styles.estimateBox}>
        <Text style={styles.estimateText}>Dodaj punkty z adresem – dystans od bazy startowej policzy się sam.</Text>
        <Text style={styles.hint}>
          {START_BASE.label}: {START_BASE.address}
        </Text>
      </View>
    );
  }
  const loading = !estimate || estimate.loading;
  const value = estimate && !loading ? kmFieldValue(estimate.km) : null;
  return (
    <View style={styles.estimateBox}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <MaterialCommunityIcons name="map-marker-distance" size={20} color={COLORS.green} />
        <Text style={[styles.estimateText, { flex: 1, marginLeft: 6 }]}>
          Szacowany dystans od bazy (przez wszystkie punkty):{' '}
          <Text style={styles.estimateValue}>
            {loading ? 'liczę…' : estimate.counted ? formatKmEstimate(estimate.km) : '—'}
          </Text>
        </Text>
      </View>
      <Text style={styles.hint}>
        {START_BASE.label} ({START_BASE.address}) → {pointCount === 1 ? 'pkt 1' : `pkt 1 → … → pkt ${pointCount}`}
        {!loading && estimate.counted ? ` • ${sourceNote(estimate.source)}` : ''}
      </Text>
      {!loading && estimate.missing > 0 && (
        <Text style={[styles.hint, { color: COLORS.yellow }]}>
          {estimate.missing} pkt bez współrzędnych na mapie nie jest wliczanych.
        </Text>
      )}
      {!loading && estimate.counted > 0 && (
        totalKmField.trim() === value ? (
          <Text style={[styles.hint, { color: COLORS.green }]}>
            ✔ Wpisano {value} km w „Łączna długość trasy (km)” – możesz to poprawić ręcznie.
          </Text>
        ) : (
          <Pressable onPress={() => onUse(value)} style={styles.estimateBtn}>
            <MaterialCommunityIcons name="arrow-up-bold-box-outline" size={18} color={COLORS.green} />
            <Text style={styles.estimateBtnText}>Wpisz {value} km w pole „Łączna długość trasy (km)”</Text>
          </Pressable>
        )
      )}
    </View>
  );
}

function HandoverModal({ visible, driver, onClose, onDone }) {
  const { drivers, handoverRoute } = useApp();
  const [name, setName] = useState('');
  const [plate, setPlate] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  useEffect(() => {
    if (visible) {
      setName('');
      setPlate(driver?.plate || '');
      setError('');
      setBusy(false);
    }
  }, [visible]);

  if (!driver) return null;
  const route = routeView(driver);
  const toId = normalizePlate(plate);
  const sameVehicle = toId === driver.id;
  const target = drivers.find((d) => d.id === toId && d.id !== driver.id);
  const others = drivers.filter((d) => d.id !== driver.id);

  const submit = async () => {
    if (inFlight.current) return;
    if (!name.trim()) {
      setError('Podaj imię i nazwisko nowego kierowcy.');
      return;
    }
    if (!/^[A-Z0-9]{4,10}$/.test(toId)) {
      setError('Podaj poprawny numer rejestracyjny (4–10 liter i cyfr).');
      return;
    }
    inFlight.current = true;
    setBusy(true);
    const result = await handoverRoute(driver.id, name, plate);
    inFlight.current = false;
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onDone(result.id, name.trim());
  };

  return (
    <Modal visible={visible} transparent animationType={modalAnimation('fade')} onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={[styles.sheet, { maxHeight: '92%' }]}>
          <View style={styles.sheetHead}>
            <Text style={[styles.sheetTitle, { flex: 1, fontSize: 18, marginRight: 8 }]}>Zmień pracownika / Przekaż trasę</Text>
            <Pressable onPress={onClose} hitSlop={12}>
              <MaterialCommunityIcons name="close" size={26} color={COLORS.textMuted} />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled">
            <Text style={styles.hint}>
              Obecnie: {driver.name} ({driver.plate || driver.id}) •{' '}
              {route.loginAt ? `trasa trwa od ${formatClock(route.loginAt)}` : 'trasa nie jest jeszcze rozpoczęta'} •{' '}
              {routeTotals(route).handledCount}/{route.points.length} pkt
            </Text>
            <Text style={[styles.hint, { color: COLORS.green, marginBottom: 10 }]}>
              Godzina rozpoczęcia, licznik czasu trasy i statusy punktów zostają bez zmian – nowy kierowca przejmuje
              trasę dokładnie w tym stanie.
            </Text>
            <Field label="Imię i Nazwisko nowego kierowcy" placeholder="np. Jan Testowy" value={name} onChangeText={setName} autoCapitalize="words" maxLength={100} />
            <Field
              label="Numer rejestracyjny pojazdu"
              placeholder="np. DW 00000"
              value={plate}
              onChangeText={(t) => setPlate(t.toUpperCase())}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={20}
            />
            {!!toId && (
              <Text style={[styles.hint, { color: COLORS.text }]}>
                {sameVehicle
                  ? `Ten sam pojazd – na trasie zmieni się tylko kierowca. Nowy kierowca loguje się swoim imieniem i nazwiskiem oraz numerem ${toId}.`
                  : target
                    ? `Trasa zostanie przepisana na pracownika ${target.name} (${target.plate || target.id}). ${driver.name} dostanie pustą trasę (oczekiwanie na biuro).`
                    : `Zostanie dodany pracownik z pojazdem ${toId} i przejmie trasę. ${driver.name} dostanie pustą trasę (oczekiwanie na biuro).`}
              </Text>
            )}
            {others.length > 0 && (
              <>
                <Text style={[styles.hint, { marginTop: 8 }]}>Albo wybierz istniejącego pracownika:</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                  {others.map((d) => (
                    <Pressable
                      key={d.id}
                      onPress={() => {
                        setName(d.name || '');
                        setPlate(d.plate || d.id);
                      }}
                      style={[styles.dateChip, toId === d.id && styles.dateChipActive, { marginBottom: 8 }]}
                    >
                      <Text style={[styles.dateChipText, toId === d.id && { color: COLORS.text }]}>
                        {d.name} ({d.plate || d.id})
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </>
            )}
            {!!error && <Text style={styles.error}>{error}</Text>}
            <GreenButton
              icon="account-switch"
              label={busy ? 'Zapisywanie…' : 'Przekaż trasę'}
              onPress={submit}
              disabled={busy}
              style={{ flex: 0, marginTop: 8 }}
            />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const draftOf = (route) => route.points.map((p) => ({ ...p }));

const asText = (v) => (v == null ? '' : String(v));
const paramsOf = (route) => ({
  plannedEnd: asText(route.plannedEnd),
  plannedDuration: asText(route.plannedDuration),
  totalKm: asText(route.totalKm),
  totalKg: asText(route.totalKg),
});

function RouteEditor({ driver, onBack, onOpenDriver, registerBackHandler }) {
  const { saveRoute, startNewRoute, reopenRoute, sync, mode } = useApp();
  const [handoverOpen, setHandoverOpen] = useState(false);
  const live = useMemo(() => routeView(driver), [driver]);
  const [points, setPoints] = useState(() => draftOf(live));
  const [date, setDate] = useState(live.date);
  const [plannedStart, setPlannedStart] = useState(live.plannedStart);
  const [params, setParams] = useState(() => paramsOf(live));
  const [dirty, setDirty] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const savedMarker = useRef(null);
  const savingRef = useRef(false);

  useEffect(() => {
    if (savedMarker.current && live.savedAt && live.savedAt >= savedMarker.current) {
      savedMarker.current = null;
      setDirty(false);
    }
  }, [live.savedAt]);

  useEffect(() => {
    if (!dirty) {
      setPoints(draftOf(live));
      setDate(live.date);
      setPlannedStart(live.plannedStart);
      setParams(paramsOf(live));
    }
  }, [live, dirty]);

  const liveById = useMemo(() => Object.fromEntries(live.points.map((p) => [p.id, p])), [live.points]);
  const shown = points.map((p) => ({ ...p, ...(liveById[p.id] ? statusOf(liveById[p.id]) : {}) }));
  const draftRoute = { plannedStart, points: shown, ...params };
  const summary = routeSummary(draftRoute);
  const { schedule, totals } = summary;
  const auto = routeSummary({ plannedStart, points: shown });

  const [estimate, setEstimate] = useState(null);
  const pointsCoordsKey = coordsKeyOf(points);
  useEffect(() => {
    if (!points.length) {
      setEstimate(null);
      return undefined;
    }
    let cancelled = false;
    setEstimate((e) => ({ ...(e || {}), loading: true }));
    const timer = setTimeout(() => {
      estimateFromBase(points).then((r) => {
        if (!cancelled) setEstimate({ ...r, loading: false });
      });
    }, 500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [pointsCoordsKey]);

  const editingIndex = editing ? points.findIndex((p) => p.id === editing.id) : -1;
  const formBefore = editingIndex >= 0 ? points.slice(0, editingIndex) : points;
  const formAfter = editingIndex >= 0 ? points.slice(editingIndex + 1) : [];

  const openHandover = () => {
    if (dirty) {
      appAlert('Niezapisane zmiany', 'Najpierw zapisz zmiany trasy („ZAPISZ TRASĘ”), a potem przekaż trasę.');
      return;
    }
    setHandoverOpen(true);
  };

  const handoverDone = (newId, newName) => {
    setHandoverOpen(false);
    appAlert(
      'Trasa przekazana',
      `Trasę przejął ${newName}.${live.loginAt ? ` Czas trasy liczy się dalej od ${formatClock(live.loginAt)}.` : ''} Nowy kierowca widzi ją po zalogowaniu.`
    );
    if (newId !== driver.id) onOpenDriver(newId);
  };

  const setParam = (key) => (value) =>
    change(() =>
      setParams((prev) => {
        const next = { ...prev, [key]: value };
        const start = hhmmToMinutes(plannedStart);
        if (start != null && key === 'plannedEnd') {
          const end = hhmmToMinutes(value);
          next.plannedDuration = end != null ? durationHHMM((((end - start) % 1440) + 1440) % 1440) : '';
        }
        if (start != null && key === 'plannedDuration') {
          const dur = parseDuration(value);
          next.plannedEnd = dur != null ? minutesToHHMM(start + dur) : '';
        }
        return next;
      })
    );

  const change = (fn) => {
    fn();
    setDirty(true);
  };

  const leave = (after = onBack) => {
    if (!dirty) {
      after();
      return;
    }
    appAlert('Niezapisane zmiany', 'Trasa ma zmiany, które nie zostały zapisane w bazie.', [
      { text: 'Zostań', style: 'cancel' },
      { text: 'Odrzuć zmiany', style: 'destructive', onPress: after },
    ]);
  };

  useEffect(() => registerBackHandler(leave));

  const submitPoint = (data) => {
    change(() => {
      if (editing) setPoints((list) => list.map((p) => (p.id === editing.id ? { ...p, ...data } : p)));
      else setPoints((list) => [...list, makePoint(data)]);
    });
    setFormOpen(false);
    setEditing(null);
  };

  const removePoint = (p) =>
    appAlert('Usuń punkt', `Usunąć „${p.name}” z trasy?`, [
      { text: 'Anuluj', style: 'cancel' },
      { text: 'Usuń', style: 'destructive', onPress: () => change(() => setPoints((list) => list.filter((x) => x.id !== p.id))) },
    ]);

  const move = (index, dir) =>
    change(() =>
      setPoints((list) => {
        const target = index + dir;
        if (target < 0 || target >= list.length) return list;
        const next = [...list];
        [next[index], next[target]] = [next[target], next[index]];
        return next;
      })
    );

  const save = () => {
    if (savingRef.current) return;
    if (!isValidDateKey(date)) {
      appAlert('Data trasy', 'Podaj datę w formacie RRRR-MM-DD.');
      return;
    }
    if (hhmmToMinutes(plannedStart) == null) {
      appAlert('Start trasy', 'Podaj godzinę startu w formacie GG:MM, np. 06:00.');
      return;
    }
    if (params.plannedEnd.trim() && hhmmToMinutes(params.plannedEnd) == null) {
      appAlert('Koniec trasy', 'Podaj godzinę zakończenia w formacie GG:MM albo zostaw pole puste.');
      return;
    }
    if (params.plannedDuration.trim() && parseDuration(params.plannedDuration) == null) {
      appAlert('Czas trwania', 'Podaj czas trwania np. 05:30 albo 5h 30m, albo zostaw pole puste.');
      return;
    }
    if (!isNonNegative(params.totalKm.trim()) || !isNonNegative(params.totalKg.trim())) {
      appAlert('Parametry trasy', 'Łączna długość i łączna waga muszą być liczbami nieujemnymi (albo puste).');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    savedMarker.current = Date.now();
    saveRoute(driver.id, {
      date,
      plannedStart: plannedStart.trim(),
      plannedEnd: params.plannedEnd.trim(),
      plannedDuration: params.plannedDuration.trim(),
      totalKm: params.totalKm.trim() === '' ? null : toNumber(params.totalKm),
      totalKg: params.totalKg.trim() === '' ? null : toNumber(params.totalKg),
      points,
    })
      .then(() =>
        appAlert(
          'Zapisano',
          mode === 'cloud'
            ? `Trasa zapisana – telefon kierowcy (${driver.name}) już ją widzi.`
            : `Trasa ${driver.name} jest zapisana (tryb lokalny – tylko na tym telefonie).`
        )
      )
      .catch(() => {
        savedMarker.current = null;
        appAlert('Błąd zapisu', 'Nie udało się zapisać trasy. Zmiany zostały w edytorze – spróbuj ponownie.');
      })
      .finally(() => {
        savingRef.current = false;
        setSaving(false);
      });
  };

  const createNewRoute = (routeDate) => {
    savedMarker.current = null;
    setDirty(false);
    const start = hhmmToMinutes(plannedStart) == null ? '06:00' : plannedStart.trim();
    startNewRoute(driver.id, { date: routeDate, plannedStart: start }).catch(() =>
      appAlert('Błąd', 'Nie udało się utworzyć nowej trasy.')
    );
  };

  const newRoute = () =>
    appAlert(
      'NOWA TRASA',
      `Wyczyścić trasę kierowcy ${driver.name}? Zostaną usunięte wszystkie punkty, statusy, godziny pracy i rozliczenie gotówki. Tej operacji nie można cofnąć.`,
      [
        { text: 'Anuluj', style: 'cancel' },
        { text: 'Nowa na dziś', style: 'destructive', onPress: () => createNewRoute(todayKey()) },
        { text: 'Nowa na jutro', style: 'destructive', onPress: () => createNewRoute(tomorrowKey()) },
      ]
    );

  const pending = sync.pendingIds?.includes(driver.id);

  return (
    <>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          <View style={styles.editorHead}>
            <Pressable onPress={() => leave()} hitSlop={12}>
              <MaterialCommunityIcons name="chevron-left" size={34} color={COLORS.textMuted} />
            </Pressable>
            <View style={{ flex: 1, marginLeft: 4 }}>
              <Text style={styles.editorTitle}>{driver.name}</Text>
              <Text style={styles.tileSub}>
                {driver.plate || driver.id} •{' '}
                {!live.loginAt && live.status !== 'completed' ? 'Nie rozpoczęta' : (STATUS[live.status] || STATUS.planned).text}
                {live.loginAt ? ` • start trasy ${formatClock(live.loginAt)}` : ''}
              </Text>
              <HandoverNote route={live} />
            </View>
          </View>

          {dirty ? (
            <View style={[styles.stateBar, { borderColor: COLORS.yellow }]}>
              <MaterialCommunityIcons name="pencil-circle" size={18} color={COLORS.yellow} />
              <Text style={styles.stateText}>Niezapisane zmiany – naciśnij „ZAPISZ TRASĘ”.</Text>
            </View>
          ) : (
            <View style={[styles.stateBar, { borderColor: pending ? COLORS.yellow : COLORS.green }]}>
              <MaterialCommunityIcons
                name={pending ? 'cloud-upload-outline' : 'cloud-check-outline'}
                size={18}
                color={pending ? COLORS.yellow : COLORS.green}
              />
              <Text style={styles.stateText}>
                {pending ? 'Wysyłanie do bazy…' : `Zgodne z bazą${live.savedAt ? ` • zapisano ${formatClock(live.savedAt)}` : ''}`}
              </Text>
            </View>
          )}

          <View style={styles.metaCard}>
            <Text style={styles.metaTitle}>Parametry główne trasy</Text>
            <View style={styles.row2}>
              <Field
                label="Data trasy (RRRR-MM-DD)"
                value={date}
                onChangeText={(t) => change(() => setDate(t.trim()))}
                keyboardType="numbers-and-punctuation"
                style={styles.col}
              />
              <View style={{ width: 10 }} />
              <Field
                label="Start trasy"
                value={plannedStart}
                onChangeText={(t) => change(() => setPlannedStart(t))}
                keyboardType="numbers-and-punctuation"
                style={styles.col}
              />
            </View>
            <View style={{ flexDirection: 'row' }}>
              {[
                { label: 'Dziś', key: todayKey() },
                { label: 'Jutro', key: tomorrowKey() },
              ].map((d) => (
                <Pressable
                  key={d.label}
                  onPress={() => change(() => setDate(d.key))}
                  style={[styles.dateChip, date === d.key && styles.dateChipActive]}
                >
                  <Text style={[styles.dateChipText, date === d.key && { color: COLORS.text }]}>{d.label}</Text>
                </Pressable>
              ))}
            </View>
            <View style={[styles.row2, { marginTop: 12 }]}>
              <Field
                label="Koniec trasy (GG:MM)"
                value={params.plannedEnd}
                onChangeText={setParam('plannedEnd')}
                placeholder={`auto: ${minutesToHHMM(auto.end)}`}
                keyboardType="numbers-and-punctuation"
                style={styles.col}
              />
              <View style={{ width: 10 }} />
              <Field
                label="Czas trwania trasy"
                value={params.plannedDuration}
                onChangeText={setParam('plannedDuration')}
                placeholder={`auto: ${durationHHMM(auto.duration)}`}
                style={styles.col}
              />
            </View>
            <View style={styles.row2}>
              <Field
                label="Łączna długość trasy (km)"
                value={params.totalKm}
                onChangeText={setParam('totalKm')}
                placeholder={`auto: ${formatQty(auto.distanceKm)}`}
                keyboardType="decimal-pad"
                style={styles.col}
              />
              <View style={{ width: 10 }} />
              <Field
                label="Łączna waga (Kg)"
                value={params.totalKg}
                onChangeText={setParam('totalKg')}
                placeholder={`auto: ${formatQty(auto.weightKg)}`}
                keyboardType="decimal-pad"
                style={styles.col}
              />
            </View>
            <Text style={styles.hint}>
              Puste pole = wartość liczona automatycznie z punktów (podpowiedź „auto” w polu). Czas trwania można
              wpisać jako 05:30 albo 5h 30m – godzina końca uzupełni się sama.
            </Text>
            <View style={styles.summaryRow}>
              <Summary label="Punkty" value={String(totals.stops)} />
              <Summary label="Km" value={`${formatQty(summary.distanceKm)}${summary.manual.km ? ' ✎' : ''}`} />
              <Summary label="Kg" value={`${formatQty(summary.weightKg)}${summary.manual.kg ? ' ✎' : ''}`} />
            </View>
            <View style={styles.summaryRow}>
              <Summary label="Gotówka do pobrania" value={formatPLN(totals.cashTotal)} wide />
              <Summary
                label={summary.manual.time ? 'Plan (ręcznie ✎)' : 'Plan'}
                value={`${minutesToHHMM(summary.start)}-${minutesToHHMM(summary.end)} (${durationHHMM(summary.duration)})`}
                wide
              />
            </View>
          </View>

          <Text style={styles.sectionTitle}>Punkty trasy ({points.length})</Text>
          <RouteEstimateBox
            estimate={estimate}
            pointCount={points.length}
            totalKmField={params.totalKm}
            onUse={(value) => setParam('totalKm')(value)}
          />
          {points.length === 0 && <Text style={styles.empty}>Brak punktów. Dodaj pierwszy punkt poniżej.</Text>}
          {shown.map((p, i) => (
            <View key={p.id} style={styles.pointItem}>
              <View style={styles.pointNum}>
                <Text style={styles.pointNumText}>{i + 1}</Text>
                <Text style={styles.pointEta}>{minutesToHHMM(schedule.byId[p.id]?.eta)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.pointName}>{p.name}</Text>
                <Text style={styles.pointMeta}>{formatAddress(p)}</Text>
                <Text style={styles.pointMeta}>
                  {p.timeWindow} • {formatQty(p.distanceKm)} km • {formatQty(p.weightKg)} kg
                </Text>
                <Text style={[styles.pointMeta, toNumber(p.cash) > 0 && { color: COLORS.yellow, fontWeight: '700' }]}>
                  Do pobrania: {formatPLN(p.cash)}
                  {p.phone ? ` • tel. ${p.phone}` : ''}
                  {p.lat == null ? ' • brak pinezki na mapie' : ''}
                </Text>
                {p.status !== 'pending' && (
                  <Text style={{ color: isCompleted(p) ? COLORS.green : COLORS.red, marginTop: 2, fontWeight: '700' }}>
                    {isCompleted(p)
                      ? `✔ Zrealizowany ${formatClock(p.doneAt)}`
                      : `✖ Pominięty ${formatClock(p.skippedAt)} – ${p.skipReason}`}
                  </Text>
                )}
              </View>
              <View style={styles.pointActions}>
                <Pressable onPress={() => move(i, -1)} hitSlop={6} disabled={i === 0}>
                  <MaterialCommunityIcons name="arrow-up" size={22} color={i === 0 ? COLORS.border : COLORS.textMuted} />
                </Pressable>
                <Pressable onPress={() => move(i, 1)} hitSlop={6} disabled={i === points.length - 1}>
                  <MaterialCommunityIcons
                    name="arrow-down"
                    size={22}
                    color={i === points.length - 1 ? COLORS.border : COLORS.textMuted}
                  />
                </Pressable>
                <Pressable
                  onPress={() => {
                    setEditing(points[i]);
                    setFormOpen(true);
                  }}
                  hitSlop={6}
                >
                  <MaterialCommunityIcons name="pencil" size={22} color={COLORS.blue} />
                </Pressable>
                <Pressable onPress={() => removePoint(p)} hitSlop={6}>
                  <MaterialCommunityIcons name="trash-can-outline" size={22} color={COLORS.red} />
                </Pressable>
              </View>
            </View>
          ))}

          <GreenButton
            icon="plus"
            label="Dodaj punkt"
            color={COLORS.cardAlt}
            onPress={() => {
              setEditing(null);
              setFormOpen(true);
            }}
            style={{ flex: 0, marginTop: 4 }}
          />

          {live.status === 'completed' && (
            <GreenButton
              icon="restore"
              label="Otwórz zakończoną trasę ponownie"
              color={COLORS.cardAlt}
              onPress={() =>
                appAlert('Otwórz ponownie', 'Kierowca będzie musiał ponownie zakończyć trasę i podać gotówkę.', [
                  { text: 'Anuluj', style: 'cancel' },
                  { text: 'Otwórz', onPress: () => reopenRoute(driver.id).catch(() => {}) },
                ])
              }
              style={{ flex: 0, marginTop: 10 }}
            />
          )}

          <View style={styles.bigButtons}>
            <GreenButton
              icon={saving ? undefined : 'content-save'}
              label={saving ? 'ZAPISYWANIE…' : 'ZAPISZ TRASĘ'}
              onPress={save}
              disabled={saving}
              style={{ flex: 0, minHeight: 60 }}
            />
            <PdfButton driver={driver} style={{ marginTop: 10, minHeight: 50 }} />
            <GreenButton
              icon="account-switch"
              label="Zmień pracownika / Przekaż trasę"
              color={COLORS.cardAlt}
              onPress={openHandover}
              style={{ flex: 0, minHeight: 52, marginTop: 10 }}
            />
            <GreenButton
              icon="file-refresh-outline"
              label="NOWA TRASA"
              color={COLORS.orange}
              onPress={newRoute}
              style={{ flex: 0, minHeight: 56, marginTop: 10 }}
            />
          </View>
          <Footer />
        </ScrollView>
      </KeyboardAvoidingView>

      <PointFormModal
        visible={formOpen}
        initial={editing}
        before={formBefore}
        after={formAfter}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        onSubmit={submitPoint}
      />
      <HandoverModal
        visible={handoverOpen}
        driver={driver}
        onClose={() => setHandoverOpen(false)}
        onDone={handoverDone}
      />
    </>
  );
}

function statusOf(p) {
  return { status: p.status, doneAt: p.doneAt, skippedAt: p.skippedAt, skipReason: p.skipReason };
}

function Summary({ label, value, wide }) {
  return (
    <View style={[styles.summary, wide && { flex: 2 }]}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text style={styles.summaryValue}>{value}</Text>
    </View>
  );
}

function Dashboard({ onOpen, onAdd, onDelete }) {
  const { drivers, driversLoaded, deleteDemoData, sync } = useApp();
  const now = useNow(1000);

  const stats = useMemo(() => {
    let active = 0;
    let done = 0;
    let alarms = 0;
    drivers.forEach((d) => {
      const r = routeView(d);
      if (r.status === 'active') active += 1;
      if (r.status === 'completed') {
        done += 1;
        if (cashCheck(r).mismatch) alarms += 1;
      }
    });
    return { active, done, alarms };
  }, [drivers]);

  const demo = drivers.filter((d) => d.isDemo);

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
      <ModeBanner />
      <View style={styles.kpiRow}>
        <Kpi value={drivers.length} label="Pracownicy" color={COLORS.silver} />
        <Kpi value={stats.active} label="W trasie" color={COLORS.blue} />
        <Kpi value={stats.done} label="Zakończone" color={COLORS.green} />
        <Kpi value={stats.alarms} label="Alarmy" color={stats.alarms ? COLORS.red : COLORS.textMuted} alarm={stats.alarms > 0} />
      </View>

      <View style={{ paddingHorizontal: 12 }}>
        <GreenButton icon="account-plus" label="+ Dodaj Pracownika" onPress={onAdd} style={{ flex: 0 }} />
      </View>

      {demo.length > 0 && (
        <View style={styles.demoBar}>
          <MaterialCommunityIcons name="flask-outline" size={20} color={COLORS.yellow} />
          <Text style={styles.demoText}>Konto testowe: {demo.map((d) => d.name).join(', ')}</Text>
          <Pressable onPress={deleteDemoData} style={styles.demoBtn}>
            <Text style={styles.demoBtnText}>Usuń</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.listHead}>
        <Text style={styles.sectionTitle}>Pracownicy na żywo</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={[styles.liveDot, { backgroundColor: COLORS.red }]} />
          <Text style={styles.liveText}>LIVE {formatClock(now, true)}</Text>
        </View>
      </View>

      {!driversLoaded && <ActivityIndicator color={COLORS.green} style={{ marginTop: 20 }} />}
      {driversLoaded && drivers.length === 0 && (
        <Text style={styles.empty}>
          Brak pracowników. Dodaj pracownika przyciskiem powyżej albo poproś kierowcę o zalogowanie się w aplikacji.
        </Text>
      )}
      <View style={{ paddingHorizontal: 12 }}>
        {drivers.map((d) => (
          <DriverTile
            key={d.id}
            driver={d}
            now={now}
            pending={sync.pendingIds?.includes(d.id)}
            onOpen={() => onOpen(d.id)}
            onDelete={() => onDelete(d)}
          />
        ))}
      </View>
      <Footer />
    </ScrollView>
  );
}

function Kpi({ value, label, color, alarm }) {
  return (
    <View style={[styles.kpi, alarm && { borderColor: COLORS.red, borderWidth: 1 }]}>
      <Text style={[styles.kpiValue, { color }]}>{value}</Text>
      <Text style={styles.kpiLabel}>{label}</Text>
    </View>
  );
}

function AdminMenuPanel({ visible, onClose, onOpenDriver, onAddDriver, onDeleteDriver, onDashboard, onLogout }) {
  const { drivers, deleteDemoData, session, mode } = useApp();
  const insets = useSafeAreaInsets();
  const demo = drivers.filter((d) => d.isDemo);

  const run = (fn) => () => {
    onClose();
    setTimeout(fn, 350);
  };

  return (
    <Modal visible={visible} transparent animationType={modalAnimation('fade')} onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.panelBackdrop}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <View style={[styles.panel, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]}>
          <View style={styles.panelHead}>
            <View style={{ flex: 1 }}>
              <Text style={styles.panelTitle}>Pracownicy ({drivers.length})</Text>
              <Text style={styles.tileSub}>
                {session.login} • {mode === 'cloud' ? 'połączono z serwerem' : 'tryb lokalny'}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={12}>
              <MaterialCommunityIcons name="close" size={28} color={COLORS.text} />
            </Pressable>
          </View>

          <GreenButton icon="account-plus" label="+ Dodaj Pracownika" onPress={run(onAddDriver)} style={{ flex: 0, marginBottom: 12 }} />

          <ScrollView style={{ flex: 1 }}>
            {drivers.length === 0 && <Text style={styles.empty}>Brak pracowników w systemie.</Text>}
            {drivers.map((d) => {
              const r = routeView(d);
              const t = routeTotals(r);
              const st = !r.loginAt && r.status !== 'completed'
                ? { text: 'Nie rozpoczęta', color: COLORS.textMuted }
                : STATUS[r.status] || STATUS.planned;
              return (
                <Pressable
                  key={d.id}
                  onPress={run(() => onOpenDriver(d.id))}
                  style={({ pressed }) => [styles.panelRow, pressed && { backgroundColor: COLORS.cardAlt }]}
                >
                  <MaterialCommunityIcons name="account-circle" size={36} color={COLORS.silver} />
                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text style={styles.panelName}>{d.name || '— bez nazwy —'}</Text>
                    <Text style={styles.tileSub}>{d.plate || d.id}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 3 }}>
                      <View style={[styles.liveDot, { backgroundColor: st.color }]} />
                      <Text style={[styles.panelStatus, { color: st.color }]}>
                        {st.text} • {t.handledCount}/{t.stops} pkt
                      </Text>
                    </View>
                  </View>
                  <Pressable onPress={run(() => onDeleteDriver(d))} hitSlop={10} style={styles.trash}>
                    <MaterialCommunityIcons name="trash-can-outline" size={22} color={COLORS.red} />
                  </Pressable>
                  <MaterialCommunityIcons name="chevron-right" size={24} color={COLORS.textMuted} />
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.panelFoot}>
            <Pressable onPress={run(onDashboard)} style={styles.panelLink}>
              <MaterialCommunityIcons name="view-dashboard-outline" size={22} color={COLORS.textMuted} />
              <Text style={styles.panelLinkText}>Pulpit – kafelki na żywo</Text>
            </Pressable>
            {demo.length > 0 && (
              <Pressable onPress={run(deleteDemoData)} style={styles.panelLink}>
                <MaterialCommunityIcons name="flask-remove-outline" size={22} color={COLORS.yellow} />
                <Text style={styles.panelLinkText}>Usuń konto testowe</Text>
              </Pressable>
            )}
            <Pressable onPress={run(onLogout)} style={styles.panelLink}>
              <MaterialCommunityIcons name="logout" size={22} color={COLORS.red} />
              <Text style={[styles.panelLinkText, { color: COLORS.red }]}>Wyloguj</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export default function AdminScreen() {
  const { logout, drivers, deleteDriver } = useApp();
  const insets = useSafeAreaInsets();
  const [openId, setOpenId] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const backHandlerRef = useRef(null);
  const driver = drivers.find((d) => d.id === openId);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (openId && backHandlerRef.current) {
        backHandlerRef.current();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [openId]);

  useEffect(() => {
    if (!openId || driver) return undefined;
    const t = setTimeout(() => setOpenId(null), 2500);
    return () => clearTimeout(t);
  }, [openId, driver]);

  const navigate = (nextId) => {
    if (openId && backHandlerRef.current) backHandlerRef.current(() => setOpenId(nextId));
    else setOpenId(nextId);
  };

  const confirmDelete = (d) =>
    appAlert('Usuń pracownika', `Usunąć ${d.name} (${d.plate || d.id}) razem z trasą z bazy danych?`, [
      { text: 'Anuluj', style: 'cancel' },
      {
        text: 'Usuń',
        style: 'destructive',
        onPress: () => {
          if (openId === d.id) setOpenId(null);
          deleteDriver(d.id);
        },
      },
    ]);

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom }]}>
      <AppHeader onMenuPress={() => setMenuOpen(true)} />
      {driver ? (
        <RouteEditor
          key={driver.id}
          driver={driver}
          onBack={() => setOpenId(null)}
          onOpenDriver={setOpenId}
          registerBackHandler={(fn) => {
            backHandlerRef.current = fn;
          }}
        />
      ) : openId ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={COLORS.green} />
        </View>
      ) : (
        <Dashboard onOpen={setOpenId} onAdd={() => setAddOpen(true)} onDelete={confirmDelete} />
      )}

      <AdminMenuPanel
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        onOpenDriver={navigate}
        onAddDriver={() => setAddOpen(true)}
        onDeleteDriver={confirmDelete}
        onDashboard={() => navigate(null)}
        onLogout={() => (openId && backHandlerRef.current ? backHandlerRef.current(logout) : logout())}
      />
      <AddDriverModal
        visible={addOpen}
        onClose={(createdId) => {
          setAddOpen(false);
          if (createdId) navigate(createdId);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  kpiRow: { flexDirection: 'row', padding: 9 },
  kpi: { flex: 1, backgroundColor: COLORS.card, borderRadius: 10, paddingVertical: 10, marginHorizontal: 3, alignItems: 'center' },
  kpiValue: { fontSize: 24, fontWeight: '700' },
  kpiLabel: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
  demoBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 12,
    marginTop: 12,
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.yellow,
    backgroundColor: 'rgba(247,203,69,0.08)',
  },
  demoText: { color: COLORS.text, flex: 1, marginLeft: 8, fontSize: 14 },
  demoBtn: { backgroundColor: COLORS.red, borderRadius: 6, paddingHorizontal: 14, paddingVertical: 7 },
  demoBtnText: { color: COLORS.text, fontWeight: '800' },
  listHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, marginTop: 8 },
  sectionTitle: { color: COLORS.text, fontSize: 17, fontWeight: '700', marginTop: 14, marginBottom: 10 },
  liveDot: { width: 8, height: 8, borderRadius: 4, marginRight: 6 },
  liveText: { color: COLORS.textMuted, fontSize: 12, fontWeight: '700' },
  empty: { color: COLORS.textMuted, textAlign: 'center', marginVertical: 18, marginHorizontal: 20 },
  tile: { backgroundColor: COLORS.card, borderRadius: 12, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: COLORS.border },
  tileAlarm: { borderColor: COLORS.red, borderWidth: 2 },
  tileHead: { flexDirection: 'row', alignItems: 'center' },
  tileName: { color: COLORS.text, fontSize: 18, fontWeight: '700' },
  tileSub: { color: COLORS.textMuted, fontSize: 13, marginTop: 2 },
  chip: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 3, marginLeft: 6 },
  chipText: { fontSize: 12, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 },
  infoCell: { width: '50%', paddingVertical: 5, paddingRight: 6 },
  infoLabel: { color: COLORS.textMuted, fontSize: 12, marginBottom: 3 },
  infoValue: { color: COLORS.text, fontSize: 16, fontWeight: '600', marginLeft: 5 },
  track: { flexDirection: 'row', height: 8, borderRadius: 4, backgroundColor: COLORS.cardAlt, overflow: 'hidden', marginTop: 6 },
  fill: { height: 8, backgroundColor: COLORS.green },
  cashBox: { backgroundColor: COLORS.cardAlt, borderRadius: 8, padding: 10, marginTop: 12 },
  cashAlarm: { backgroundColor: COLORS.redSoft, borderWidth: 2, borderColor: COLORS.red },
  cashTitle: { color: COLORS.text, fontWeight: '800', fontSize: 14 },
  cashLabel: { color: COLORS.textMuted, fontSize: 11, minHeight: 28 },
  cashValue: { fontSize: 15, fontWeight: '700', marginTop: 2 },
  cashDiff: { color: '#FF6B6B', fontWeight: '800', marginTop: 8 },
  cashOk: { color: COLORS.green, fontWeight: '700', marginTop: 8, fontSize: 13 },
  skippedBox: { backgroundColor: 'rgba(245,124,0,0.12)', borderColor: COLORS.orange, borderWidth: 1, borderRadius: 8, padding: 10, marginTop: 10 },
  skippedTitle: { color: COLORS.orange, fontWeight: '800', marginBottom: 2 },
  skippedItem: { color: COLORS.textMuted, marginTop: 4 },
  tileFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 },
  tileHint: { color: COLORS.textMuted, fontSize: 13 },
  trash: { padding: 4 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', padding: 14 },
  sheet: { backgroundColor: COLORS.card, borderRadius: 12, padding: 16, borderWidth: 1, borderColor: COLORS.border },
  sheetHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sheetTitle: { color: COLORS.text, fontSize: 20, fontWeight: '700' },
  hint: { color: COLORS.textMuted, fontSize: 13, marginBottom: 8 },
  error: { color: '#FF6B6B', marginBottom: 8 },
  errorBox: { backgroundColor: COLORS.redSoft, borderColor: COLORS.red, borderWidth: 1, borderRadius: 6, padding: 10, marginBottom: 12 },
  errorText: { color: '#FFB4B4', fontSize: 14 },
  formScreen: { flex: 1, backgroundColor: COLORS.bg },
  formHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.black,
  },
  formTitle: { color: COLORS.text, fontSize: 20, fontWeight: '600' },
  row2: { flexDirection: 'row' },
  col: { flex: 1 },
  coordsToggle: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, marginBottom: 6 },
  coordsToggleText: { color: COLORS.textMuted, flex: 1, marginHorizontal: 6, fontSize: 13 },
  editorHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  editorTitle: { color: COLORS.text, fontSize: 22, fontWeight: '700' },
  stateBar: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 8, padding: 8, marginBottom: 10, backgroundColor: COLORS.card },
  stateText: { color: COLORS.textMuted, marginLeft: 8, flex: 1, fontSize: 13 },
  metaCard: { backgroundColor: COLORS.card, borderRadius: 10, padding: 12 },
  estimateBox: {
    backgroundColor: 'rgba(0,184,67,0.08)',
    borderColor: COLORS.green,
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  estimateText: { color: COLORS.text, fontSize: 14, marginBottom: 4 },
  estimateValue: { color: COLORS.green, fontWeight: '800' },
  estimateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderColor: COLORS.green,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginTop: 2,
  },
  estimateBtnText: { color: COLORS.green, fontWeight: '700', marginLeft: 6, flexShrink: 1 },
  metaTitle: { color: COLORS.text, fontSize: 16, fontWeight: '800', marginBottom: 10 },
  cashField: {
    borderWidth: 1,
    borderColor: COLORS.green,
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
    backgroundColor: 'rgba(0,184,67,0.06)',
  },
  dateChip: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 6, marginRight: 8, marginTop: -4 },
  dateChipActive: { backgroundColor: COLORS.green, borderColor: COLORS.green },
  dateChipText: { color: COLORS.textMuted, fontWeight: '600' },
  summaryRow: { flexDirection: 'row', marginTop: 12 },
  summary: { flex: 1, paddingRight: 6 },
  summaryLabel: { color: COLORS.textMuted, fontSize: 12 },
  summaryValue: { color: COLORS.text, fontSize: 16, fontWeight: '700', marginTop: 2 },
  pointItem: { flexDirection: 'row', backgroundColor: COLORS.card, borderRadius: 10, padding: 12, marginBottom: 8 },
  pointNum: { width: 48, alignItems: 'center' },
  pointNumText: { color: COLORS.text, fontSize: 24 },
  pointEta: { color: COLORS.textMuted, fontSize: 12 },
  pointName: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  pointMeta: { color: COLORS.textMuted, fontSize: 13, marginTop: 2 },
  pointActions: { justifyContent: 'space-between', alignItems: 'center', marginLeft: 10, gap: 14 },
  bigButtons: { marginTop: 22 },
  tileParams: { color: COLORS.textMuted, fontSize: 13, marginTop: 8 },
  panelBackdrop: { flex: 1, flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.6)' },
  panel: {
    width: '86%',
    maxWidth: 400,
    backgroundColor: COLORS.bg,
    borderLeftWidth: 1,
    borderLeftColor: COLORS.border,
    paddingHorizontal: 14,
  },
  panelHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  panelTitle: { color: COLORS.text, fontSize: 21, fontWeight: '800' },
  panelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
  },
  panelName: { color: COLORS.text, fontSize: 16, fontWeight: '700' },
  panelStatus: { fontSize: 12, fontWeight: '700' },
  panelFoot: { borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 8, marginTop: 8 },
  panelLink: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11 },
  panelLinkText: { color: COLORS.text, fontSize: 16, marginLeft: 12 },
});
