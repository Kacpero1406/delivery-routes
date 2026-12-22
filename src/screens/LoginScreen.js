import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../theme';
import { useApp } from '../store';
import { normalizePlate } from '../utils';
import { AppHeader, Field, Footer, GreenButton, ModeBanner } from '../components/common';
import { BigLogo } from '../components/Brand';

export default function LoginScreen() {
  const { loginDriver, loginAdmin } = useApp();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState('driver');
  const [driverName, setDriverName] = useState('');
  const [plate, setPlate] = useState('');
  const [adminLogin, setAdminLogin] = useState('');
  const [adminPass, setAdminPass] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const switchTab = (next) => {
    setTab(next);
    setError('');
  };

  const submitDriver = async () => {
    if (busy) return;
    const name = driverName.trim();
    const vehicle = normalizePlate(plate);
    if (name.split(/\s+/).length < 2) {
      setError('Podaj imię i nazwisko (np. Jan Testowy).');
      return;
    }
    if (!/^[A-Z0-9]{4,10}$/.test(vehicle)) {
      setError('Podaj poprawny numer rejestracyjny (np. DW 00000).');
      return;
    }
    setError('');
    setBusy(true);
    const result = await loginDriver(name, plate);
    setBusy(false);
    if (!result.ok) setError(`Nie udało się zalogować: ${result.error}`);
  };

  const submitAdmin = () => {
    if (!adminLogin.trim() || !adminPass) {
      setError('Podaj login i hasło administratora.');
      return;
    }
    const ok = loginAdmin(adminLogin, adminPass);
    if (!ok) setError('Nieprawidłowy login lub hasło administratora.');
    else setError('');
  };

  return (
    <View style={styles.screen}>
      <AppHeader showSync={false} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
          keyboardShouldPersistTaps="handled"
        >
          <BigLogo />
          <Text style={styles.title}>Logowanie</Text>
          <Text style={styles.subtitle}>System zarządzania dostawami</Text>

          <View style={styles.tabs}>
            {[
              { key: 'driver', label: 'Kierowca', icon: 'steering' },
              { key: 'admin', label: 'Administrator', icon: 'shield-account' },
            ].map((t) => (
              <Pressable
                key={t.key}
                onPress={() => switchTab(t.key)}
                style={[styles.tab, tab === t.key && styles.tabActive]}
              >
                <MaterialCommunityIcons
                  name={t.icon}
                  size={20}
                  color={tab === t.key ? COLORS.text : COLORS.textMuted}
                />
                <Text style={[styles.tabText, tab === t.key && styles.tabTextActive]}>{t.label}</Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.card}>
            {tab === 'driver' ? (
              <>
                <Field
                  label="Imię i Nazwisko"
                  placeholder="np. Jan Testowy"
                  value={driverName}
                  onChangeText={setDriverName}
                  autoCapitalize="words"
                  autoCorrect={false}
                  returnKeyType="next"
                  maxLength={100}
                />
                <Field
                  label="Numer rejestracyjny pojazdu"
                  placeholder="np. DW 00000"
                  value={plate}
                  onChangeText={(t) => setPlate(t.toUpperCase())}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  returnKeyType="go"
                  maxLength={20}
                  onSubmitEditing={submitDriver}
                />
                <Text style={styles.info}>
                  Po zalogowaniu zobaczysz podgląd trasy. Czas pracy zacznie się liczyć dopiero po naciśnięciu „ROZPOCZNIJ TRASĘ”.
                </Text>
              </>
            ) : (
              <>
                <Field
                  label="Login"
                  placeholder="Login administratora"
                  value={adminLogin}
                  onChangeText={setAdminLogin}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <View>
                  <Field
                    label="Hasło"
                    placeholder="Hasło"
                    value={adminPass}
                    onChangeText={setAdminPass}
                    secureTextEntry={!showPass}
                    autoCapitalize="none"
                    autoCorrect={false}
                    onSubmitEditing={submitAdmin}
                    inputStyle={{ paddingRight: 48 }}
                  />
                  <Pressable style={styles.eye} onPress={() => setShowPass((v) => !v)} hitSlop={10}>
                    <MaterialCommunityIcons name={showPass ? 'eye-off' : 'eye'} size={22} color={COLORS.textMuted} />
                  </Pressable>
                </View>
              </>
            )}

            {!!error && (
              <View style={styles.errorBox}>
                <MaterialCommunityIcons name="alert-circle" size={20} color={COLORS.red} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            <GreenButton
              icon="login"
              label={busy ? 'Łączenie z serwerem…' : tab === 'driver' ? 'Zaloguj się' : 'Zaloguj jako administrator'}
              disabled={busy}
              onPress={tab === 'driver' ? submitDriver : submitAdmin}
              style={{ flex: 0, marginTop: 8 }}
            />
          </View>
          <ModeBanner />
          <Footer />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 16 },
  title: { color: COLORS.text, fontSize: 30, marginTop: 8 },
  subtitle: { color: COLORS.textMuted, fontSize: 15, marginTop: 2, marginBottom: 20 },
  tabs: {
    flexDirection: 'row',
    backgroundColor: COLORS.card,
    borderRadius: 10,
    padding: 4,
    marginBottom: 14,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 8,
  },
  tabActive: { backgroundColor: COLORS.green },
  tabText: { color: COLORS.textMuted, fontSize: 16, marginLeft: 6, fontWeight: '600' },
  tabTextActive: { color: COLORS.text },
  card: { backgroundColor: COLORS.card, borderRadius: 10, padding: 16 },
  info: { color: COLORS.textMuted, fontSize: 13, marginBottom: 8 },
  eye: { position: 'absolute', right: 12, top: 38 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.redSoft,
    borderColor: COLORS.red,
    borderWidth: 1,
    borderRadius: 6,
    padding: 10,
    marginBottom: 8,
  },
  errorText: { color: '#FFB4B4', marginLeft: 8, flex: 1, fontSize: 14 },
  footer: { color: COLORS.textMuted, textAlign: 'center', marginTop: 24, fontSize: 15 },
});
