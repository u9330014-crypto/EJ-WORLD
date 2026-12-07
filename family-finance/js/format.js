import { daysBetween, weekdayUTC } from './calc.js';

const WEEK = '日一二三四五六';

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

export function num(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const n = parseFloat(String(value ?? '').replace(/,/g, '').replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

export function todayISO() {
  const date = new Date();
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function monthLabel(ym) {
  const [y, m] = ym.split('-');
  return `${y}年${Number(m)}月`;
}

export function dateLabel(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return `${y}年${m}月${d}日週${WEEK[weekdayUTC(iso)]}`;
}

export function heroDate(iso) {
  if (!iso) return '';
  const [, m, d] = iso.split('-').map(Number);
  return `${m}月${d}日星期${WEEK[weekdayUTC(iso)]}`;
}

export function shortDate(iso) {
  if (!iso) return '未訂';
  const [, m, d] = iso.split('-').map(Number);
  return `${m}月${d}日（${WEEK[weekdayUTC(iso)]}）`;
}

export function countdown(iso, today) {
  const n = daysBetween(today, iso);
  if (n === 0) return '今天';
  if (n > 0) return `${n} 天後`;
  return `${-n} 天前`;
}

export function money(n, ccy = 'TWD', hide = false) {
  const sym = ccy === 'USD' ? 'US$' : ccy === 'CNY' ? 'CN¥' : 'NT$';
  if (hide) return `${sym} ****`;
  const value = Number(n) || 0;
  const digits = ccy === 'TWD' ? 0 : 2;
  const body = Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  });
  return `${value < 0 ? '-' : ''}${sym}${body}`;
}

export function signedMoney(n, ccy = 'TWD', hide = false) {
  if (hide) return money(n, ccy, true);
  const value = Number(n) || 0;
  const text = money(Math.abs(value), ccy, false);
  if (value > 0) return `+${text}`;
  if (value < 0) return `-${text}`;
  return text;
}

export function wan(n, hide = false) {
  if (hide) return '****';
  const value = Number(n) || 0;
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  if (abs >= 10000) return `${sign}${(abs / 10000).toFixed(1)}萬`;
  return `${sign}${Math.round(abs).toLocaleString('en-US')}`;
}

export function rateText(n, digits = 2) {
  return `${(Number(n) || 0).toFixed(digits)}%`;
}

export function shareText(part, whole) {
  if (!whole || part <= 0) return '0%';
  const pct = (part / whole) * 100;
  if (pct < 10) return `${pct.toFixed(1)}%`;
  return `${Math.round(pct)}%`;
}

export function fieldAmount(n, ccy) {
  const digits = ccy === 'TWD' ? 0 : 2;
  return (Number(n) || 0).toFixed(digits);
}
