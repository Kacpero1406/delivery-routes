import { Platform } from 'react-native';

export const APP_NAME = 'TRASY';
export const APP_FOOTER = 'Trasy';

export const COLORS = {
  black: '#000000',
  silver: '#C9CCD1',
  silverDark: '#8C9096',
  bg: '#18191A',
  card: '#242526',
  cardAlt: '#2F3031',
  border: '#3A3B3C',
  text: '#FFFFFF',
  textMuted: '#9EA2A8',
  yellow: '#F7CB45',
  yellowText: '#000000',
  green: '#00B843',
  greenDark: '#008F34',
  red: '#E52521',
  redSoft: '#3A1D1D',
  orange: '#F57C00',
  blue: '#3EA6FF',
  inputBg: '#1F2021',
};

export const OFFICE_PHONE = process.env.EXPO_PUBLIC_OFFICE_PHONE || '000000000';
export const OFFICE_PHONE_DISPLAY = OFFICE_PHONE.replace(/(\d{3})(?=\d)/g, '$1 ');

export const START_BASE = {
  label: 'Baza startowa',
  address: process.env.EXPO_PUBLIC_BASE_ADDRESS || 'Rynek 1, 50-106 Wrocław',
  lat: Number(process.env.EXPO_PUBLIC_BASE_LAT || 51.1101),
  lng: Number(process.env.EXPO_PUBLIC_BASE_LNG || 17.0326),
};

export const ADMIN_LOGIN = process.env.EXPO_PUBLIC_ADMIN_LOGIN || 'demo';
export const ADMIN_PASSWORD = process.env.EXPO_PUBLIC_ADMIN_PASSWORD || 'demo';

export const modalAnimation = (type) => (Platform.OS === 'web' ? 'none' : type);
