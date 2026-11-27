import { test, expect } from 'bun:test';
import { emptyCalendar } from '../src/lib/calendar-records';
import { apiRequests } from '../src/lib/api-client';
import { setWidgetSettings } from '../src/lib/widgets';
import { setWidgetValue } from '../src/lib/widget-data';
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
		const initial = emptyCalendar();
		let next = setWidgetValue(initial, '2026-11-17', 'phone', 90);
		next = setWidgetValue(next, '2026-11-17', 'note', 'A note\nwith two lines');
		next = setWidgetValue(next, '2026-11-17', 'nutrition', [
			{ id: 'oats', name: 'Oats', quantity: 2, kcal: 300, protein: 10, fat: 5, carbs: 50 }
		]);
		next = setWidgetValue(next, '2026-11-17', 'weight', null);
		next = setWidgetValue(next, '2026-11-17', 'sleep', { start: 1380, end: 390, duration: 450 });
		next.layout = setWidgetSettings(next.layout, 'steps', {
			skin: 'pedometer',
			visibility: 'pinned'
		});
		next.emojis = { '2026-11-17': '⭐' };
		next.measures = {
			definitions: [{ id: 'read', name: 'Read', type: 'boolean', palette: 'green' }],
			days: { '2026-11-17': { read: false } }
		};
		next.reminders = [createReminder('Walk', '2026-11-17')];
		for (let pass = 0; pass < 2; pass++)
			for (const edit of apiRequests(initial, next)) {
				const response = await call(edit.url.slice('/api/'.length), edit.method, edit.body);
				expect(response.ok, `${edit.url}: ${await response.text()}`).toBe(true);
			}
		expect(store.read()).toEqual(next);
		for (const edit of apiRequests(next, initial))
			expect((await call(edit.url.slice(5), edit.method, edit.body)).ok).toBe(true);
		expect(store.read()).toEqual(initial);
	} finally {
		store.db.close();
	}
});
