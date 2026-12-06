import { test, expect } from 'bun:test';
import { emptyCalendar } from '../src/lib/calendar-records';
import {
	mutateDayIcon,
	mutateDayMeasure,
	mutateDeleteEra,
	mutateDeleteLocation,
	mutateDeleteMeasure,
	mutateDeleteReminder,
	mutateEraMarks,
	mutateEraValue,
	mutateLocationDays,
	mutateNutrition,
	mutateSaveEra,
	mutateSaveLocation,
	mutateSaveMeasure,
	mutateSaveReminder,
	mutateWidgetSettings,
	mutateWidgetValue,
	type ApiRequest,
	type MutationResult
} from '../src/lib/calendar-mutations';
import { createReminder } from '../src/lib/reminders';
import { currentEraDay } from '../src/lib/server/era-day';
import { apiTestClient } from './api-client-helper';

test('the API reports the current Era date without caching it', async () => {
	const { store, call } = apiTestClient();
	try {
		const before = currentEraDay();
		const response = await call('today');
		expect(response.status).toBe(200);
		expect(response.headers.get('cache-control')).toBe('no-store');
		expect([before, currentEraDay()]).toContainEqual(await response.json());
	} finally {
		store.db.close();
	}
});

test('calendar views return bounded day details and validate unchanged revisions', async () => {
	const { store, call } = apiTestClient();
	try {
		const day = '2026-11-17';
		const neighbor = '2026-11-18';
		const older = '2026-09-17';
		store.update((data) => ({
			...data,
			notes: { [day]: 'Visible', [older]: 'Archive' },
			emojis: { [older]: '⭐' },
			dayIcons: { [older]: 'Dumbbell', [neighbor]: 'Database' },
			eras: [{ id: 'era', name: 'Era', description: '', archived: false, linkedValue: 'number' }],
			eraDays: { [older]: { era: { marked: true, values: { number: 9 } } } }
		}));
		const path = `calendar?days=${day}&timeline=2026-10-01,2026-12-31`;
		const first = await call(path);
		expect(first.status).toBe(200);
		const tag = first.headers.get('etag')!;
		const baseTag = first.headers.get('x-era-calendar-base')!;
		const { base, days } = await first.json();
		expect(days.notes).toEqual({ [day]: 'Visible' });
		expect(base.data.notes).toEqual({});
		expect(days.dayIcons).toEqual({});
		expect(base.data.dayIcons).toEqual({ [neighbor]: 'Database' });
		expect(base.data.eraDays).toEqual({});
		expect(base.eraSummaries.era).toMatchObject({
			count: 1,
			earliest: older,
			latest: older,
			stats: { count: 1, total: 9, min: 9, max: 9 }
		});
		expect((await call(path, 'GET', undefined, { 'if-none-match': tag })).status).toBe(304);
		await call(`days/${day}/widgets/note`, 'PUT', { text: 'Updated' });
		const details = await call(path, 'GET', undefined, {
			'if-none-match': tag,
			'x-era-calendar-base': baseTag
		});
		const updated = await details.json();
		expect(updated.base).toBeUndefined();
		expect(updated.days.notes).toEqual({ [day]: 'Updated' });
		expect((await call(`days/${day}/icon`, 'PUT', { icon: 'BookOpen' })).status).toBe(200);
		const changed = await call(path, 'GET', undefined, {
			'if-none-match': tag,
			'x-era-calendar-base': baseTag
		});
		expect(changed.status).toBe(200);
		expect(changed.headers.get('etag')).not.toBe(tag);
		expect((await changed.json()).base.data.dayIcons).toEqual({
			[day]: 'BookOpen',
			[neighbor]: 'Database'
		});
		expect(store.read().notes[older]).toBe('Archive');
		expect((await (await call('eras/era/history')).json()).rows).toMatchObject([
			{ date: older, icon: 'Dumbbell', preview: 'Archive' }
		]);
	} finally {
		store.db.close();
	}
});

test('create and update custom measures, use daily values, and delete without orphaned records', async () => {
	const { store, call } = apiTestClient();
	try {
		const payload = { id: 'water', name: 'Water', type: 'uint', palette: 'blue' };
		expect((await call('measures', 'POST', payload)).status).toBe(201);
		expect((await call('measures', 'POST', payload)).status).toBe(200);
		expect((await call('measures', 'POST', { ...payload, name: 'Changed' })).status).toBe(409);
		expect((await call('measures', 'POST', { ...payload, id: 'other' })).status).toBe(409);
		await call('days/2026-11-17/measures/water', 'PUT', { value: 4 });
		expect((await (await call('days/2026-11-17/measures/water')).json()).value).toBe(4);
		for (const [body, code, field] of [
			[{}, 'required_field', 'value'],
			[{ typo: 4 }, 'unknown_field', 'typo'],
			[[], 'invalid_value', 'body']
		] as const) {
			const response = await call('days/2026-11-17/measures/water', 'PUT', body);
			expect(response.status).toBe(400);
			expect(await response.json()).toMatchObject({ error: { code, field } });
		}
		expect((await call('days/2026-11-17/measures/water', 'PUT', { value: -1 })).status).toBe(400);
		await call('measures/water', 'PATCH', { name: 'Glasses of water', palette: 'teal' });
		expect((await call('measures/water', 'PATCH', { type: 'boolean' })).status).toBe(400);
		expect((await call('days/2026-11-17/measures/water', 'DELETE')).status).toBe(204);
		await call('days/2026-11-17/measures/water', 'PUT', { value: null });
		expect((await (await call('days/2026-11-17/measures/water')).json()).attached).toBe(true);
		expect((await call('measures/water', 'DELETE')).status).toBe(204);
		expect((await call('measures/water', 'DELETE')).status).toBe(204);
		expect(store.read().measures).toEqual({ definitions: [], days: {} });
		expect((await call('days/2026-11-17/measures/water')).status).toBe(404);
	} finally {
		store.db.close();
	}
});

test('UI semantic requests reproduce all app data and can be retried safely', async () => {
	const { store, call } = apiTestClient();
	try {
		const day = '2026-11-17';
		const era = {
			id: 'focus',
			name: 'Focus',
			description: 'Deep work',
			archived: false,
			linkedValue: 'number' as const
		};
		const location = {
			id: 'home',
			name: 'Home',
			description: '',
			archived: false,
			palette: 'teal' as const
		};
		const reminder = createReminder('Walk', day);
		const measure = { id: 'read', name: 'Read', type: 'boolean' as const, palette: 'green' as const };
		const applyMutations = (
			start: ReturnType<typeof emptyCalendar>,
			steps: ((d: ReturnType<typeof emptyCalendar>) => MutationResult | undefined)[]
		) => {
			let data = start;
			const requests: ApiRequest[] = [];
			for (const step of steps) {
				const result = step(data);
				if (!result) continue;
				data = result.data;
				requests.push(...result.requests);
			}
			return { data, requests };
		};

		const forward = applyMutations(emptyCalendar(), [
			(d) => mutateWidgetValue(d, day, 'phone', 90),
			(d) => mutateWidgetValue(d, day, 'note', 'A note\nwith two lines'),
			(d) =>
				mutateNutrition(d, day, [
					{
						op: 'put',
						item: { id: 'oats', name: 'Oats', quantity: 2, kcal: 300, protein: 10, fat: 5, carbs: 50 }
					}
				]),
			(d) => mutateWidgetValue(d, day, 'weight', null),
			(d) => mutateWidgetValue(d, day, 'sleep', { start: 1380, end: 390, duration: 450 }),
			(d) => mutateWidgetSettings(d, 'steps', { skin: 'pedometer', visibility: 'pinned' }),
			(d) => mutateDayIcon(d, day, 'BookOpen'),
			(d) => mutateSaveMeasure(d, measure),
			(d) => mutateDayMeasure(d, day, 'read', false),
			(d) => mutateSaveEra(d, era),
			(d) => mutateEraMarks(d, era.id, [day], []),
			(d) => mutateEraValue(d, '2026-11-16', era.id, 'number', 4),
			(d) => mutateSaveLocation(d, location),
			(d) => mutateLocationDays(d, location.id, [day, '2026-11-16']),
			(d) => mutateSaveReminder(d, reminder)
		]);

		for (let pass = 0; pass < 2; pass++)
			for (const edit of forward.requests) {
				const response = await call(edit.url.slice('/api/'.length), edit.method, edit.body);
				expect(response.ok, `${edit.url}: ${await response.text()}`).toBe(true);
			}
		expect(store.read()).toEqual(forward.data);
		expect((await call(`days/${day}/icon`, 'PUT', { icon: '⭐' })).status).toBe(400);
		expect(await (await call(`days/${day}/icon`)).json()).toEqual({ date: day, icon: 'BookOpen' });

		const backward = applyMutations(forward.data, [
			(d) => mutateDayIcon(d, day, null),
			(d) => mutateDeleteEra(d, era.id),
			(d) => mutateDeleteLocation(d, location.id),
			(d) => mutateDeleteMeasure(d, measure.id),
			(d) => mutateDeleteReminder(d, reminder.id),
			(d) => mutateWidgetSettings(d, 'steps', { skin: 'simple', visibility: 'available' })
		]);
		for (const id of ['phone', 'note', 'nutrition', 'weight', 'sleep'] as const) {
			backward.requests.push({ url: `/api/days/${day}/widgets/${id}`, method: 'DELETE' });
		}
		for (const edit of backward.requests)
			expect((await call(edit.url.slice('/api/'.length), edit.method, edit.body)).ok).toBe(true);
		expect(store.read()).toEqual(emptyCalendar());
	} finally {
		store.db.close();
	}
});

test('calendar timeline base includes numeric trend series and invalidates on edits', async () => {
	const { store, call } = apiTestClient();
	try {
		const day = '2026-11-17';
		const older = '2026-09-17';
		store.update((data) => ({
			...data,
			measures: {
				definitions: [{ id: 'water', name: 'Water', type: 'uint', palette: 'blue' }],
				days: { [day]: { water: 5 }, [older]: { water: 2 } }
			},
			counters: { [day]: { weight: 72.5, steps: 9000 }, [older]: { weight: 74 } },
			nutrition: {
				[day]: [{ id: 'a', name: 'Meal', quantity: 1, kcal: 800, protein: 40, fat: 25, carbs: 90 }]
			}
		}));
		const path = `calendar?days=2026-11-20&timeline=2026-10-01,2026-12-31`;
		const first = await call(path);
		expect(first.status).toBe(200);
		const baseTag = first.headers.get('x-era-calendar-base')!;
		const { base } = await first.json();
		expect(base.data.counters).toEqual({ [day]: { weight: 72.5, steps: 9000 } });
		expect(base.data.measures.days).toEqual({ [day]: { water: 5 } });
		expect(base.data.nutrition[day]).toHaveLength(1);

		await call(`days/${day}/widgets/weight/automated`, 'PUT', { value: 72.1 });
		const updated = await call(path, 'GET', undefined, { 'x-era-calendar-base': baseTag });
		expect(updated.headers.get('x-era-calendar-base')).not.toBe(baseTag);
		const payload = await updated.json();
		expect(payload.base.data.automated).toEqual({ [day]: { weight: 72.1 } });
	} finally {
		store.db.close();
	}
});
