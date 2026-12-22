import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { APP_FOOTER, COLORS, modalAnimation } from '../theme';
import { useApp } from '../store';
import { HeaderLogo } from './Brand';

export function SyncIndicator() {
  const { mode, sync, dbError } = useApp();
  let icon = 'cloud-check-outline';
  let color = COLORS.green;
  if (mode === 'local') {
    icon = 'cellphone';
    color = COLORS.yellow;
  } else if (dbError) {
    icon = 'cloud-alert';
    color = COLORS.red;
  } else if (sync.pending) {
    icon = 'cloud-upload-outline';
    color = COLORS.yellow;
  } else if (sync.fromCache) {
    icon = 'cloud-off-outline';
    color = COLORS.textMuted;
  }
  return <MaterialCommunityIcons name={icon} size={24} color={color} />;
}

export function ModeBanner() {
  const { mode, dbError, clearError, sync } = useApp();
  return (
    <>
      {mode === 'local' && (
        <View style={[styles.banner, { borderColor: COLORS.yellow }]}>
          <MaterialCommunityIcons name="cellphone" size={18} color={COLORS.yellow} />
          <Text style={styles.bannerText}>Tryb lokalny – dane tylko na tym telefonie.</Text>
        </View>
      )}
      {mode === 'cloud' && !dbError && (
        <View style={[styles.banner, { borderColor: sync.fromCache ? COLORS.border : COLORS.green }]}>
          <MaterialCommunityIcons
            name={sync.fromCache ? 'cloud-off-outline' : 'cloud-check-outline'}
            size={18}
            color={sync.fromCache ? COLORS.textMuted : COLORS.green}
          />
          <Text style={styles.bannerText}>
            {sync.fromCache
              ? 'Błąd połączenia z internetem – pokazuję ostatnie dane, zmiany wyślą się automatycznie.'
              : 'Połączono z serwerem – synchronizacja na żywo.'}
          </Text>
        </View>
      )}
      {!!dbError && (
        <Pressable onPress={clearError} style={[styles.banner, { borderColor: COLORS.red, backgroundColor: COLORS.redSoft }]}>
          <MaterialCommunityIcons name="alert-circle" size={18} color={COLORS.red} />
          <Text style={styles.bannerText}>{dbError} (dotknij, aby ukryć)</Text>
        </Pressable>
      )}
    </>
  );
}

export function Footer() {
  return <Text style={styles.footer}>{APP_FOOTER}</Text>;
}

export function AppHeader({ menuItems = [], menuTitle, menuSubtitle, showSync = true, onMenuPress }) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  return (
    <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
      <HeaderLogo />
      <View style={styles.headerRight}>
        {showSync && <SyncIndicator />}
        {(menuItems.length > 0 || onMenuPress) && (
          <Pressable hitSlop={12} onPress={() => (onMenuPress ? onMenuPress() : setOpen(true))} style={styles.menuBtn}>
            <MaterialCommunityIcons name="menu" size={30} color={COLORS.textMuted} />
          </Pressable>
        )}
      </View>
      <Modal visible={open} transparent animationType={modalAnimation('fade')} onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.menuBackdrop} onPress={() => setOpen(false)}>
          <View style={[styles.menuSheet, { marginTop: insets.top + 64 }]}>
            {!!menuTitle && <Text style={styles.menuTitle}>{menuTitle}</Text>}
            {!!menuSubtitle && <Text style={styles.menuSubtitle}>{menuSubtitle}</Text>}
            {menuItems.map((item) => (
              <Pressable
                key={item.label}
                style={({ pressed }) => [styles.menuItem, pressed && { backgroundColor: COLORS.cardAlt }]}
                onPress={() => {
                  setOpen(false);
                  item.onPress();
                }}
              >
                <MaterialCommunityIcons
                  name={item.icon}
                  size={22}
                  color={item.danger ? COLORS.red : COLORS.textMuted}
                />
                <Text style={[styles.menuItemText, item.danger && { color: COLORS.red }]}>{item.label}</Text>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

export function YellowBar({ children, onPress }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={styles.yellowBar}>
      <Text style={styles.yellowText}>{children}</Text>
    </Pressable>
  );
}

export function GreenButton({ icon, label, onPress, style, disabled, color = COLORS.green }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.greenBtn,
        { backgroundColor: disabled ? COLORS.border : color },
        pressed && !disabled && { opacity: 0.85 },
        style,
      ]}
    >
      {!!icon && <MaterialCommunityIcons name={icon} size={label ? 22 : 30} color={COLORS.text} />}
      {!!label && (
        <Text style={[styles.greenBtnText, disabled && { color: COLORS.textMuted }, icon && { marginLeft: 8 }]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

export function Checkbox({ checked, onToggle, label }) {
  return (
    <Pressable onPress={onToggle} style={styles.checkboxRow} hitSlop={6}>
      <MaterialCommunityIcons
        name={checked ? 'checkbox-marked' : 'checkbox-blank-outline'}
        size={28}
        color={checked ? COLORS.green : COLORS.textMuted}
      />
      <Text style={styles.checkboxLabel}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, style, inputStyle, ...props }) {
  return (
    <View style={[{ marginBottom: 12 }, style]}>
      {!!label && <Text style={styles.fieldLabel}>{label}</Text>}
      <TextInput
        placeholderTextColor="#6B6F75"
        selectionColor={COLORS.green}
        style={[styles.input, props.multiline && { minHeight: 90, textAlignVertical: 'top' }, inputStyle]}
        {...props}
      />
    </View>
  );
}

export function StatItem({ label, icon, iconColor = COLORS.green, value, valueStyle, flex = 1 }) {
  return (
    <View style={[styles.statItem, { flex }]}>
      <Text style={styles.statLabel}>{label}</Text>
      <View style={styles.statValueRow}>
        <MaterialCommunityIcons name={icon} size={26} color={iconColor} />
        <Text style={[styles.statValue, valueStyle]} numberOfLines={2}>
          {value}
        </Text>
      </View>
    </View>
  );
}

export const styles = StyleSheet.create({
  header: {
    backgroundColor: COLORS.black,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerRight: { flexDirection: 'row', alignItems: 'center' },
  menuBtn: { padding: 4, marginLeft: 14 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginHorizontal: 12,
    marginTop: 10,
    backgroundColor: COLORS.card,
  },
  bannerText: { color: COLORS.textMuted, fontSize: 13, marginLeft: 8, flex: 1 },
  footer: { color: COLORS.textMuted, textAlign: 'center', marginTop: 24, marginBottom: 8, fontSize: 15 },
  menuBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'flex-end' },
  menuSheet: {
    marginRight: 12,
    width: 260,
    backgroundColor: COLORS.card,
    borderRadius: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  menuTitle: { color: COLORS.text, fontSize: 16, fontWeight: '600', paddingHorizontal: 16, paddingTop: 6 },
  menuSubtitle: { color: COLORS.textMuted, fontSize: 13, paddingHorizontal: 16, paddingBottom: 8 },
  menuItem: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 13 },
  menuItemText: { color: COLORS.text, fontSize: 16, marginLeft: 12 },
  yellowBar: {
    backgroundColor: COLORS.yellow,
    borderRadius: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 8,
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 2 },
  },
  yellowText: { color: COLORS.yellowText, fontSize: 16 },
  greenBtn: {
    flex: 1,
    minHeight: 54,
    borderRadius: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 2 },
  },
  greenBtnText: { color: COLORS.text, fontSize: 16, fontWeight: '700' },
  checkboxRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  checkboxLabel: { color: COLORS.text, fontSize: 15, marginLeft: 10, flex: 1 },
  fieldLabel: { color: COLORS.textMuted, fontSize: 14, marginBottom: 6 },
  input: {
    backgroundColor: COLORS.inputBg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 6,
    color: COLORS.text,
    fontSize: 16,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  statItem: { flex: 1, paddingRight: 6 },
  statLabel: { color: COLORS.textMuted, fontSize: 15, marginBottom: 6 },
  statValueRow: { flexDirection: 'row', alignItems: 'center' },
  statValue: { color: COLORS.text, fontSize: 22, marginLeft: 6, flexShrink: 1 },
});
