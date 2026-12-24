/**
 * Calendar days as ISO strings (YYYY-MM-DD). Batches, vessel bookings and task due dates are whole
 * days in the brewer's time zone, so day arithmetic is done in UTC on the date alone and never on
 * local timestamps (no daylight-saving surprises).
 */
export type IsoDay = string;

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

export function isIsoDay(value: unknown): value is IsoDay {
	if (typeof value !== 'string') return false;
	const m = ISO_DAY.exec(value);
	if (!m) return false;
	const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
	return d.toISOString().slice(0, 10) === value;
}

export function isValidTimeZone(value: unknown): value is string {
	if (typeof value !== 'string' || value.length === 0 || value.length > 64) return false;
	try {
		new Intl.DateTimeFormat('en-US', { timeZone: value });
		return true;
	} catch {
		return false;
	}
}

/** The calendar day it is in `timeZone` at `now`. */
export function todayIn(timeZone: string, now: Date = new Date()): IsoDay {
	const parts = new Intl.DateTimeFormat('en-CA', {
		timeZone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).formatToParts(now);
	const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
	return `${get('year')}-${get('month')}-${get('day')}`;
}

function toUtc(day: IsoDay): number {
	const [y, m, d] = day.split('-').map(Number) as [number, number, number];
	return Date.UTC(y, m - 1, d);
}

export function addDays(day: IsoDay, days: number): IsoDay {
	return new Date(toUtc(day) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` (positive when `to` is later). */
export function diffDays(from: IsoDay, to: IsoDay): number {
	return Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
}

export const minDay = (a: IsoDay, b: IsoDay): IsoDay => (a <= b ? a : b);
export const maxDay = (a: IsoDay, b: IsoDay): IsoDay => (a >= b ? a : b);

/** Day of the week, 0 = Sunday. */
export function weekday(day: IsoDay): number {
	return new Date(toUtc(day)).getUTCDay();
}

/** Hours between two instants, for spacing readings. */
export function hoursBetween(a: Date | string, b: Date | string): number {
	return (new Date(b).getTime() - new Date(a).getTime()) / 3_600_000;
}

/** Offset of `timeZone` from UTC at `instant`, in milliseconds (positive east of Greenwich). */
function zoneOffsetMs(timeZone: string, instant: Date): number {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone,
		hourCycle: 'h23',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit'
	}).formatToParts(instant);
	const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
	const asUtc = Date.UTC(
		get('year'),
		get('month') - 1,
		get('day'),
		get('hour'),
		get('minute'),
		get('second')
	);
	return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

const LOCAL_DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

export const isLocalDateTime = (value: unknown): value is string =>
	typeof value === 'string' && LOCAL_DATE_TIME.test(value) && isIsoDay(value.slice(0, 10));

/**
 * A wall-clock time in `timeZone` ("2026-12-25T07:30", as a datetime-local input sends it) as a
 * UTC instant. A time inside a daylight-saving gap resolves to a real instant next to it.
 */
export function zonedLocalToUtc(local: string, timeZone: string): Date {
	const m = LOCAL_DATE_TIME.exec(local);
	if (!m) throw new Error(`Not a local date-time: ${local}`);
	const guess = Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!, +(m[6] ?? 0));
	const first = zoneOffsetMs(timeZone, new Date(guess));
	const second = zoneOffsetMs(timeZone, new Date(guess - first));
	return new Date(guess - second);
}

/** An instant as wall-clock time in `timeZone`, "YYYY-MM-DDTHH:mm" (for datetime-local inputs). */
export function utcToZonedLocal(instant: Date | string, timeZone: string): string {
	const date = new Date(instant);
	const shifted = new Date(date.getTime() + zoneOffsetMs(timeZone, date));
	return shifted.toISOString().slice(0, 16);
}
