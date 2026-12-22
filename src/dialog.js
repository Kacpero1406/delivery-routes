import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, modalAnimation } from './theme';

let pushDialog = null;
const pending = [];

export function appAlert(title, message, buttons) {
  const item = {
    id: `${Date.now()}_${Math.random()}`,
    title,
    message,
    buttons: Array.isArray(buttons) && buttons.length ? buttons : [{ text: 'OK' }],
  };
  if (pushDialog) pushDialog(item);
  else pending.push(item);
}

export function DialogHost() {
  const [items, setItems] = useState([]);

  useEffect(() => {
    pushDialog = (item) => setItems((list) => [...list, item]);
    if (pending.length) setItems((list) => [...list, ...pending.splice(0)]);
    return () => {
      pushDialog = null;
    };
  }, []);

  const current = items[0];

  const press = (button) => {
    setItems((list) => list.slice(1));
    if (button?.onPress) setTimeout(button.onPress, 0);
  };

  const cancelButton = current?.buttons.find((b) => b.style === 'cancel');
  const vertical = current && current.buttons.length > 2;

  return (
    <Modal
      visible={!!current}
      transparent
      animationType={modalAnimation('fade')}
      statusBarTranslucent
      onRequestClose={() => press(cancelButton || null)}
    >
      <View style={styles.backdrop}>
        {!!current && (
          <View style={styles.box}>
            {!!current.title && <Text style={styles.title}>{current.title}</Text>}
            {!!current.message && <Text style={styles.message}>{current.message}</Text>}
            <View style={[styles.buttons, vertical && styles.buttonsVertical]}>
              {current.buttons.map((b) => {
                const color =
                  b.style === 'cancel' ? COLORS.cardAlt : b.style === 'destructive' ? COLORS.red : COLORS.green;
                return (
                  <Pressable
                    key={b.text}
                    onPress={() => press(b)}
                    style={({ pressed }) => [
                      styles.button,
                      { backgroundColor: color },
                      vertical ? styles.buttonVertical : styles.buttonHorizontal,
                      pressed && { opacity: 0.85 },
                    ]}
                  >
                    <Text style={styles.buttonText}>{b.text}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', padding: 20 },
  box: { backgroundColor: COLORS.card, borderRadius: 12, padding: 18, borderWidth: 1, borderColor: COLORS.border },
  title: { color: COLORS.text, fontSize: 19, fontWeight: '700', marginBottom: 8 },
  message: { color: COLORS.textMuted, fontSize: 15, lineHeight: 21 },
  buttons: { flexDirection: 'row', marginTop: 18 },
  buttonsVertical: { flexDirection: 'column' },
  button: { minHeight: 46, borderRadius: 6, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  buttonHorizontal: { flex: 1, marginHorizontal: 4 },
  buttonVertical: { marginVertical: 4 },
  buttonText: { color: COLORS.text, fontSize: 15, fontWeight: '700', textAlign: 'center' },
});
