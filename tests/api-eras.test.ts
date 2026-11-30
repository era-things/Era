import { test, expect } from 'bun:test';
import { currentEraDay } from '../src/lib/server/era-day';
import { eraIntensity, eraNumberRange } from '../src/lib/eras';
import { addDays } from '../src/lib/calendar';
import { apiTestClient } from './api-client-helper';

test('activating an era starts marking on the next day and archiving stops it', async () => {
	const { store, call } = apiTestClient();
	try {
		const path = 'eras/project';
		await call(path, 'PUT', {
			name: 'Project',
			description: '',
			archived: false,
			linkedValue: 'none'
		});
		expect((await call(path, 'PATCH', { active: 'true' })).status).toBe(400);
		const enabled = await call(path, 'PATCH', { active: true });
		expect(enabled.status).toBe(200);
		const { autoMarkedThrough: start } = await enabled.json();
		expect(start).toBe(currentEraDay().date);
		store.markActiveEraDays(start);
		expect(store.read().eraDays).toEqual({});
		const tomorrow = addDays(start, 1);
		store.markActiveEraDays(tomorrow);
		await call(path, 'PATCH', { description: 'Keep going', active: true });
		expect(store.read().eras[0].autoMarkedThrough).toBe(tomorrow);
		await call(path, 'PATCH', { archived: true });
		await call(path, 'PATCH', { archived: false });
		store.markActiveEraDays(addDays(tomorrow, 1));
		expect(store.read().eras[0].autoMarkedThrough).toBeUndefined();
		expect(store.read().eraDays).toEqual({ [tomorrow]: { project: { marked: true } } });
	} finally {
		store.db.close();
	}
});

test('era shading uses the recorded number range and saturates hours at eight', () => {
	const low = { values: { number: -5 } };
	const mid = { values: { number: 0 } };
	const high = { values: { number: 5 } };
	const range = eraNumberRange([low, mid, high, { marked: true }]);
	expect([low, mid, high].map((entry) => eraIntensity('number', entry, range))).toEqual([
		0, 0.5, 1
	]);
	expect(eraIntensity('boolean', { values: { boolean: false } })).toBe(0);
	expect(eraIntensity('boolean', { values: { boolean: true } })).toBe(1);
	expect([0, 240, 480, 720].map((hours) => eraIntensity('hours', { values: { hours } }))).toEqual([
		0, 0.5, 1, 1
	]);
	expect(eraIntensity('none', { values: { hours: 480 } })).toBe(0);
});
