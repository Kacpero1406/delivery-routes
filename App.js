const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { COLORS } from './src/theme';
import { AppProvider, useApp } from './src/store';
import { BigLogo } from './src/components/Brand';
import { DialogHost } from './src/dialog';
import LoginScreen from './src/screens/LoginScreen';
import DriverScreen from './src/screens/DriverScreen';
import AdminScreen from './src/screens/AdminScreen';

function Root() {
  const { ready, session } = useApp();
  if (!ready) {
    return (
      <View style={styles.loading}>
        <BigLogo size={200} />
        <ActivityIndicator size="large" color={COLORS.silver} />
      </View>
    );
  }
  if (session?.role === 'driver') return <DriverScreen key={session.driverId} />;
  if (session?.role === 'admin') return <AdminScreen />;
  return <LoginScreen />;
}

export default function App() {
  return (
    <SafeAreaProvider style={{ backgroundColor: COLORS.black }}>
      <AppProvider firebaseConfig={firebaseConfig}>
        <StatusBar style="light" />
        <Root />
        <DialogHost />
      </AppProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, backgroundColor: COLORS.black, alignItems: 'center', justifyContent: 'center' },
});
