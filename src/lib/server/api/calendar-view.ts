import { daysBetween, isDateKey } from '../../calendar';
import { calendarScopeTag, type CalendarUpdate } from '../../calendar-view';
import { notePreview } from '../../note-preview';
import { previousNutritionItems } from '../../nutrition';
import { readCalendarBase } from '../calendar-view';
import {
	dayKey,
	findOr404,
	invalid,
	reply,
	resourceId,
	type ApiContext,
	type ApiRoute
} from './shared';

function calendarView({ store, headers, url }: ApiContext) {
	const dates = url.searchParams.get('days');
	const days = dates ? [...new Set(dates.split(','))].sort() : [];
	if (days.length > 5 || !days.every(isDateKey)) invalid('Choose up to five calendar days.', 'days');
	const range = url.searchParams.get('timeline');
	let timeline: [string, string] | undefined;
	if (range !== null) {
		const dates = range.split(',');
		const [first, last] = dates;
		if (dates.length !== 2 || !isDateKey(first) || !isDateKey(last) || last < first || daysBetween(first, last) >= 3660)
			invalid('Choose a timeline range of up to ten years.', 'timeline');
		timeline = [first, last];
	}
	return store.db.transaction(() => {
		const revision = store.revision();
		const baseRevision = store.baseRevision(timeline);
		const etag = calendarScopeTag(revision, { days, timeline });
		const responseHeaders = {
			etag,
			'x-era-revision': revision,
			'x-era-calendar-base': baseRevision,
			'cache-control': 'no-store'
		};
		if (headers.get('if-none-match') === etag)
			return new Response(null, { status: 304, headers: responseHeaders });
		const update: CalendarUpdate = { days: store.readCalendarDays(days) };
		if (headers.get('x-era-calendar-base') !== baseRevision)
			update.base = readCalendarBase(store, timeline);
		return reply(update, 200, responseHeaders);
	})();
}

function eraHistory({ store, url, params }: ApiContext) {
	const id = resourceId(params.id);
	const before = url.searchParams.get('before');
	if (before !== null && !isDateKey(before)) invalid('Choose a calendar day.', 'before');
	return store.db.transaction(() => {
		findOr404(store.readGlobals().eras, id, 'era_not_found', 'Unknown era.');
		const pageSize = 40;
		const dates = store.readEraHistory(id, before, pageSize + 1);
		const page = dates.slice(0, pageSize);
		const { notes, emojis } = store.readDayText(page.map(({ date }) => date));
		const rows = page.map(({ date, entry }) => ({
			date,
			entry,
			emoji: emojis[date],
			preview: notes[date] && notePreview(notes[date])
		}));
		return reply({ rows, before: dates.length > pageSize ? rows.at(-1)?.date : undefined });
	})();
}

function nutritionHistory({ store, url }: ApiContext) {
	const day = dayKey(url.searchParams.get('before'));
	const { nutrition, automated } = store.readNutrition();
	for (const [date, widgets] of Object.entries(automated)) {
		if (widgets.nutrition !== undefined) nutrition[date] = widgets.nutrition;
	}
	return reply(previousNutritionItems(nutrition, day));
}

export const calendarViewRoutes = [
	{ pattern: /^calendar$/, methods: { GET: calendarView } },
	{ pattern: /^eras\/(?<id>[^/]+)\/history$/, methods: { GET: eraHistory } },
	{ pattern: /^nutrition-history$/, methods: { GET: nutritionHistory } }
] satisfies ApiRoute[];
