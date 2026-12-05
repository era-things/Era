import { test, expect } from 'bun:test';
import { currentEraDay } from '../src/lib/server/era-day';
import { eraPalette } from '../src/lib/eras';
import { DEFAULT_ERA_STAMP_STYLE } from '../src/lib/era-stamp-style';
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

test('era icons persist through create and edit and reject unknown icon names', async () => {
	const { store, call } = apiTestClient();
	try {
		const path = 'eras/reading';
		const created = await call(path, 'PUT', {
			name: 'Reading', description: '', archived: false, linkedValue: 'none', icon: 'BookOpen'
		});
		expect(created.status).toBe(200);
		expect(store.readGlobals().eras[0].icon).toBe('BookOpen');
		expect((await call(path, 'PATCH', { icon: 'unknown' })).status).toBe(400);
		expect(store.readGlobals().eras[0].icon).toBe('BookOpen');
		await call(path, 'PATCH', { icon: 'Pencil' });
		await call(path, 'PATCH', { description: 'Daily notes' });
		expect(store.readGlobals().eras[0]).toMatchObject({ icon: 'Pencil', description: 'Daily notes' });
		await call(path, 'PATCH', { icon: null });
		expect(store.readGlobals().eras[0].icon).toBeUndefined();
	} finally {
		store.db.close();
	}
});

test('era focus is exclusive and is removed with its era', async () => {
	const { store, call } = apiTestClient();
	try {
		for (const id of ['first', 'second']) {
			await call(`eras/${id}`, 'PUT', {
				name: id, description: '', archived: false, linkedValue: 'none'
			});
		}
		const focus = () => store.readGlobals().focusedEraId;
		expect(focus()).toBeNull();
		expect((await call('eras/missing/focus', 'PUT')).status).toBe(404);
		expect((await call('eras/first/focus', 'PUT')).status).toBe(204);
		expect(focus()).toBe('first');
		await call('eras/second/focus', 'PUT');
		await call('eras/first/focus', 'DELETE');
		expect(focus()).toBe('second');
		await call('eras/second', 'PATCH', { archived: true });
		expect(focus()).toBe('second');
		await call('eras/second/focus', 'DELETE');
		expect(focus()).toBeNull();
		await call('eras/second/focus', 'PUT');
		await call('eras/second', 'DELETE');
		expect(focus()).toBeNull();
	} finally {
		store.db.close();
	}
});

test('stamp settings persist with the era, validate their bounds, and can be reset', async () => {
	const { store, call } = apiTestClient();
	const path = 'eras/reading';
	const stampStyle = { ...DEFAULT_ERA_STAMP_STYLE, opacity: 55, sizeVariation: 15, rotation: -12, intervalDays: 7 };
	try {
		const created = await call(path, 'PUT', {
			name: 'Reading', description: '', archived: false, linkedValue: 'none', stampStyle
		});
		expect(created.status).toBe(200);
		expect((await (await call('data')).json()).eras[0].stampStyle).toEqual(stampStyle);
		expect((await call(path, 'PATCH', { stampStyle: { ...stampStyle, opacity: 101 } })).status).toBe(400);
		for (const intervalDays of [0, 1.5, 8]) {
			expect((await call(path, 'PATCH', { stampStyle: { ...stampStyle, intervalDays } })).status).toBe(400);
		}
		await call(path, 'PATCH', { description: 'Daily notes' });
		expect(store.readGlobals().eras[0].stampStyle).toEqual(stampStyle);
		const cleared = await call(path, 'PATCH', { stampStyle: null });
		expect(cleared.status).toBe(200);
		expect(store.readGlobals().eras[0].stampStyle).toBeUndefined();
	} finally {
		store.db.close();
	}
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
			faint: '#f5e5e9',
			medium: '#d491a0',
			bright: '#b53652'
		});
	} finally {
		store.db.close();
	}
});
