import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { OFFICE_PHONE, OFFICE_PHONE_DISPLAY, COLORS, modalAnimation } from '../theme';
import { callPhone } from '../linking';
import { formatPLN, toNumber } from '../utils';
import { Checkbox, Field, GreenButton } from './common';

function Sheet({ visible, onClose, title, children }) {
  return (
    <Modal visible={visible} transparent animationType={modalAnimation('fade')} onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={12}>
              <MaterialCommunityIcons name="close" size={26} color={COLORS.textMuted} />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 6 }}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function SkipPointModal({ visible, point, onClose, onConfirm }) {
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    if (visible) {
      setReason('');
      setConfirmed(false);
    }
  }, [visible, point?.id]);

  const canSubmit = reason.trim().length > 0 && confirmed;
  const submitted = useRef(false);
  useEffect(() => {
    if (visible) submitted.current = false;
  }, [visible]);

  return (
    <Sheet visible={visible} onClose={onClose} title="Pomiń punkt">
      {!!point && <Text style={styles.pointName}>{point.name}</Text>}
      <View style={styles.warnRedYellow}>
        <View style={styles.warnHead}>
          <MaterialCommunityIcons name="alert-octagon" size={26} color={COLORS.red} />
          <Text style={styles.warnHeadText}>UWAGA</Text>
        </View>
        <Text style={styles.warnText}>
          Pominięcie punktu jest możliwe <Text style={styles.bold}>wyłącznie po uprzedniej konsultacji z biurem</Text>.
          Pilnie skontaktuj się z dyspozytornią pod numerem: <Text style={styles.bold}>{OFFICE_PHONE_DISPLAY}</Text>. W
          przeciwnym razie pracownik zobowiązany jest oczekiwać w punkcie dostawy{' '}
          <Text style={styles.bold}>minimum 15 minut</Text> od momentu próby kontaktu telefonicznego.
        </Text>
        <GreenButton
          icon="phone-in-talk"
          label={`Telefon do biura (${OFFICE_PHONE_DISPLAY})`}
          color={COLORS.red}
          onPress={() => callPhone(OFFICE_PHONE)}
          style={{ flex: 0, marginTop: 12 }}
        />
      </View>

      <Field
        label="Powód pominięcia (wymagane)"
        placeholder="Podaj dokładny powód pominięcia punktu..."
        value={reason}
        onChangeText={setReason}
        multiline
      />
      <Checkbox
        checked={confirmed}
        onToggle={() => setConfirmed((v) => !v)}
        label="Potwierdzam konsultację z biurem lub odczekanie regulaminowych 15 minut"
      />
      <GreenButton
        icon="skip-next-circle"
        label="Zatwierdź pominięcie"
        color={COLORS.orange}
        disabled={!canSubmit}
        onPress={() => {
          if (submitted.current) return;
          submitted.current = true;
          onConfirm(reason.trim());
        }}
        style={{ flex: 0, marginTop: 14 }}
      />
    </Sheet>
  );
}

export function FinishRouteModal({ visible, totals, onClose, onConfirm }) {
  const [cash, setCash] = useState('');
  const submitted = useRef(false);

  useEffect(() => {
    if (visible) {
      setCash('');
      submitted.current = false;
    }
  }, [visible]);

  const normalized = cash.replace(',', '.').trim();
  const valid = normalized !== '' && /^\d+(\.\d{1,2})?$/.test(normalized);
  const pendingCount = totals ? totals.stops - totals.handledCount : 0;

  return (
    <Sheet visible={visible} onClose={onClose} title="Zakończ trasę">
      <View style={styles.warnRed}>
        <View style={styles.warnHead}>
          <MaterialCommunityIcons name="shield-alert" size={26} color={COLORS.red} />
          <Text style={[styles.warnHeadText, { color: COLORS.red }]}>UWAGA</Text>
        </View>
        <Text style={styles.warnTextLight}>
          Administrator widzi wszystkie dane oraz dokładne rozliczenie trasy w czasie rzeczywistym. W razie próby
          oszustwa lub podania nieprawdziwej kwoty grozi kara.
        </Text>
      </View>

      {!!totals && (
        <View style={styles.summary}>
          <Text style={styles.summaryText}>
            Punkty zrealizowane: <Text style={styles.summaryValue}>{totals.doneCount}</Text> / {totals.stops}
          </Text>
          <Text style={styles.summaryText}>
            Punkty pominięte: <Text style={styles.summaryValue}>{totals.skippedCount}</Text>
          </Text>
          {pendingCount > 0 && (
            <Text style={[styles.summaryText, { color: COLORS.yellow, marginTop: 6 }]}>
              Uwaga: {pendingCount} pkt nie ma statusu (ani zrealizowany, ani pominięty).
            </Text>
          )}
        </View>
      )}

      <Field
        label="Podaj łączną kwotę pobranej gotówki od klientów (PLN)"
        placeholder="np. 2495,70"
        keyboardType="decimal-pad"
        value={cash}
        onChangeText={(t) => setCash(t.replace(/[^\d.,]/g, ''))}
      />
      {cash !== '' && !valid && <Text style={styles.error}>Podaj poprawną kwotę, np. 1250 lub 1250,50</Text>}
      {valid && <Text style={styles.hint}>Deklarujesz: {formatPLN(toNumber(normalized))}</Text>}

      <GreenButton
        icon="flag-checkered"
        label="Zatwierdź i zakończ trasę"
        disabled={!valid}
        onPress={() => {
          if (submitted.current) return;
          submitted.current = true;
          onConfirm(toNumber(normalized));
        }}
        style={{ flex: 0, marginTop: 14 }}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', padding: 14 },
  sheet: {
    backgroundColor: COLORS.card,
    borderRadius: 12,
    padding: 16,
    maxHeight: '92%',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  sheetTitle: { color: COLORS.text, fontSize: 22, fontWeight: '600' },
  pointName: { color: COLORS.textMuted, fontSize: 15, marginBottom: 10 },
  warnRedYellow: {
    backgroundColor: COLORS.yellow,
    borderWidth: 3,
    borderColor: COLORS.red,
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
  },
  warnRed: {
    backgroundColor: COLORS.redSoft,
    borderWidth: 2,
    borderColor: COLORS.red,
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
  },
  warnHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  warnHeadText: { color: COLORS.red, fontSize: 20, fontWeight: '900', marginLeft: 8 },
  warnText: { color: '#000', fontSize: 15, lineHeight: 21 },
  warnTextLight: { color: COLORS.text, fontSize: 15, lineHeight: 21 },
  bold: { fontWeight: '900' },
  summary: { backgroundColor: COLORS.cardAlt, borderRadius: 8, padding: 12, marginBottom: 14 },
  summaryText: { color: COLORS.textMuted, fontSize: 15, marginVertical: 1 },
  summaryValue: { color: COLORS.text, fontWeight: '700' },
  error: { color: '#FF6B6B', marginTop: -6, marginBottom: 6 },
  hint: { color: COLORS.green, marginTop: -6, marginBottom: 6 },
});
