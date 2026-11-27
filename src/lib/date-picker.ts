import { addDays, asDate, isDateKey, weekdayOffset, type DateKey } from './calendar';

/** Build the padded 7-column calendar cells for the month starting at `first` (YYYY-MM-01). */
export function monthCells(first: DateKey): (DateKey | null)[] {
	const end = asDate(first);
	end.setUTCMonth(end.getUTCMonth() + 1, 0);
	const offset = weekdayOffset(first);
	return Array.from({ length: Math.ceil((offset + end.getUTCDate()) / 7) * 7 }, (_, i) => {
		const date = addDays(first, i - offset);
		return isDateKey(date) ? date : null;
	});
}

/** Shift `first` by `amount` months and clamp `focused` day into the resulting month. */
export function shiftCalendarMonth(
	first: DateKey,
	amount: number,
	focused: string
): { month: string; focused: string } | null {
	const date = asDate(first);
	date.setUTCMonth(date.getUTCMonth() + amount);
	if (date.getUTCFullYear() < 1 || date.getUTCFullYear() > 9999) return null;
	const month = date.toISOString().slice(0, 7);
	const last = new Date(date);
	last.setUTCMonth(last.getUTCMonth() + 1, 0);
	const day = String(Math.min(Number(focused.slice(8)) || 1, last.getUTCDate())).padStart(2, '0');
	return { month, focused: `${month}-${day}` };
}

/** Return the day offset for grid arrow/Home/End navigation, if applicable. */
export function calendarGridOffset(key: string, date: DateKey): number | undefined {
	switch (key) {
		case 'ArrowLeft':
			return -1;
		case 'ArrowRight':
			return 1;
		case 'ArrowUp':
			return -7;
		case 'ArrowDown':
			return 7;
		case 'Home':
			return -weekdayOffset(date);
		case 'End':
			return 6 - weekdayOffset(date);
		default:
			return undefined;
	}
}
