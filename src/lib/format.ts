/** Display helpers shared by pages and components. */
import { diffDays, type IsoDay } from '#lib/domain/dates.ts';

export const fmtGravity = (sg: number | null | undefined) => (sg == null ? '–' : sg.toFixed(3));
export const fmtPh = (ph: number | null | undefined) => (ph == null ? '–' : ph.toFixed(2));
export const fmtTemp = (c: number | null | undefined) =>
	c == null ? '–' : `${Number.isInteger(c) ? c : c.toFixed(1)} °C`;
export const fmtLiters = (l: number | null | undefined) =>
	l == null ? '–' : `${Number.isInteger(l) ? l : l.toFixed(1)} L`;
export const fmtAbv = (abv: number | null | undefined) => (abv == null ? '–' : `${abv.toFixed(1)}%`);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "Fri 25 Dec", or "Fri 25 Dec 2027" when the year differs from `thisYear`. */
export function fmtDay(day: IsoDay | null | undefined, thisYear?: string): string {
	if (!day) return '–';
	const [y, m, d] = day.split('-').map(Number) as [number, number, number];
	const weekday = DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
	const base = `${weekday} ${d} ${MONTHS[m - 1]}`;
	return thisYear && String(y) !== thisYear ? `${base} ${y}` : base;
}

/** "today", "tomorrow", "in 3 days", "yesterday", "4 days ago". */
export function relativeDay(day: IsoDay, today: IsoDay): string {
	const n = diffDays(today, day);
	if (n === 0) return 'today';
	if (n === 1) return 'tomorrow';
	if (n === -1) return 'yesterday';
	return n > 0 ? `in ${n} days` : `${-n} days ago`;
}

/** An instant in the brewer's time zone: "25 Dec, 08:30". */
export function fmtDateTime(iso: string, timeZone: string): string {
	const parts = new Intl.DateTimeFormat('en-GB', {
		timeZone,
		day: 'numeric',
		month: 'short',
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23'
	}).formatToParts(new Date(iso));
	const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
	return `${get('day')} ${get('month')}, ${get('hour')}:${get('minute')}`;
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
