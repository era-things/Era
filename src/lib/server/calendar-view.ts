import type {
	BackdropSummary,
	CalendarScope,
	CalendarSnapshot,
	CalendarView,
	EraSummary
} from '../calendar-view';
import { eraStats, type Era, type EraDay, type EraDays } from '../eras';
import type { Backdrop, BackdropDays } from '../backdrops';
import type { DateKey } from '../calendar';
import type { openCalendar } from './database';

type Store = ReturnType<typeof openCalendar>;

function summarizeEras(eras: Era[], eraDays: EraDays) {
	const byId = new Map<string, { earliest: DateKey; latest: DateKey; entries: EraDay[] }>();
	for (const [date, entries] of Object.entries(eraDays)) {
		for (const [id, entry] of Object.entries(entries)) {
			let group = byId.get(id);
			if (!group) byId.set(id, (group = { earliest: date, latest: date, entries: [] }));
			if (date < group.earliest) group.earliest = date;
			if (date > group.latest) group.latest = date;
			group.entries.push(entry);
		}
	}
	const summaries: Record<string, EraSummary> = {};
	for (const { id, linkedValue } of eras) {
		const group = byId.get(id);
		if (!group) continue;
		const { earliest, latest, entries } = group;
		summaries[id] = {
			count: entries.length,
			earliest,
			latest,
			stats: eraStats(linkedValue, entries)
		};
	}
	return summaries;
}

function summarizeBackdrops(backdrops: Backdrop[], backdropDays: BackdropDays) {
	const byId = new Map<string, BackdropSummary>();
	for (const [date, id] of Object.entries(backdropDays)) {
		const summary = byId.get(id);
		if (!summary) {
			byId.set(id, { count: 1, earliest: date, latest: date });
		} else {
			summary.count++;
			if (date < summary.earliest) summary.earliest = date;
			if (date > summary.latest) summary.latest = date;
		}
	}
	const result: Record<string, BackdropSummary> = {};
	for (const { id } of backdrops) {
		const summary = byId.get(id);
		if (summary) result[id] = summary;
	}
	return result;
}

const summaries = new WeakMap<Store, { revision: string; value: Record<string, EraSummary> }>();
const backdropSummariesCache = new WeakMap<
	Store,
	{ revision: string; value: Record<string, BackdropSummary> }
>();

export function readEraSummaries(store: Store, eras: Era[]) {
	const revision = store.eraRevision();
	const cached = summaries.get(store);
	if (cached?.revision === revision) return cached.value;
	const value = eras.length ? summarizeEras(eras, store.readEraDays()) : {};
	summaries.set(store, { revision, value });
	return value;
}

export function readBackdropSummaries(store: Store, backdrops: Backdrop[]) {
	const revision = store.backdropRevision();
	const cached = backdropSummariesCache.get(store);
	if (cached?.revision === revision) return cached.value;
	const value = backdrops.length ? summarizeBackdrops(backdrops, store.readBackdropDays()) : {};
	backdropSummariesCache.set(store, { revision, value });
	return value;
}

export function readCalendarBase(store: Store, timeline: CalendarScope['timeline']): CalendarView {
	const data = store.readCalendarBase(timeline);
	return {
		data,
		eraSummaries: timeline ? readEraSummaries(store, data.eras) : {},
		backdropSummaries: timeline ? readBackdropSummaries(store, data.backdrops) : {}
	};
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
