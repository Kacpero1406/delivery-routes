import { Platform } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { appAlert } from './dialog';
import {
  cashSettlement,
  durationHHMM,
  formatAddress,
  formatClock,
  formatDateDots,
  formatPLN,
  formatQty,
  formatWorkTime,
  isCompleted,
  minutesToHHMM,
  routeSummary,
  routeView,
} from './utils';

const A4 = { width: 595, height: 842 };

const esc = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const pad = (n) => String(n).padStart(2, '0');

function formatDateTime(ts) {
  const d = new Date(ts);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const STATUS_TEXT = { planned: 'Zaplanowana', active: 'W trasie', completed: 'Zakończona' };

const LOGO_SVG = `<svg width="32" height="32" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
  <path d="M22 82 C 22 58, 58 70, 58 48" stroke="#8C9096" stroke-width="8" stroke-linecap="round" stroke-dasharray="1 15" fill="none"/>
  <circle cx="22" cy="84" r="9" fill="#8C9096"/>
  <path d="M62 8 C 45 8, 34 20, 34 34 C 34 52, 62 74, 62 74 C 62 74, 90 52, 90 34 C 90 20, 79 8, 62 8 Z" fill="#00B843"/>
  <circle cx="62" cy="34" r="11" fill="#fff"/>
</svg>`;

function pointStatusHtml(p) {
  if (isCompleted(p)) return `<span class="ok">Zrealizowano ${esc(formatClock(p.doneAt))}</span>`;
  if (p.status === 'skipped') {
    return `<span class="bad">Pominięto ${esc(formatClock(p.skippedAt))}</span><div class="reason">Powód: ${esc(p.skipReason || '—')}</div>`;
  }
  return '<span class="muted">Niezrealizowany</span>';
}

export function buildReportHtml(driver, generatedAt = Date.now()) {
  const route = routeView(driver);
  const summary = routeSummary(route);
  const { totals, completed, declared, required, diff, mismatch } = cashSettlement(route);
  const workMs = route.loginAt ? (route.finishedAt || generatedAt) - route.loginAt : 0;

  let balance;
  if (!completed || declared == null) {
    balance = '<td class="muted">Trasa nie została jeszcze rozliczona</td>';
  } else if (!mismatch) {
    balance = `<td class="ok big">ZGODNE: ${esc(formatPLN(0))}</td>`;
  } else {
    balance = `<td class="bad big">${diff < 0 ? 'NIEDOBÓR' : 'NADWYŻKA'}: ${esc(formatPLN(Math.abs(diff)))}</td>`;
  }

  const rows = route.points
    .map(
      (p, i) => `<tr>
        <td class="c">${i + 1}</td>
        <td><b>${esc(p.name)}</b><div class="addr">${esc(formatAddress(p))}</div>${p.phone ? `<div class="addr">tel. ${esc(p.phone)}</div>` : ''}</td>
        <td>${esc(p.orderNumber || '—')}</td>
        <td class="r">${esc(formatQty(p.weightKg))}</td>
        <td class="r">${esc(formatPLN(p.cash))}</td>
        <td>${pointStatusHtml(p)}</td>
        <td>${esc(p.note || '—')}</td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="pl">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Raport trasy – ${esc(route.vehicle)} – ${esc(formatDateDots(route.date))}</title>
<style>
  @page { size: A4; margin: 14mm 12mm; }
  * { box-sizing: border-box; }
  body { font-family: Roboto, Arial, "Helvetica Neue", sans-serif; color: #18191A; font-size: 10.5pt; margin: 0; }
  .head { background: #000; color: #fff; padding: 12px 16px; border-radius: 6px; display: flex; align-items: center; justify-content: space-between; }
  .brand { display: flex; align-items: center; gap: 10px; }
  .brand b { font-size: 20pt; letter-spacing: 5px; color: #C9CCD1; }
  .head .meta { text-align: right; font-size: 9pt; color: #C9CCD1; }
  h1 { font-size: 14pt; margin: 14px 0 8px; }
  h2 { font-size: 11.5pt; margin: 16px 0 6px; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  td, th { border: 1px solid #C9CCD1; padding: 5px 6px; vertical-align: top; word-wrap: break-word; overflow-wrap: anywhere; }
  th { background: #242526; color: #fff; text-align: left; font-size: 9pt; }
  .info td:first-child, .cash td:first-child { width: 42%; background: #F2F3F5; font-weight: bold; }
  .points { font-size: 9pt; }
  .points tr { page-break-inside: avoid; }
  .c { text-align: center; } .r { text-align: right; white-space: nowrap; }
  .addr { color: #555; font-size: 8.5pt; margin-top: 2px; }
  .reason { color: #B3261E; font-size: 8.5pt; margin-top: 2px; }
  .ok { color: #00873A; font-weight: bold; } .bad { color: #C62828; font-weight: bold; } .muted { color: #777; }
  .big { font-size: 12pt; }
  .alarm td { background: #FDECEC; }
  .sign { display: flex; gap: 30px; margin-top: 40px; page-break-inside: avoid; }
  .sign div { flex: 1; border-top: 1px solid #18191A; padding-top: 6px; text-align: center; font-size: 9pt; }
  .foot { margin-top: 18px; font-size: 8pt; color: #777; text-align: center; }
</style>
</head>
<body>
  <div class="head">
    <div class="brand">${LOGO_SVG}<b>TRASY</b></div>
    <div class="meta">Raport rozliczenia trasy<br/>Wygenerowano: ${esc(formatDateTime(generatedAt))}</div>
  </div>

  <h1>Trasa ${esc(formatDateDots(route.date))} – ${esc(route.driverName)}</h1>
  <table class="info">
    <tr><td>Data trasy</td><td>${esc(formatDateDots(route.date))}</td></tr>
    <tr><td>Kierowca</td><td>${esc(route.driverName)}</td></tr>
    <tr><td>Numer rejestracyjny pojazdu</td><td>${esc(route.vehicle)}</td></tr>
    ${(route.handovers || []).length ? `<tr><td>Zmiana kierowcy</td><td>${route.handovers
      .map((h) => `${esc(formatDateTime(h.at))}: ${esc(h.fromName)} (${esc(h.fromPlate)}) → ${esc(h.toName)} (${esc(h.toPlate)})`)
      .join('<br/>')}</td></tr>` : ''}
    <tr><td>Status trasy</td><td>${esc(STATUS_TEXT[route.status] || route.status)}</td></tr>
    <tr><td>Rozpoczęcie pracy</td><td>${route.loginAt ? esc(formatDateTime(route.loginAt)) : '—'}</td></tr>
    <tr><td>Zakończenie trasy</td><td>${route.finishedAt ? esc(formatDateTime(route.finishedAt)) : '— (trasa w toku)'}</td></tr>
    <tr><td>Łączny czas pracy</td><td>${route.loginAt ? esc(formatWorkTime(workMs, false)) : '—'}</td></tr>
    <tr><td>Plan trasy</td><td>${esc(minutesToHHMM(summary.start))}–${esc(minutesToHHMM(summary.end))} (${esc(durationHHMM(summary.duration))})</td></tr>
    <tr><td>Kilometry</td><td>${esc(formatQty(summary.distanceKm))} km</td></tr>
    <tr><td>Łączny tonaż</td><td>${esc(formatQty(summary.weightKg))} kg</td></tr>
    <tr><td>Punkty</td><td>${totals.stops} (zrealizowane: ${totals.doneCount}, pominięte: ${totals.skippedCount}, pozostałe: ${totals.stops - totals.handledCount})</td></tr>
  </table>

  <h2>Rozliczenie finansowe</h2>
  <table class="cash${mismatch ? ' alarm' : ''}">
    <tr><td>Gotówka wymagana z punktów</td><td class="big">${esc(formatPLN(required))}</td></tr>
    <tr><td>Gotówka zadeklarowana przez kierowcę</td><td class="big">${completed && declared != null ? esc(formatPLN(declared)) : '—'}</td></tr>
    <tr><td>Bilans</td>${balance}</tr>
  </table>
  ${totals.cashSkipped > 0 ? `<div class="addr">Kwota wymagana nie obejmuje punktów pominiętych za zgodą biura (${esc(formatPLN(totals.cashSkipped))}).</div>` : ''}

  <h2>Punkty na trasie</h2>
  <table class="points">
    <colgroup><col style="width:5%"/><col style="width:27%"/><col style="width:13%"/><col style="width:8%"/><col style="width:12%"/><col style="width:17%"/><col style="width:18%"/></colgroup>
    <tr><th>Lp.</th><th>Klient i adres</th><th>Nr zamówienia</th><th>Waga (kg)</th><th>Do pobrania</th><th>Status</th><th>Notatka Admina</th></tr>
    ${rows || '<tr><td colspan="7" class="muted c">Brak punktów na trasie</td></tr>'}
  </table>

  <div class="sign">
    <div>Podpis kierowcy</div>
    <div>Podpis biura / dyspozytorni</div>
  </div>
  <div class="foot">Trasy</div>
</body>
</html>`;
}

export async function exportRoutePdf(driver) {
  const html = buildReportHtml(driver);
  try {
    if (Platform.OS === 'web') {
      const win = window.open('', '_blank');
      if (!win) {
        appAlert('Raport PDF', 'Przeglądarka zablokowała nowe okno. Zezwól na wyskakujące okna dla tej strony.');
        return;
      }
      win.document.open();
      win.document.write(html);
      win.document.close();
      win.focus();
      setTimeout(() => win.print(), 300);
      return;
    }
    const route = routeView(driver);
    const { base64 } = await Print.printToFileAsync({ html, width: A4.width, height: A4.height, base64: true });
    const safe = (s) => String(s || '').replace(/[^A-Za-z0-9-]+/g, '');
    const file = new File(Paths.cache, `raport_${safe(route.vehicle)}_${safe(route.date)}.pdf`);
    if (file.exists) file.delete();
    file.create();
    await file.write(base64, { encoding: 'base64' });
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(file.uri, {
        mimeType: 'application/pdf',
        UTI: 'com.adobe.pdf',
        dialogTitle: `Raport trasy ${route.vehicle} ${formatDateDots(route.date)}`,
      });
    } else {
      appAlert('Raport PDF', 'Raport PDF został zapisany na tym telefonie.');
    }
  } catch (e) {
    appAlert('Raport PDF', 'Nie udało się utworzyć raportu PDF. Spróbuj ponownie.');
  }
}

