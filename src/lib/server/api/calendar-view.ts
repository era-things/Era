import { daysBetween, isDateKey } from '../../calendar';
import { calendarScopeTag, type CalendarUpdate, type EraHistory } from '../../calendar-view';
import { DAY_ICON_RECORD_KIND } from '../../day-icons';
import { eraWidgetSourceFor, eraWidgetValues } from '../../era-widget-values';
import { notePreview } from '../../note-preview';
import { previousNutritionItems } from '../../nutrition';
import { readCalendarBase } from '../calendar-view';
import { apiRouter, dayKey, findOr404, invalid, reply, resourceId } from './shared';

export const calendarViewRoutes = apiRouter()
	.get('/calendar', (c) => {
		const store = c.get('store');
		const dates = c.req.query('days');
		const days = dates ? [...new Set(dates.split(','))].sort() : [];
		if (days.length > 5 || !days.every(isDateKey))
			invalid('Choose up to five calendar days.', 'days');
		const range = c.req.query('timeline');
		let timeline: [string, string] | undefined;
		if (range !== undefined) {
			const dates = range.split(',');
			const [first, last] = dates;
			if (
				dates.length !== 2 ||
				!isDateKey(first) ||
				!isDateKey(last) ||
				last < first ||
				daysBetween(first, last) >= 3660
			)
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
			if (c.req.header('if-none-match') === etag) return c.body(null, 304, responseHeaders);
			const update: CalendarUpdate = { days: store.readCalendarDays(days) };
			if (c.req.header('x-era-calendar-base') !== baseRevision)
				update.base = readCalendarBase(store, timeline);
			return reply(c, update, 200, responseHeaders);
		})();
	})
	.get('/eras/:id/history', (c) => {
		const store = c.get('store');
		const id = resourceId(c.req.param('id'));
		return store.db.transaction(() => {
			const era = findOr404(store.readGlobals().eras, id, 'era_not_found', 'Unknown era.');
			const source = eraWidgetSourceFor(era.linkedValue);
			const counter = source?.interpolatedCounter;
			const dates = store.readEraHistory(id);
			const data = store.readByKeys(
				dates.flatMap(({ date }) => [
					['note', date],
					[DAY_ICON_RECORD_KIND, date],
					...(counter ? [] : (source?.recordKeys(date) ?? []))
				])
			);
			const readValue =
				source && eraWidgetValues(source, counter ? store.readCounterHistory(counter) : data);
			const rows = dates.map(({ date, entry }) => {
				const reading = readValue?.(date);
				return {
					date,
					entry,
					icon: data.dayIcons[date],
					preview: data.notes[date] && notePreview(data.notes[date]),
					widgetValue: reading?.value,
					widgetValueInterpolated: reading?.interpolated
				};
			});
			return reply(c, { rows, widgetSource: source?.id } satisfies EraHistory);
		})();
	})
	.get('/nutrition-history', (c) => {
		const day = dayKey(c.req.query('before'));
		const { nutrition, automated } = c.get('store').readNutrition();
		for (const [date, widgets] of Object.entries(automated)) {
			if (widgets.nutrition !== undefined) nutrition[date] = widgets.nutrition;
		}
		return reply(c, previousNutritionItems(nutrition, day));
	});
