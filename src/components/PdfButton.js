import React, { useRef, useState } from 'react';
import { COLORS } from '../theme';
import { exportRoutePdf } from '../report';
import { GreenButton } from './common';

export default function PdfButton({ driver, style, compact = false }) {
  const [busy, setBusy] = useState(false);
  const running = useRef(false);

  const run = async () => {
    if (running.current || !driver) return;
    running.current = true;
    setBusy(true);
    try {
      await exportRoutePdf(driver);
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  return (
    <GreenButton
      icon="file-pdf-box"
      label={busy ? 'Tworzenie raportu…' : compact ? 'Raport PDF' : 'Pobierz / Udostępnij Raport PDF'}
      color={COLORS.blue}
      onPress={run}
      disabled={busy}
      style={[{ flex: 0 }, style]}
    />
  );
}
