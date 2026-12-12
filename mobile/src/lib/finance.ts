// Finance helpers — the parts of loadFinance() (app/carrier/app.js :7503) that are not drawing:
// CSV files, the fee-invoice PDF (shared/ui/printDoc.js :85), signed links to stored files, the
// fuel-card CSV reader and the section another screen asked Finance to open on.
// Web → native: Blob + <a download> → a file in the cache handed to the phone's share sheet;
// window.open(html) → the phone's print page (expo-print).
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { toast } from '@/components/toast';
import { supabase } from './supabase';

export type Row = Record<string, any>;
export const errOf = (e: unknown, fb: string) => String((e && (e as Error).message) || fb);
export const soft = <T,>(q: Promise<T>, fb: T): Promise<T> => q.then((v) => (v == null ? fb : v), () => fb);
/** toLocaleDateString() of the web (US) */
export const dstr = (v?: string | null) => (v ? new Date(v).toLocaleDateString('en-US') : '');
export const num = (v: unknown) => (Number(v) || 0).toLocaleString('en-US');

// ---- which section to open on (window.__finSec9 on the web: the dashboard's "owed to you" banner sets 'in') ----
let wanted: string | null = null;
export const openFinanceOn = (sec: string) => {
  wanted = sec;
};
export const takeFinanceSection = () => {
  const s = wanted;
  wanted = null;
  return s;
};

// ---- files ----
/** hand a text file to the phone (share sheet → Files, Drive, email…); in the browser preview it downloads */
export async function saveText(name: string, text: string, mime = 'text/csv') {
  if (Platform.OS === 'web') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: mime }));
    a.download = name;
    a.click();
    return;
  }
  const f = new File(Paths.cache, name);
  f.create({ overwrite: true });
  await f.write(text);
  await Sharing.shareAsync(f.uri, { mimeType: mime, dialogTitle: name });
}

/** the accounting export's dl9(): header names → row keys (lower case, spaces → _) */
export const toCsv = (header: string[], rows: Row[]) =>
  [header.join(',')].concat(rows.map((r) => header.map((h) => '"' + String(r[h.toLowerCase().replace(/ /g, '_')] ?? '').replace(/"/g, '""') + '"').join(','))).join('\n');

/** signedDocumentUrl (shared/storage.js) — a 5-minute link to a stored file */
export async function signedUrl(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from('documents').createSignedUrl(path, 300);
  if (error || !data?.signedUrl) throw new Error(error?.message || 'Could not open the file.');
  return data.signedUrl;
}

export type CsvPick = { name: string; text: string };
/** <input type=file accept=".csv"> */
export async function pickCsv(): Promise<CsvPick | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/comma-separated-values', 'text/plain', 'application/vnd.ms-excel', '*/*'], copyToCacheDirectory: true, multiple: false });
  if (r.canceled || !r.assets || !r.assets[0]) return null;
  const a = r.assets[0];
  const text = Platform.OS === 'web' && (a as any).file ? await (a as any).file.text() : await new File(a.uri).text();
  return { name: a.name, text };
}

/** the fuel-card statement reader (app.js :7971): finds the date / amount / location columns by their heading */
export function fuelRows(txt: string) {
  const lines = txt.split(/\r?\n/).filter((l) => l.trim());
  const head = (lines[0] || '').toLowerCase().split(',').map((x) => x.replace(/"/g, '').trim());
  const di = head.findIndex((h) => /date/.test(h));
  const ai = head.findIndex((h) => /amount|total|cost/.test(h));
  const li = head.findIndex((h) => /location|merchant|site|city|stop/.test(h));
  if (di < 0 || ai < 0) throw new Error('Could not find date/amount columns — export the standard transactions CSV from your fuel-card portal.');
  const rows = lines
    .slice(1)
    .map((l) => {
      const c = l.split(',');
      const d = new Date((c[di] || '').replace(/"/g, ''));
      return { date: isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10), amount: parseFloat(String(c[ai] || '').replace(/[^0-9.\-]/g, '')) || null, location: li >= 0 ? String(c[li] || '').replace(/"/g, '').trim() : null };
    })
    .filter((r) => r.date && r.amount);
  if (!rows.length) throw new Error('No usable rows found in that CSV.');
  return rows;
}

async function printHtml(html: string) {
  try {
    await Print.printAsync({ html });
  } catch (e) {
    // closing the phone's print page is not an error worth a message
    if (!/cancel|dismiss|did not complete/i.test(errOf(e, ''))) toast(errOf(e, 'Could not open the PDF.'), 'urgent');
  }
}

/** openInvoicePdf (shared/ui/printDoc.js :85) — the same page, without the on-screen "Print" button */
export function openInvoicePdf(i: Row) {
  const esc = (v: unknown) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const m = (v: unknown) => '$' + Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const d = (v?: string | null) => (v ? new Date(v).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—');
  const paid = String(i.status || '') === 'paid';
  const due = String(i.status || '') === 'sent';
  const html =
    '<!doctype html><html><head><meta charset="utf-8"><title>Invoice ' + esc(i.invoice_no || '') + '</title><style>' +
    '@page{size:letter;margin:0}*{box-sizing:border-box;margin:0;padding:0}' +
    'body{font-family:Inter,Segoe UI,Arial,sans-serif;color:#10223B;-webkit-print-color-adjust:exact;print-color-adjust:exact;position:relative}' +
    '.page{max-width:820px;margin:0 auto;padding:0 0 40px}' +
    '.hd{background:linear-gradient(120deg,#10223B,#0d2f56);color:#fff;padding:34px 44px;display:flex;justify-content:space-between;align-items:flex-start}' +
    '.logo{font-size:26px;font-weight:900;letter-spacing:-.5px}.logo b{color:#FC5305}.tag{font-size:11px;color:#9fb0cc;margin-top:4px;letter-spacing:.06em}' +
    '.inv-t{text-align:right}.inv-t .t{font-size:30px;font-weight:900;letter-spacing:.14em}.inv-t .no{font-size:13px;color:#9fb0cc;margin-top:3px}' +
    '.ribbon{display:inline-block;margin-top:10px;padding:6px 16px;border-radius:999px;font-size:12px;font-weight:800;letter-spacing:.08em;background:' + (paid ? '#16a34a' : due ? '#f59e0b' : '#64748b') + ';color:#fff}' +
    '.meta{display:flex;gap:0;border-bottom:2px solid #eef2f7}.meta div{flex:1;padding:16px 24px;border-right:1px solid #eef2f7}.meta div:last-child{border-right:0}' +
    '.meta .k{font-size:10px;letter-spacing:.1em;color:#64748b;font-weight:800;text-transform:uppercase}.meta .v{font-size:14px;font-weight:800;margin-top:3px}' +
    '.cols{display:flex;gap:24px;padding:22px 44px 6px}.col{flex:1}.col .k{font-size:10px;letter-spacing:.1em;color:#64748b;font-weight:800;text-transform:uppercase;margin-bottom:6px}' +
    '.col .n{font-weight:900;font-size:15px}.col .s{font-size:12px;color:#475569;line-height:1.7}' +
    'table.items{width:calc(100% - 88px);margin:18px 44px;border-collapse:collapse}.items th{background:#10223B;color:#fff;font-size:11px;letter-spacing:.08em;text-transform:uppercase;padding:10px 14px;text-align:left}' +
    '.items th:last-child,.items td:last-child{text-align:right}.items td{padding:12px 14px;border-bottom:1px solid #eef2f7;font-size:13.5px}.items .sub td{color:#64748b;font-size:12px}' +
    '.totals{display:flex;justify-content:flex-end;padding:0 44px}.tot{min-width:300px;background:linear-gradient(120deg,#10223B,#0d2f56);color:#fff;border-radius:14px;padding:16px 22px}' +
    '.tot .k{font-size:10px;letter-spacing:.12em;color:#9fb0cc;font-weight:800}.tot .v{font-size:28px;font-weight:900;margin-top:2px}.tot .s{font-size:11px;color:#9fb0cc;margin-top:4px}' +
    '.pay{margin:22px 44px;background:#f8fafc;border:1.5px solid #e6ebf3;border-radius:14px;padding:16px 20px}.pay .h{font-weight:900;font-size:13px;letter-spacing:.04em;margin-bottom:8px}' +
    '.pay .row{display:flex;gap:10px;font-size:12.5px;line-height:1.9}.pay .row .k{width:150px;color:#64748b;font-weight:700;flex:none}' +
    '.memo{display:inline-block;background:#FC5305;color:#fff;font-weight:900;border-radius:8px;padding:4px 14px;letter-spacing:.05em}' +
    '.steps{display:flex;gap:10px;margin-top:12px}.step{flex:1;background:#fff;border:1px solid #e6ebf3;border-radius:10px;padding:10px 12px;font-size:11px;line-height:1.6}.step b{display:block;font-size:12px;color:#0883F7}' +
    '.ft{margin:26px 44px 0;padding-top:14px;border-top:2px solid #eef2f7;font-size:10.5px;color:#64748b;line-height:1.8}' +
    '.wm{position:fixed;top:40%;left:50%;transform:translate(-50%,-50%) rotate(-24deg);font-size:120px;font-weight:900;color:rgba(22,163,74,.13);letter-spacing:.1em;pointer-events:none}' +
    '</style></head><body>' +
    (paid ? '<div class="wm">PAID ✓</div>' : '') +
    '<div class="page">' +
    '<div class="hd"><div><div class="logo">Load<b>Boot</b></div><div class="tag">THE OPERATING SYSTEM FOR TRUCKING · loadboot.com</div></div>' +
    '<div class="inv-t"><div class="t">INVOICE</div><div class="no">' + esc(i.invoice_no || '') + '</div>' +
    '<span class="ribbon">' + (paid ? 'PAID ✓' : due ? 'DUE — NET 15' : esc(String(i.status || '').toUpperCase())) + '</span></div></div>' +
    '<div class="meta">' +
    '<div><div class="k">Issued</div><div class="v">' + d(i.issued_at || i.created_at) + '</div></div>' +
    '<div><div class="k">Due</div><div class="v">' + d(i.due_at) + '</div></div>' +
    '<div><div class="k">Load</div><div class="v">' + esc(i.load_ref || (i.load_id ? String(i.load_id).slice(0, 8) : '—')) + '</div></div>' +
    '<div><div class="k">Amount due</div><div class="v" style="color:' + (paid ? '#16a34a' : '#FC5305') + '">' + (paid ? 'PAID' : m(i.fee)) + '</div></div>' +
    '</div>' +
    '<div class="cols">' +
    '<div class="col"><div class="k">From</div><div class="n">LoadBoot LLC</div><div class="s">The Operating System for Trucking<br>billing@loadboot.com · loadboot.com</div></div>' +
    '<div class="col"><div class="k">Bill to</div><div class="n">' + esc(i.__carrier || 'Carrier') + '</div><div class="s">' + esc(i.__email || '') + '</div></div>' +
    '</div>' +
    '<table class="items"><tr><th>Description</th><th>Amount</th></tr>' +
    '<tr class="sub"><td>Load gross — what the broker pays you' + (i.lane ? ' · ' + esc(i.lane) : '') + '</td><td>' + m(i.gross) + '</td></tr>' +
    '<tr><td><b>Dispatch service — flat 5% of gross</b><br><span style="font-size:11px;color:#64748b">Load sourcing · GPS trip verification · rate confirmation &amp; paperwork · payment protection</span></td><td><b>' + m(i.fee) + '</b></td></tr>' +
    '<tr class="sub"><td>Your net after fee</td><td>' + m(Number(i.gross || 0) - Number(i.fee || 0)) + '</td></tr>' +
    '</table>' +
    '<div class="totals"><div class="tot"><div class="k">TOTAL DUE TO LOADBOOT</div><div class="v">' + m(i.fee) + '</div><div class="s">' + (paid ? 'Settled ' + d(i.paid_at) + ' — thank you' : 'Net 15 · due ' + d(i.due_at)) + '</div></div></div>' +
    '<div class="pay"><div class="h">💳 HOW TO PAY</div>' +
    '<div class="row"><span class="k">Online (card or bank account)</span><span>Finance → Pay now opens the secure Stripe page — it marks PAID automatically</span></div>' +
    '<div class="row"><span class="k">Bank transfer / Payoneer</span><span>Request details from billing@loadboot.com</span></div>' +
    '<div class="row"><span class="k">Transfer memo</span><span class="memo">' + esc(i.invoice_no || '') + '</span></div>' +
    '<div class="steps"><div class="step"><b>1 · Pay now</b>Card or bank account on the secure Stripe page</div>' +
    '<div class="step"><b>2 · Paid by transfer?</b>Upload the receipt in Finance → 💳 Pay now</div>' +
    '<div class="step"><b>3 · PAID</b>Stripe marks it at once; transfers are verified the same business day</div></div></div>' +
    '<div class="ft">LoadBoot’s flat 5% dispatch fee is the only thing you ever pay — no contracts, no monthly charges. Factored carriers: this fee is payable from your own account; your factor only handles broker freight. Questions: billing@loadboot.com</div>' +
    '</div></body></html>';
  return printHtml(html);
}
