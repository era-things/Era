import type { CalendarScope, CalendarSnapshot, CalendarView, EraSummary } from '../calendar-view';
import { eraNumberRange, eraStats, type Era, type EraDay, type EraDays } from '../eras';
import type { DateKey } from '../calendar';
import type { openCalendar } from './database';

type Store = ReturnType<typeof openCalendar>;

function summarizeEras(eras: Era[], eraDays: EraDays) {
	const byId = new Map<string, { latest: DateKey; entries: EraDay[] }>();
	for (const [date, entries] of Object.entries(eraDays)) {
		for (const [id, entry] of Object.entries(entries)) {
			let group = byId.get(id);
			if (!group) byId.set(id, (group = { latest: date, entries: [] }));
			if (date > group.latest) group.latest = date;
			group.entries.push(entry);
		}
	}
	const summaries: Record<string, EraSummary> = {};
	for (const { id, linkedValue } of eras) {
		const group = byId.get(id);
		if (!group) continue;
		const { latest, entries } = group;
		summaries[id] = {
			count: entries.length,
			latest,
			stats: eraStats(linkedValue, entries),
			numberRange: linkedValue === 'number' ? eraNumberRange(entries) : undefined
		};
	}
	return summaries;
}

const summaries = new WeakMap<Store, { revision: string; value: Record<string, EraSummary> }>();

export function readEraSummaries(store: Store, eras: Era[]) {
	const revision = store.eraRevision();
	const cached = summaries.get(store);
	if (cached?.revision === revision) return cached.value;
	const value = eras.length ? summarizeEras(eras, store.readEraDays()) : {};
	summaries.set(store, { revision, value });
	return value;
}

export function readCalendarBase(store: Store, timeline: CalendarScope['timeline']): CalendarView {
	const data = store.readCalendarBase(timeline);
	return { data, eraSummaries: timeline ? readEraSummaries(store, data.eras) : {} };
}

export function readCalendarSnapshot(store: Store, scope: CalendarScope): CalendarSnapshot {
	return store.db.transaction(() => ({
		base: readCalendarBase(store, scope.timeline),
		days: store.readCalendarDays(scope.days),
		scope,
		revision: store.revision(),
		baseRevision: store.baseRevision(scope.timeline)
	}))();
}
