import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { appAlert } from '../dialog';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { OFFICE_PHONE, COLORS, modalAnimation } from '../theme';
import { useApp } from '../store';
import { callPhone } from '../linking';
import {
  dayName,
  dayNumber,
  durationHHMM,
  formatAddress,
  formatClock,
  formatDateDots,
  formatLongDate,
  formatPLN,
  formatQty,
  minutesToHHMM,
  monthShort,
  routeSummary,
  routeView,
} from '../utils';
import { AppHeader, Footer, GreenButton, ModeBanner, StatItem } from '../components/common';
import RouteMap from '../components/RouteMap';
import PointCard from '../components/PointCard';
import { FinishRouteModal, SkipPointModal } from '../components/Modals';
import PdfButton from '../components/PdfButton';

const STATUS_LABEL = {
  planned: { text: 'Zaplanowana', color: COLORS.textMuted },
  active: { text: 'W trasie', color: COLORS.blue },
  completed: { text: 'Zakończona', color: COLORS.green },
};

function SubHeader({ route }) {
  return (
    <Text style={styles.subHeader}>
      {route.vehicle} • {formatDateDots(route.date)} • {route.loginAt ? formatClock(route.loginAt, true) : '--:--:--'}
    </Text>
  );
}

const WAITING_TEXT = 'Oczekiwanie na przydzielenie nowej trasy przez biuro…';

const isPreview = (route) => !route.loginAt && route.status !== 'completed';

function PreviewBanner({ route, inDetails }) {
  if (!isPreview(route) || route.points.length === 0) return null;
  return (
    <View style={styles.startBox}>
      <MaterialCommunityIcons name="eye-outline" size={28} color={COLORS.green} />
      <View style={{ flex: 1, marginLeft: 10 }}>
        <Text style={styles.startTitle}>Podgląd trasy – czas pracy jeszcze nie biegnie</Text>
        <Text style={styles.startText}>
          {inDetails
            ? 'Sprawdź mapę i punkty. Gdy wyruszasz, naciśnij „ROZPOCZNIJ TRASĘ” na dole ekranu.'
            : 'Otwórz trasę, aby zobaczyć mapę i punkty. Czas pracy ruszy po naciśnięciu „ROZPOCZNIJ TRASĘ”.'}
        </Text>
      </View>
    </View>
  );
}

function WaitingBanner({ route }) {
  if (!isPreview(route) || route.points.length > 0) return null;
  return (
    <View style={[styles.startBox, { borderColor: COLORS.border, backgroundColor: COLORS.card }]}>
      <ActivityIndicator color={COLORS.green} />
      <View style={{ flex: 1, marginLeft: 12 }}>
        <Text style={styles.startTitle}>{WAITING_TEXT}</Text>
        <Text style={styles.startText}>Nowa trasa pojawi się tutaj automatycznie – nie trzeba się wylogowywać.</Text>
      </View>
    </View>
  );
}

export function isSettled(route) {
  return route.status === 'completed' && route.declaredCash != null;
}

function SettledBanner({ route, driver }) {
  if (!isSettled(route)) return null;
  return (
    <View style={[styles.settledBox, { flexDirection: 'column', alignItems: 'stretch' }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <MaterialCommunityIcons name="check-decagram" size={26} color={COLORS.green} />
        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text style={styles.startTitle}>Trasa zakończona. {WAITING_TEXT}</Text>
          <Text style={styles.startText}>
            Zakończono o {formatClock(route.finishedAt)} • gotówka {formatPLN(route.declaredCash)}. Nowa trasa pojawi
            się tutaj automatycznie.
          </Text>
        </View>
      </View>
      <PdfButton driver={driver} style={{ minHeight: 48, marginTop: 10 }} />
    </View>
  );
}

function LogoutLockedModal({ visible, onClose, onGoToSettlement }) {
  return (
    <Modal visible={visible} transparent animationType={modalAnimation('fade')} onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}>
            <MaterialCommunityIcons name="lock" size={28} color={COLORS.yellow} />
            <Text style={styles.sheetTitle}>Wylogowanie zablokowane</Text>
          </View>
          <Text style={styles.sheetText}>
            Wylogować się można tylko i wyłącznie po rozliczeniu trasy. Zakończ trasę przyciskiem „Zakończ trasę” i
            podaj łączną kwotę pobranej gotówki – dopiero wtedy wylogowanie zostanie odblokowane.
          </Text>
          <GreenButton
            icon="flag-checkered"
            label="Przejdź do rozliczenia"
            onPress={onGoToSettlement}
            style={{ flex: 0, marginTop: 16 }}
          />
          <GreenButton label="Zamknij" color={COLORS.cardAlt} onPress={onClose} style={{ flex: 0, marginTop: 10 }} />
        </View>
      </View>
    </Modal>
  );
}

function RoutesList({ route, driver, onOpen }) {
  const summary = routeSummary(route);
  const { totals } = summary;
  const status = STATUS_LABEL[route.status] || STATUS_LABEL.planned;
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
      <View style={styles.titleRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Trasy</Text>
          <SubHeader route={route} />
        </View>
        <View style={styles.liveTag}>
          <View style={styles.liveDot} />
          <Text style={styles.liveText}>NA ŻYWO</Text>
        </View>
      </View>

      <WaitingBanner route={route} />
      <PreviewBanner route={route} />
      <SettledBanner route={route} driver={driver} />

      <Pressable onPress={onOpen} style={({ pressed }) => [styles.routeCard, pressed && { opacity: 0.9 }]}>
        <View style={styles.dateCol}>
          <Text style={styles.dateNum}>{dayNumber(route.date)}</Text>
          <Text style={styles.dateMonth}>{monthShort(route.date)}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.dayName}>{dayName(route.date)}</Text>
          <View style={styles.metaRow}>
            <MaterialCommunityIcons name="map-marker-outline" size={18} color={COLORS.textMuted} />
            <Text style={styles.metaText}>{totals.stops}</Text>
            <MaterialCommunityIcons name="map-marker-path" size={18} color={COLORS.textMuted} style={styles.metaGap} />
            <Text style={styles.metaText}>{formatQty(summary.distanceKm)} km</Text>
            <MaterialCommunityIcons name="timer-outline" size={18} color={COLORS.textMuted} style={styles.metaGap} />
            <Text style={styles.metaText}>
              {minutesToHHMM(summary.start)}-{minutesToHHMM(summary.end)}
            </Text>
          </View>
          <View style={styles.metaRow}>
            <MaterialCommunityIcons name="account-circle" size={20} color={COLORS.textMuted} />
            <Text style={styles.metaText}>{route.driverName}</Text>
          </View>
          <View style={styles.metaRow}>
            <View style={[styles.dot, { backgroundColor: status.color }]} />
            <Text style={[styles.metaText, { color: status.color }]}>
              {status.text} • {totals.handledCount}/{totals.stops} punktów
            </Text>
          </View>
        </View>
        <MaterialCommunityIcons name="chevron-right" size={34} color={COLORS.textMuted} />
      </Pressable>

      {totals.stops === 0 && !isPreview(route) && (
        <Text style={styles.empty}>
          Brak punktów na trasie. Gdy administrator zapisze trasę, punkty pojawią się tutaj automatycznie.
        </Text>
      )}
      <ModeBanner />
      <Footer />
    </ScrollView>
  );
}

function RouteDetails({ route, driver, onBack }) {
  const { markPointDone, skipPoint, resetPointStatus, finishRoute, startRoute } = useApp();
  const [expandedId, setExpandedId] = useState(null);
  const [skipTarget, setSkipTarget] = useState(null);
  const [finishOpen, setFinishOpen] = useState(false);
  const scrollRef = useRef(null);
  const cardY = useRef({});
  const listY = useRef(0);

  const summary = useMemo(() => routeSummary(route), [route]);
  const { schedule, totals } = summary;
  const completed = route.status === 'completed';
  const preview = isPreview(route);

  const confirmStart = () =>
    appAlert(
      'ROZPOCZNIJ TRASĘ',
      'Godzina rozpoczęcia zostanie zapisana i od tej chwili biuro widzi Twój czas pracy na żywo. Rozpocząć trasę?',
      [
        { text: 'Anuluj', style: 'cancel' },
        { text: 'Rozpocznij', onPress: startRoute },
      ]
    );

  const mapPoints = useMemo(
    () =>
      route.points.map((p, i) => ({
        id: p.id,
        index: i + 1,
        name: p.name,
        address: formatAddress(p),
        lat: p.lat === '' ? null : p.lat,
        lng: p.lng === '' ? null : p.lng,
        status: p.status,
      })),
    [route.points]
  );

  const selectFromMap = useCallback((id) => {
    setExpandedId(id);
    const y = cardY.current[id];
    if (y != null && scrollRef.current) scrollRef.current.scrollTo({ y: listY.current + y - 8, animated: true });
  }, []);

  const confirmFinish = (cash) => {
    finishRoute(cash);
    setFinishOpen(false);
    appAlert(
      'Trasa zakończona',
      `Zadeklarowana gotówka: ${formatPLN(cash)}.\nRaport PDF pobierzesz przyciskiem „Pobierz / Udostępnij Raport PDF” pod trasą.`
    );
  };

  return (
    <>
      <ScrollView ref={scrollRef} contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={styles.detailsHeader}>
          <Pressable onPress={onBack} hitSlop={12} style={{ paddingRight: 10, paddingTop: 4 }}>
            <MaterialCommunityIcons name="chevron-left" size={36} color={COLORS.textMuted} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.detailsTitle}>
              {dayName(route.date)} • {formatLongDate(route.date)}
            </Text>
            <SubHeader route={route} />
          </View>
        </View>

        <PreviewBanner route={route} inDetails />
        <WaitingBanner route={route} />

        <RouteMap depot={null} points={mapPoints} selectedId={expandedId} onSelect={selectFromMap} />

        <View style={styles.statsRow}>
          <StatItem label="Początek trasy" icon="timer-outline" value={minutesToHHMM(summary.start)} />
          <StatItem label="Koniec trasy" icon="flag-checkered" value={minutesToHHMM(summary.end)} />
          <StatItem label="Czas" icon="clock-time-four" value={durationHHMM(summary.duration)} />
        </View>
        <View style={styles.statsRow}>
          <StatItem label="Postoje" icon="map-marker-account" value={String(totals.stops)} />
          <StatItem label="Odległość" icon="map-marker-path" value={`${formatQty(summary.distanceKm)} km`} />
          <StatItem label="Waga" icon="weight-kilogram" value={`${formatQty(summary.weightKg)} kg`} />
        </View>
        <View style={styles.cashBox}>
          <MaterialCommunityIcons name="cash-multiple" size={30} color={COLORS.yellowText} />
          <View style={{ marginLeft: 10, flex: 1 }}>
            <Text style={styles.cashLabel}>Gotówka do pobrania (suma z punktów)</Text>
            <Text style={styles.cashValue}>{formatPLN(totals.cashTotal)}</Text>
            {totals.cashFromDone > 0 && (
              <Text style={styles.cashLabel}>Pobrano w zrealizowanych: {formatPLN(totals.cashFromDone)}</Text>
            )}
          </View>
          <Text style={styles.cashProgress}>
            {totals.handledCount}/{totals.stops}
            {'\n'}pkt
          </Text>
        </View>

        <View onLayout={(e) => (listY.current = e.nativeEvent.layout.y)}>
          {route.points.map((p, i) => (
            <View key={p.id} onLayout={(e) => (cardY.current[p.id] = e.nativeEvent.layout.y)}>
              <PointCard
                point={p}
                index={i + 1}
                schedule={schedule.byId[p.id]}
                expanded={expandedId === p.id}
                onToggle={() => setExpandedId((cur) => (cur === p.id ? null : p.id))}
                onDone={() => markPointDone(p.id)}
                onSkip={() => setSkipTarget(p)}
                onUndo={() => resetPointStatus(p.id)}
                readOnly={completed || preview}
              />
            </View>
          ))}
        </View>

        {route.points.length === 0 && !preview && (
          <Text style={styles.empty}>Brak punktów na trasie. Administrator może je dodać w swoim panelu.</Text>
        )}

        <View style={{ marginHorizontal: 12, marginTop: 6 }}>
          {completed ? (
            <View style={styles.finishedBox}>
              <MaterialCommunityIcons name="flag-checkered" size={28} color={COLORS.green} />
              <View style={{ marginLeft: 10, flex: 1 }}>
                <Text style={styles.finishedTitle}>Trasa zakończona o {formatClock(route.finishedAt)}</Text>
                <Text style={styles.finishedText}>Zadeklarowana gotówka: {formatPLN(route.declaredCash)}</Text>
                <Text style={styles.finishedText}>{WAITING_TEXT}</Text>
              </View>
            </View>
          ) : preview ? (
            route.points.length > 0 && (
              <GreenButton
                icon="play-circle"
                label="ROZPOCZNIJ TRASĘ"
                onPress={confirmStart}
                style={{ flex: 0, minHeight: 64 }}
              />
            )
          ) : (
            <GreenButton
              icon="flag-checkered"
              label="Zakończ trasę"
              onPress={() => setFinishOpen(true)}
              style={{ flex: 0, minHeight: 58 }}
            />
          )}
          {completed && <PdfButton driver={driver} style={{ marginTop: 10, minHeight: 54 }} />}
          <GreenButton
            icon="phone"
            label="Telefon do biura"
            color={COLORS.cardAlt}
            onPress={() => callPhone(OFFICE_PHONE)}
            style={{ flex: 0, marginTop: 10 }}
          />
        </View>
        <Footer />
      </ScrollView>

      <SkipPointModal
        visible={!!skipTarget}
        point={skipTarget}
        onClose={() => setSkipTarget(null)}
        onConfirm={(reason) => {
          skipPoint(skipTarget.id, reason);
          setSkipTarget(null);
        }}
      />
      <FinishRouteModal
        visible={finishOpen}
        totals={totals}
        onClose={() => setFinishOpen(false)}
        onConfirm={confirmFinish}
      />
    </>
  );
}

export default function DriverScreen() {
  const { session, myDriver, logout } = useApp();
  const insets = useSafeAreaInsets();
  const [view, setView] = useState('list');
  const [lockedOpen, setLockedOpen] = useState(false);

  const route = useMemo(() => (myDriver ? routeView(myDriver) : null), [myDriver]);
  const canLogout = myDriver === null || (!!route && (isSettled(route) || !route.loginAt));

  const seenRouteId = useRef(null);
  const autoOpenId = useRef(null);
  const routeId = route?.id;
  const pointCount = route?.points.length ?? 0;
  const routeFinished = route?.status === 'completed';
  useEffect(() => {
    if (!routeId) return;
    if (seenRouteId.current && seenRouteId.current !== routeId) {
      autoOpenId.current = routeId;
      setView('list');
    } else if (!seenRouteId.current && pointCount === 0 && !routeFinished) {
      autoOpenId.current = routeId;
    }
    seenRouteId.current = routeId;
    if (autoOpenId.current === routeId && pointCount > 0 && !routeFinished) {
      autoOpenId.current = null;
      setView('details');
    }
  }, [routeId, pointCount, routeFinished]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (view === 'details') {
        setView('list');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [view]);

  const confirmLogout = () => {
    if (!canLogout) {
      setLockedOpen(true);
      return;
    }
    appAlert('Wyloguj', 'Czy na pewno chcesz się wylogować?', [
      { text: 'Anuluj', style: 'cancel' },
      { text: 'Wyloguj', style: 'destructive', onPress: logout },
    ]);
  };

  let content;
  if (myDriver === undefined) {
    content = (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.green} />
        <Text style={[styles.empty, { marginTop: 12 }]}>Wczytywanie trasy…</Text>
        <ModeBanner />
      </View>
    );
  } else if (myDriver === null) {
    content = (
      <View style={{ padding: 20 }}>
        <Text style={styles.empty}>
          Twoje konto ({session.plate}) zostało usunięte przez administratora. Zaloguj się ponownie lub skontaktuj
          się z biurem (dyspozytornią).
        </Text>
        <GreenButton label="Wróć do logowania" onPress={logout} style={{ flex: 0 }} />
      </View>
    );
  } else if (view === 'list') {
    content = (
      <RoutesList route={route} driver={myDriver} onOpen={() => setView('details')} />
    );
  } else {
    content = <RouteDetails key={route.id} route={route} driver={myDriver} onBack={() => setView('list')} />;
  }

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom }]}>
      <AppHeader
        menuTitle={myDriver?.name || session.driverName}
        menuSubtitle={`Pojazd ${myDriver?.plate || session.plate}`}
        menuItems={[
          { label: 'Moje trasy', icon: 'format-list-bulleted', onPress: () => setView('list') },
          { label: 'Telefon do biura', icon: 'phone', onPress: () => callPhone(OFFICE_PHONE) },
          canLogout
            ? { label: 'Wyloguj', icon: 'logout', onPress: confirmLogout, danger: true }
            : { label: 'Wyloguj (po rozliczeniu trasy)', icon: 'lock', onPress: confirmLogout },
        ]}
      />
      {content}
      <LogoutLockedModal
        visible={lockedOpen}
        onClose={() => setLockedOpen(false)}
        onGoToSettlement={() => {
          setLockedOpen(false);
          setView('details');
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 18, paddingBottom: 18 },
  title: { color: COLORS.text, fontSize: 28 },
  subHeader: { color: COLORS.textMuted, fontSize: 17, marginTop: 2 },
  liveTag: { flexDirection: 'row', alignItems: 'center' },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.red, marginRight: 6 },
  liveText: { color: COLORS.textMuted, fontSize: 12, fontWeight: '800' },
  startBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,184,67,0.12)',
    borderColor: COLORS.green,
    borderWidth: 1,
    borderRadius: 10,
    marginHorizontal: 12,
    marginBottom: 14,
    padding: 12,
  },
  startTitle: { color: COLORS.text, fontSize: 16, fontWeight: '700' },
  startText: { color: COLORS.textMuted, fontSize: 13, marginTop: 2 },
  routeCard: {
    backgroundColor: COLORS.card,
    borderRadius: 10,
    marginHorizontal: 12,
    paddingVertical: 14,
    paddingRight: 10,
    flexDirection: 'row',
    alignItems: 'center',
  },
  dateCol: { width: 68, alignItems: 'center' },
  dateNum: { color: COLORS.text, fontSize: 36 },
  dateMonth: { color: COLORS.textMuted, fontSize: 16, marginTop: 2 },
  dayName: { color: COLORS.text, fontSize: 28, marginBottom: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 5, flexWrap: 'wrap' },
  metaText: { color: COLORS.textMuted, fontSize: 16, marginLeft: 5 },
  metaGap: { marginLeft: 9 },
  dot: { width: 10, height: 10, borderRadius: 5, marginLeft: 5 },
  empty: { color: COLORS.textMuted, textAlign: 'center', marginHorizontal: 24, marginVertical: 18, fontSize: 15 },
  detailsHeader: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 10, paddingVertical: 16 },
  detailsTitle: { color: COLORS.text, fontSize: 26 },
  statsRow: { flexDirection: 'row', paddingHorizontal: 16, marginTop: 20 },
  cashBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.yellow,
    borderRadius: 8,
    marginHorizontal: 12,
    marginTop: 20,
    marginBottom: 18,
    padding: 14,
  },
  cashLabel: { color: COLORS.yellowText, fontSize: 15, fontWeight: '600' },
  cashValue: { color: COLORS.yellowText, fontSize: 26, fontWeight: '800' },
  cashProgress: { color: COLORS.yellowText, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  settledBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,184,67,0.12)',
    borderColor: COLORS.green,
    borderWidth: 1,
    borderRadius: 10,
    marginHorizontal: 12,
    marginBottom: 14,
    padding: 12,
  },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', padding: 14 },
  sheet: { backgroundColor: COLORS.card, borderRadius: 12, padding: 16, borderWidth: 1, borderColor: COLORS.yellow },
  sheetTitle: { color: COLORS.text, fontSize: 20, fontWeight: '700', marginLeft: 10, flex: 1 },
  sheetText: { color: COLORS.textMuted, fontSize: 15, lineHeight: 21 },
  finishedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,184,67,0.12)',
    borderColor: COLORS.green,
    borderWidth: 1,
    borderRadius: 8,
    padding: 14,
  },
  finishedTitle: { color: COLORS.text, fontSize: 17, fontWeight: '700' },
  finishedText: { color: COLORS.textMuted, fontSize: 15, marginTop: 2 },
});
