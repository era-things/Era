import { calendar } from '../../lib/server/database';
import { currentEraDay } from '../../lib/server/era-day';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ cookies, params, url, untrack }) => {
	const { date: today, timeZone } = currentEraDay();
	let timelineDayLimit: number | undefined;
	if (process.env.ERA_VERIFY_TIMELINE === '1') {
		const override = cookies.get('era-verify-timeline');
		if (override !== 'full') {
			const days = Number(override);
			timelineDayLimit = Number.isSafeInteger(days) && days >= 100 ? days : 100;
		}
	}
	const store = calendar();
	const revision = store.revision();
	// The shared page owns view changes after hydration, including the saved timeline range.
	const scope: CalendarScope = untrack(() => {
		const view = appViewForPath('/' + (params.view ?? ''));
		if (view?.section === 'today') return { days: daysAround(today, 1) };
		if (view?.section !== 'calendar') return { days: [] };
		const requested = url.searchParams.get('day');
		const eraId = view.id === 'eras' ? url.searchParams.get('era') : null;
		const eras = eraId ? store.readGlobals().eras : [];
		const era = eras.find(({ id }) => id === eraId);
		const selected = isDateKey(requested) ? requested :
			era && !requested ? (readEraSummaries(store, eras)[era.id]?.latest ?? today) : today;
		const first = decadeStart(today);
		const year = yearOf(selected);
		return { days: daysAround(selected, 2), timeline: decadeRange(year < first || year >= first + 10 ? decadeStart(selected) : first) };
	});
	return { initial: { ...readCalendarView(store, scope), scope, revision }, today, timeZone, timelineDayLimit };
};
import { appViewForPath } from '../../lib/app-views';
import { isDateKey, yearOf } from '../../lib/calendar';
import { daysAround, decadeRange, decadeStart, type CalendarScope } from '../../lib/calendar-view';
import { readCalendarView, readEraSummaries } from '../../lib/server/calendar-view';
