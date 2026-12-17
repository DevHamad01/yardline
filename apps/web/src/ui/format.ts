import { t } from '../lib/i18n';
/** All times are shown in Pakistan time, whatever the viewer's computer is set to. */
export const TIME_ZONE = 'Asia/Karachi';
const dtf = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const tf = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const df = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const clockFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });

export const fmtDate = (iso: string | null | undefined) => (iso ? df.format(new Date(iso)) : '—');
export const fmtClock = (ms: number) => clockFmt.format(new Date(ms));

export const fmtDateTime = (iso: string | null | undefined) => (iso ? dtf.format(new Date(iso)) : '—');
export const fmtTime = (iso: string | null | undefined) => (iso ? tf.format(new Date(iso)) : '—');

export function fmtRelative(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return '—';
  const diff = new Date(iso).getTime() - now;
  const abs = Math.abs(diff);
  const m = Math.round(abs / 60000);
  if (m < 1) return t('just now');
  const unit = m < 60 ? t('{n} min', { n: m }) : m < 60 * 36 ? t('{n} h', { n: Math.round(m / 60) }) : t('{n} d', { n: Math.round(m / 1440) });
  return diff < 0 ? t('{t} ago', { t: unit }) : t('in {t}', { t: unit });
}

export const fmtKg = (kg: number) => (kg >= 1000 ? `${(kg / 1000).toLocaleString(undefined, { maximumFractionDigits: 1 })} t` : `${kg} kg`);

/** "IN_TRANSIT" → "In transit", in the interface language. */
export const humanize = (s: string) => t(s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, ' '));

/** Hour of the day in Pakistan time (UTC+5 all year, no daylight saving). */
export const pktHour = (ms: number) => (new Date(ms).getUTCHours() + 5) % 24;
