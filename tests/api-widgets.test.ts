import { test, expect } from 'bun:test';
import { mutateNutrition } from '../src/lib/calendar-mutations';
import { createApiApp } from '../src/lib/server/api';
import { emptyCalendar } from '../src/lib/calendar-records';
import { apiTestClient } from './api-client-helper';

test('discover widgets and update a single daily value without versions; PUT and DELETE can be retried', async () => {
	const { store, call } = apiTestClient();
	try {
		const list = await (await call('widgets')).json();
		expect(list.widgets.find((w: any) => w.id === 'reading').fields[0].name).toBe(
			'durationMinutes'
		);
		const path = 'days/2026-11-17/widgets/reading';
		for (let i = 0; i < 2; i++)
			expect((await call(path, 'PUT', { durationMinutes: 45 })).status).toBe(200);
		expect(store.read().time['2026-11-17']).toEqual({ reading: 45 });
		expect((await (await call(path)).json()).value).toEqual({ durationMinutes: 45 });
		expect(
			(await (await call('days/2026-11-17')).json()).widgets.some((w: any) => w.id === 'reading')
		).toBe(true);
		await call(path, 'PUT', { durationMinutes: null });
		expect((await (await call(path)).json()).attached).toBe(true);
		for (let i = 0; i < 2; i++) expect((await call(path, 'DELETE')).status).toBe(204);
		expect((await (await call(path)).json()).attached).toBe(false);
	} finally {
		store.db.close();
	}
});

test('API writes use ordinary fields, reject malformed values, and return structured errors', async () => {
	const { store, call } = apiTestClient();
	try {
		for (const [path, body, field] of [
			['days/2026-02-30/widgets/reading', { durationMinutes: 1 }, 'date'],
			['days/2026-11-17/widgets/reading', { durationMinutes: 1441 }, 'durationMinutes'],
			['days/2026-11-17/widgets/reading', { durationMinutes: 0.5 }, 'durationMinutes'],
			['days/2026-11-17/widgets/reading', { durationMinutes: 1, before: null }, 'before'],
			['days/2026-11-17/widgets/steps', { value: 1.5 }, 'value'],
			['days/2026-11-17/widgets/note', { text: false }, 'text'],
			['days/2026-11-17/emoji', { emoji: 'hello' }, 'emoji']
		] as const) {
			const response = await call(path, 'PUT', body);
			expect(response.status).toBe(400);
			const error = (await response.json()).error;
			expect(error.field).toBe(field);
			expect(typeof error.code).toBe('string');
			expect(typeof error.message).toBe('string');
		}
		expect(store.read()).toEqual(emptyCalendar());
		expect((await call('days/2026-11-17/widgets/missing', 'PUT', { value: 1 })).status).toBe(404);
		expect((await call('data', 'PUT', {})).status).toBe(405);
		const badJson = await createApiApp(() => store).fetch(
			new Request('http://era.test/api/measures', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: '{'
			})
		);
		expect(badJson.status).toBe(400);
		expect((await badJson.json()).error.code).toBe('invalid_json');
		expect(
			(
				await call(
					'days/2026-11-17/widgets/reading',
					'PUT',
					{ durationMinutes: 1440 },
					{ 'content-type': 'application/json; charset=utf-8' }
				)
			).status
		).toBe(200);
	} finally {
		store.db.close();
	}
});

test('sleep infers an omitted field, checks consistency, and returns clock strings', async () => {
	const { store, call } = apiTestClient();
	try {
		const path = 'days/2026-11-17/widgets/sleep';
		const response = await call(path, 'PUT', { startTime: '23:15', wakeUpTime: '06:45' });
		expect(response.status).toBe(200);
		expect((await response.json()).value).toEqual({
			startTime: '23:15',
			wakeUpTime: '06:45',
			durationMinutes: 450
		});
		expect((await call(path, 'PUT', { startTime: '23:15', durationMinutes: 450 })).status).toBe(
			200
		);
		expect((await call(path, 'PUT', { wakeUpTime: '06:45', durationMinutes: 450 })).status).toBe(
			200
		);
		expect(
			(await call(path, 'PUT', { startTime: '23:15', wakeUpTime: '06:45', durationMinutes: 10 }))
				.status
		).toBe(400);
		expect(store.read().sleep['2026-11-17']).toEqual({ start: 1395, end: 405, duration: 450 });
		expect((await call(path, 'PUT', { startTime: '24:00' })).status).toBe(400);
	} finally {
		store.db.close();
	}
});

test('hidden widgets accept manual and automated API writes without appearing on the day', async () => {
	const { store, call } = apiTestClient();
	const day = 'days/2026-11-17';
	const path = `${day}/widgets/weight`;
	try {
		expect((await call('widgets/weight', 'PATCH', { visibility: 'sometimes' })).status).toBe(400);
		const response = await call('widgets/weight', 'PATCH', {
			visibility: 'hidden',
			skin: 'display'
		});
		expect((await response.json()).settings).toEqual({ visibility: 'hidden', skin: 'display' });
		expect((await call(path, 'PUT', { value: 72.5 })).status).toBe(200);
		expect((await call(`${path}/automated`, 'PUT', { value: 73 })).status).toBe(204);
		expect(await (await call(path)).json()).toMatchObject({
			attached: true,
			visible: false,
			manualValue: { value: 72.5 },
			value: { value: 73 }
		});
		const { widgets } = await (await call(day)).json();
		expect(widgets.some((widget: { id: string }) => widget.id === 'weight')).toBe(false);
		await call('widgets/weight', 'PATCH', { visibility: 'with-data' });
		expect(await (await call(path)).json()).toMatchObject({
			visible: true,
			value: { value: 73 }
		});
	} finally {
		store.db.close();
	}
});

test('nutrition item writes preserve neighboring entries and concurrent changes', async () => {
	const { store, call } = apiTestClient();
	const widget = 'days/2026-11-17/widgets/nutrition';
	const items = `${widget}/items`;
	const lunch = { name: 'Lunch', quantity: 1.25, kcal: 500, protein: 25.5, fat: 10, carbs: 60 };
	const snack = { ...lunch, name: 'Snack', kcal: 125 };
	try {
		expect(await (await call(items)).json()).toEqual({ items: [] });
		expect((await call(`${items}/lunch`, 'PATCH', { quantity: 2 })).status).toBe(404);
		expect((await call(`${items}/lunch`, 'DELETE')).status).toBe(204);
		expect((await (await call(widget)).json()).attached).toBe(false);
		for (const response of await Promise.all([
			call(`${items}/lunch`, 'PUT', lunch),
			call(`${items}/snack`, 'PUT', snack)
		]))
			expect(response.status).toBe(200);
		expect((await call(`${items}/lunch`, 'PUT', lunch)).status).toBe(200);
		const listed = (await (await call(items)).json()).items;
		expect(listed).toHaveLength(2);
		expect(listed).toContainEqual({ ...lunch, id: 'lunch' });
		expect(listed).toContainEqual({ ...snack, id: 'snack' });
		for (const response of await Promise.all([
			call(`${items}/lunch`, 'PATCH', { quantity: 0.75 }),
			call(`${items}/lunch`, 'PATCH', { name: 'Leftovers' })
		]))
			expect(response.status).toBe(200);
		expect((await call(`${items}/lunch`, 'PATCH', { quantity: 0.751 })).status).toBe(400);
		expect((await call(`${items}/lunch`, 'PUT', { ...lunch, id: 'snack' })).status).toBe(400);
		expect(await (await call(`${items}/lunch`)).json()).toEqual({
			...lunch,
			id: 'lunch',
			quantity: 0.75,
			name: 'Leftovers'
		});
		for (let attempt = 0; attempt < 2; attempt++)
			expect((await call(`${items}/lunch`, 'DELETE')).status).toBe(204);
		expect((await call(`${items}/lunch`)).status).toBe(404);
		expect(await (await call(items)).json()).toEqual({ items: [{ ...snack, id: 'snack' }] });
		expect((await call(`${items}/snack`, 'DELETE')).status).toBe(204);
		expect(await (await call(widget)).json()).toMatchObject({
			attached: true,
			value: { items: [] }
		});
	} finally {
		store.db.close();
	}
});

test('a nutrition batch commits once, merges independent edits, and leaves no partial writes', async () => {
	const { store, call } = apiTestClient();
	const day = '2026-11-17';
	const items = `days/${day}/widgets/nutrition/items`;
	const lunch = { name: 'Lunch', quantity: 1, kcal: 500, protein: 25, fat: 10, carbs: 60 };
	try {
		await call(`${items}/lunch`, 'PUT', lunch);
		await call(`${items}/snack`, 'PUT', { ...lunch, name: 'Snack' });
		const edit = mutateNutrition(store.read(), day, [
			{ op: 'patch', id: 'lunch', fields: { quantity: 2 } },
			{ op: 'delete', id: 'snack' }
		])!;
		expect(edit.data.nutrition[day]).toEqual([{ ...lunch, id: 'lunch', quantity: 2 }]);
		expect(edit.requests).toHaveLength(1);
		const [{ url, method, body }] = edit.requests;
		expect(url).toBe(`/api/${items}`);

		await call(`${items}/lunch`, 'PATCH', { fat: 14 });
		const dinner = { ...lunch, id: 'dinner', name: 'Dinner' };
		await call(`${items}/dinner`, 'PUT', dinner);
		const before = store.read();
		let commits = 0;
		store.subscribe(() => commits++);

		const missing = await call(items, 'PATCH', {
			changes: [
				{ op: 'delete', id: 'snack' },
				{ op: 'patch', id: 'missing', fields: { kcal: 1 } }
			]
		});
		expect(missing.status).toBe(404);
		expect(await missing.json()).toMatchObject({ error: { code: 'food_item_not_found' } });
		for (const changes of [
			[{ op: 'delete', id: 'snack' }, { op: 'patch', id: 'lunch', fields: { quantity: -1 } }],
			[{ op: 'delete', id: 'snack' }, { op: 'delete', id: 'snack' }]
		])
			expect((await call(items, 'PATCH', { changes })).status).toBe(400);
		expect(store.read()).toEqual(before);
		expect(commits).toBe(0);

		const expected = { items: [{ ...lunch, id: 'lunch', quantity: 2, fat: 14 }, dinner] };
		for (let attempt = 0; attempt < 2; attempt++) {
			const saved = await call(items, method, body);
			expect(saved.status).toBe(200);
			expect(await saved.json()).toEqual(expected);
		}
		expect(await (await call(items)).json()).toEqual(expected);
		expect(commits).toBe(1);
	} finally {
		store.db.close();
	}
});
