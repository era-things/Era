import type { DateKey } from './calendar';

/** Insert or replace an item matched by `id`, preserving list order. */
export function upsertById<T extends { id: string }>(items: readonly T[], item: T): T[] {
	return items.some((existing) => existing.id === item.id)
		? items.map((existing) => (existing.id === item.id ? item : existing))
		: [...items, item];
}

/** Remove one nested key for a single day, dropping the day entry when empty. */
export function omitDayEntry<T>(
	days: Record<DateKey, Record<string, T>>,
	day: DateKey,
	id: string
): Record<DateKey, Record<string, T>> {
	if (!days[day] || !Object.hasOwn(days[day], id)) return days;
	const next = { ...days };
	const values = { ...next[day] };
	delete values[id];
	if (Object.keys(values).length) next[day] = values;
	else delete next[day];
	return next;
}

/** Remove a nested key across all days, dropping day entries that become empty. */
export function removeNestedEntry<T>(
	days: Record<DateKey, Record<string, T>>,
	id: string
): Record<DateKey, Record<string, T>> {
	const next: Record<DateKey, Record<string, T>> = {};
	for (const [date, entries] of Object.entries(days)) {
		if (!Object.hasOwn(entries, id)) {
			next[date] = entries;
			continue;
		}
		const remaining = { ...entries };
		delete remaining[id];
		if (Object.keys(remaining).length) next[date] = remaining;
	}
	return next;
}
