import type {
	CalendarScope,
	CalendarSnapshot,
	CalendarView,
	EraSummary,
	LocationSummary
} from '../calendar-view';
import { eraStats, type Era, type EraDay, type EraDays } from '../eras';
import type { Location, LocationDays } from '../locations';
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

function summarizeLocations(locations: Location[], locationDays: LocationDays) {
	const byId = new Map<string, LocationSummary>();
	for (const [date, id] of Object.entries(locationDays)) {
		const summary = byId.get(id);
		if (!summary) {
			byId.set(id, { count: 1, earliest: date, latest: date });
		} else {
			summary.count++;
			if (date < summary.earliest) summary.earliest = date;
			if (date > summary.latest) summary.latest = date;
		}
	}
	const result: Record<string, LocationSummary> = {};
	for (const { id } of locations) {
		const summary = byId.get(id);
		if (summary) result[id] = summary;
	}
	return result;
}

const summaries = new WeakMap<Store, { revision: string; value: Record<string, EraSummary> }>();
const locSummaries = new WeakMap<Store, { revision: string; value: Record<string, LocationSummary> }>();

export function readEraSummaries(store: Store, eras: Era[]) {
	const revision = store.eraRevision();
	const cached = summaries.get(store);
	if (cached?.revision === revision) return cached.value;
	const value = eras.length ? summarizeEras(eras, store.readEraDays()) : {};
	summaries.set(store, { revision, value });
	return value;
}

export function readLocationSummaries(store: Store, locations: Location[]) {
	const revision = store.locationRevision();
	const cached = locSummaries.get(store);
	if (cached?.revision === revision) return cached.value;
	const value = locations.length ? summarizeLocations(locations, store.readLocationDays()) : {};
	locSummaries.set(store, { revision, value });
	return value;
}

export function readCalendarBase(store: Store, timeline: CalendarScope['timeline']): CalendarView {
	const data = store.readCalendarBase(timeline);
	return {
		data,
		eraSummaries: timeline ? readEraSummaries(store, data.eras) : {},
		locationSummaries: timeline ? readLocationSummaries(store, data.locations) : {}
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
