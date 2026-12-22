import React, { useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS } from '../theme';
import { callPhone, openNavigation } from '../linking';
import {
  durationHHMM,
  formatAddress,
  formatClock,
  formatPLN,
  formatQty,
  isCompleted,
  minutesToHHMM,
  toNumber,
} from '../utils';
import { GreenButton, YellowBar } from './common';

function DetailRow({ label, value, valueStyle, onPress }) {
  return (
    <Pressable style={styles.detailRow} onPress={onPress} disabled={!onPress}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={[styles.detailValue, valueStyle]}>{value}</Text>
    </Pressable>
  );
}

function StatusBadge({ point }) {
  if (isCompleted(point)) {
    return (
      <View style={[styles.badge, { backgroundColor: 'rgba(0,184,67,0.18)', borderColor: COLORS.green }]}>
        <MaterialCommunityIcons name="check-circle" size={18} color={COLORS.green} />
        <Text style={[styles.badgeText, { color: COLORS.green }]}>ZREALIZOWANO {formatClock(point.doneAt)}</Text>
      </View>
    );
  }
  if (point.status === 'skipped') {
    return (
      <View style={[styles.badge, { backgroundColor: 'rgba(229,37,33,0.15)', borderColor: COLORS.red }]}>
        <MaterialCommunityIcons name="close-circle" size={18} color={COLORS.red} />
        <Text style={[styles.badgeText, { color: COLORS.red }]}>POMINIĘTO {formatClock(point.skippedAt)}</Text>
      </View>
    );
  }
  return null;
}

function CashBadge({ cash }) {
  const amount = toNumber(cash);
  if (amount <= 0) {
    return (
      <View style={styles.cashRow}>
        <MaterialCommunityIcons name="cash-remove" size={18} color={COLORS.textMuted} />
        <Text style={styles.noCashText}>Bez pobrania gotówki</Text>
      </View>
    );
  }
  return (
    <View style={[styles.cashRow, styles.cashChip]}>
      <MaterialCommunityIcons name="cash-multiple" size={20} color={COLORS.green} />
      <Text style={styles.cashText}>Do pobrania: {formatPLN(amount)}</Text>
    </View>
  );
}

export default function PointCard({
  point,
  index,
  schedule,
  expanded,
  onToggle,
  onDone,
  onSkip,
  onUndo,
  readOnly,
}) {
  const address = formatAddress(point);
  const completed = isCompleted(point);
  const skipped = point.status === 'skipped';
  const pending = !completed && !skipped;
  const hasPhone = !!String(point.phone || '').trim();
  const lock = useRef(0);
  const once = (fn) => () => {
    const now = Date.now();
    if (now - lock.current < 1000) return;
    lock.current = now;
    fn();
  };

  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={onToggle}
        style={({ pressed }) => [
          styles.card,
          completed && styles.cardCompleted,
          skipped && styles.cardSkipped,
          pressed && { opacity: 0.92 },
        ]}
      >
        <View style={styles.left}>
          {completed ? (
            <View style={styles.checkCircle}>
              <MaterialCommunityIcons name="check-bold" size={26} color={COLORS.text} />
            </View>
          ) : skipped ? (
            <View style={[styles.checkCircle, { backgroundColor: COLORS.red }]}>
              <MaterialCommunityIcons name="close-thick" size={26} color={COLORS.text} />
            </View>
          ) : (
            <Text style={styles.index}>{index}</Text>
          )}
          {!pending && <Text style={styles.smallIndex}>pkt {index}</Text>}
          <Text style={styles.eta}>{minutesToHHMM(schedule?.eta)}</Text>
        </View>
        <View style={styles.middle}>
          <Text style={[styles.name, !pending && styles.nameDim]}>{point.name.toUpperCase()}</Text>
          <View style={styles.addressRow}>
            <MaterialCommunityIcons name="map-marker-outline" size={20} color={COLORS.textMuted} />
            <Text style={[styles.metaText, { flex: 1 }]}>{address}</Text>
          </View>
          <View style={styles.metaRow}>
            {schedule?.outsideWindow ? (
              <MaterialCommunityIcons name="alert" size={20} color={COLORS.yellow} />
            ) : (
              <MaterialCommunityIcons name="timer-outline" size={20} color={COLORS.textMuted} />
            )}
            <Text style={styles.metaText}>{point.timeWindow || '--'}</Text>
            <MaterialCommunityIcons name="map-marker-path" size={20} color={COLORS.textMuted} style={{ marginLeft: 14 }} />
            <Text style={styles.metaText}>{formatQty(point.distanceKm)} km</Text>
            <MaterialCommunityIcons name="weight-kilogram" size={20} color={COLORS.textMuted} style={{ marginLeft: 14 }} />
            <Text style={styles.metaText}>{formatQty(point.weightKg)} kg</Text>
          </View>
          <StatusBadge point={point} />
          <CashBadge cash={point.cash} />
          {!!point.note && <YellowBar>{point.note}</YellowBar>}
          {hasPhone && (
            <YellowBar onPress={() => callPhone(point.phone)}>
              <MaterialCommunityIcons name="phone" size={16} color={COLORS.yellowText} /> Tel {point.phone}
            </YellowBar>
          )}
        </View>
        <MaterialCommunityIcons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={32}
          color={COLORS.textMuted}
          style={styles.chevron}
        />
      </Pressable>

      {expanded && (
        <View style={[styles.details, completed && styles.cardCompleted]}>
          <DetailRow label="Numer" value={point.systemNumber || '--'} />
          <DetailRow label="Nazwa" value={point.name} />
          <DetailRow label="Adres" value={address} />
          <DetailRow label="Zamówienie" value={point.orderNumber || '--'} />
          <DetailRow label="Czas oczekiwania" value={durationHHMM(schedule?.wait)} />
          <DetailRow label="Czas u klienta" value={durationHHMM(schedule?.service)} />
          <DetailRow label="Waga" value={`${formatQty(point.weightKg)} kg`} />
          <DetailRow
            label="Do pobrania"
            value={toNumber(point.cash) > 0 ? formatPLN(point.cash) : 'Bez pobrania (0,00 PLN)'}
            valueStyle={toNumber(point.cash) > 0 && { color: COLORS.yellow, fontWeight: '800' }}
          />
          <DetailRow
            label="Telefon"
            value={hasPhone ? `${point.phone}  (dotknij, aby zadzwonić)` : '--'}
            valueStyle={hasPhone && { color: COLORS.green, fontWeight: '700' }}
            onPress={hasPhone ? () => callPhone(point.phone) : undefined}
          />
          <DetailRow label="Notatka" value={point.note || '--'} />
          {completed && (
            <DetailRow label="Zrealizowano" value={formatClock(point.doneAt)} valueStyle={{ color: COLORS.green, fontWeight: '700' }} />
          )}
          {skipped && <DetailRow label="Powód pominięcia" value={point.skipReason} valueStyle={{ color: '#FF8A80' }} />}

          <View style={styles.btnRow}>
            <GreenButton icon="directions" label="Nawiguj" onPress={() => openNavigation(point)} />
            <View style={{ width: 8 }} />
            <GreenButton icon="phone" label="Zadzwoń" onPress={() => callPhone(point.phone)} disabled={!hasPhone} />
          </View>

          {!readOnly && pending && (
            <>
              <GreenButton icon="check-circle" label="Zrealizowano punkt" onPress={once(onDone)} style={styles.fullBtn} />
              <GreenButton
                icon="skip-next-circle"
                label="Pomiń punkt"
                onPress={once(onSkip)}
                color={COLORS.orange}
                style={styles.fullBtn}
              />
            </>
          )}
          {!readOnly && !pending && (
            <GreenButton
              icon="undo"
              label={completed ? 'Cofnij odhaczenie punktu' : 'Cofnij pominięcie punktu'}
              onPress={once(onUndo)}
              color={COLORS.cardAlt}
              style={styles.fullBtn}
            />
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginHorizontal: 12, marginBottom: 14 },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 10,
    flexDirection: 'row',
    paddingVertical: 16,
    paddingRight: 8,
    borderWidth: 2,
    borderColor: COLORS.card,
  },
  cardCompleted: { borderColor: COLORS.green, backgroundColor: '#1F2A22' },
  cardSkipped: { borderColor: COLORS.red, backgroundColor: '#2A1F1F' },
  left: { width: 62, alignItems: 'center', justifyContent: 'center' },
  index: { fontSize: 34, color: COLORS.text },
  smallIndex: { color: COLORS.textMuted, fontSize: 12, marginTop: 4 },
  checkCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eta: { color: COLORS.textMuted, fontSize: 16, marginTop: 4 },
  middle: { flex: 1 },
  name: { color: COLORS.text, fontSize: 22, lineHeight: 28, marginBottom: 6 },
  nameDim: { color: '#C9CCD1' },
  addressRow: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4, flexWrap: 'wrap' },
  metaText: { color: COLORS.textMuted, fontSize: 16, marginLeft: 6, flexShrink: 1 },
  chevron: { alignSelf: 'center', marginLeft: 4 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginTop: 8,
  },
  badgeText: { fontSize: 14, fontWeight: '800', marginLeft: 5 },
  cashRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', marginTop: 8 },
  cashChip: {
    backgroundColor: 'rgba(0,184,67,0.12)',
    borderColor: COLORS.green,
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  cashText: { color: COLORS.text, fontSize: 16, fontWeight: '800', marginLeft: 6 },
  noCashText: { color: COLORS.textMuted, fontSize: 14, marginLeft: 6 },
  details: { backgroundColor: COLORS.card, borderRadius: 10, marginTop: 10, padding: 16, borderWidth: 2, borderColor: COLORS.card },
  detailRow: { flexDirection: 'row', paddingVertical: 5 },
  detailLabel: { width: 130, color: COLORS.textMuted, fontSize: 15 },
  detailValue: { flex: 1, flexShrink: 1, color: COLORS.textMuted, fontSize: 15 },
  btnRow: { flexDirection: 'row', marginTop: 16 },
  fullBtn: { flex: 0, marginTop: 10 },
});
