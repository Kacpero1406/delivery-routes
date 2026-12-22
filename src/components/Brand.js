import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { APP_NAME, COLORS } from '../theme';

export function RouteMark({ size = 32 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Path
        d="M22 82 C 22 58, 58 70, 58 48"
        stroke={COLORS.silver}
        strokeWidth={8}
        strokeLinecap="round"
        strokeDasharray="1 15"
        fill="none"
      />
      <Circle cx={22} cy={84} r={9} fill={COLORS.silver} />
      <Path d="M62 8 C 45 8, 34 20, 34 34 C 34 52, 62 74, 62 74 C 62 74, 90 52, 90 34 C 90 20, 79 8, 62 8 Z" fill={COLORS.green} />
      <Circle cx={62} cy={34} r={11} fill={COLORS.black} />
    </Svg>
  );
}

export function HeaderLogo() {
  return (
    <View style={styles.headerRow}>
      <RouteMark size={32} />
      <Text style={styles.wordmark}>{APP_NAME}</Text>
    </View>
  );
}

export function BigLogo({ size = 190 }) {
  return (
    <View style={[styles.bigWrap, { width: size, height: size * 0.62 }]}>
      <RouteMark size={size * 0.46} />
    </View>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  wordmark: { color: COLORS.silver, fontSize: 24, fontWeight: '700', letterSpacing: 5, marginLeft: 10 },
  bigWrap: {
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.black,
    borderRadius: 16,
    marginBottom: 18,
  },
});
