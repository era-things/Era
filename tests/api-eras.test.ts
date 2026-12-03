import { test, expect } from 'bun:test';
import { currentEraDay } from '../src/lib/server/era-day';
import { eraIntensity, eraNumberRange, eraPalette } from '../src/lib/eras';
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

test('deleting an era removes its definition and all marked days and values', async () => {
	const { store, call } = apiTestClient();
	try {
		await call('eras/sprint', 'PUT', {
			name: 'Sprint',
			description: '',
			archived: false,
			linkedValue: 'number'
		});
		await call('eras/other', 'PUT', {
			name: 'Other',
			description: '',
			archived: false,
			linkedValue: 'none'
		});
		await call('eras/sprint/days', 'PATCH', { mark: ['2026-11-16', '2026-11-17'] });
		await call('eras/other/days', 'PATCH', { mark: ['2026-11-17'] });
		await call('days/2026-11-18/eras/sprint/values/number', 'PUT', { value: 9 });

		const deleted = await call('eras/sprint', 'DELETE');
		expect(deleted.status).toBe(204);
		expect((await call('eras/sprint', 'DELETE')).status).toBe(204);
		expect((await call('eras/sprint')).status).toBe(404);
		expect(store.read().eras.map((era) => era.id)).toEqual(['other']);
		expect(store.read().eraDays).toEqual({ '2026-11-17': { other: { marked: true } } });
	} finally {
		store.db.close();
	}
});

test('eras support custom hex colors with derived shades and reject invalid colors', async () => {
	const { store, call } = apiTestClient();
	try {
		expect(
			(
				await call('eras/bad', 'PUT', {
					name: 'Bad',
					description: '',
					archived: false,
					linkedValue: 'none',
					palette: 'not-a-color'
				})
			).status
		).toBe(400);

		const created = await call('eras/custom', 'PUT', {
			name: 'Custom',
			description: '',
			archived: false,
			linkedValue: 'none',
			palette: ' #E11D48 '
		});
		expect(created.status).toBe(200);
		expect(await created.json()).toMatchObject({ id: 'custom', palette: '#e11d48' });
		expect(eraPalette({ palette: '#e11d48' })).toEqual({
			id: '#e11d48',
			name: '#e11d48',
			faint: '#fbdfe5',
			medium: '#ef859c',
			bright: '#e11d48'
		});
	} finally {
		store.db.close();
	}
});
