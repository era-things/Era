import { test, expect } from 'bun:test';
import { currentEraDay } from '../src/lib/server/era-day';
import { eraPalette } from '../src/lib/eras';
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

test('stamp settings persist with the era, validate their bounds, and can be reset', async () => {
	const { store, call } = apiTestClient();
	const path = 'eras/reading';
	const stampStyle = {
		opacity: 55, opacityVariation: 0, size: 100, sizeVariation: 15,
		rotation: -12, rotationVariation: 0, intervalDays: 7
	};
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

test('an era can switch its linked value between its own entries and existing widgets', async () => {
	const { store, call } = apiTestClient();
	const path = 'eras/project';
	const logged = '2026-11-16';
	const blank = '2026-11-17';
	const outside = '2026-11-20';
	const before = '2026-11-15';
	const history = async () => (await call(`${path}/history`)).json();
	try {
		expect((await call(path, 'PUT', {
			name: 'Project', description: '', archived: false, linkedValue: 'number'
		})).status).toBe(200);
		store.update((data) => ({
			...data,
			eraDays: {
				[before]: { project: { marked: true } },
				[logged]: { project: { values: { number: 12 } } },
				[blank]: { project: { marked: true } }
			},
			counters: { [logged]: { weight: 72.5 }, [blank]: { weight: 73 }, [outside]: { weight: 74 } },
			time: { [logged]: { reading: 45 } },
			automated: { [logged]: { reading: 0 }, [blank]: { weight: null } },
			githubActivity: { [logged]: { commits: 3, additions: 20, deletions: 7 } }
		}));
		expect((await call(path, 'PATCH', { linkedValue: 'note' })).status).toBe(400);
		expect((await call(path, 'PATCH', { linkedValue: 'github-additions' })).status).toBe(400);
		expect((await call(path, 'PATCH', { linkedValue: 'github-deletions' })).status).toBe(400);
		expect((await call(path, 'PATCH', { linkedValue: 'weight' })).status).toBe(200);
		const weights = await history();
		expect(weights.widgetSource).toBe('weight');
		expect(weights.rows).toEqual([
			{ date: blank, entry: { marked: true }, widgetValue: 72.875, widgetValueInterpolated: true },
			{ date: logged, entry: { values: { number: 12 } }, widgetValue: 72.5 },
			{ date: before, entry: { marked: true } }
		]);
		const { base } = await (await call(`calendar?timeline=${blank},${blank}`)).json();
		expect(base.data.counters[outside].weight).toBe(74);
		expect(base.data.counters[logged].weight).toBe(72.5);

		await call(path, 'PATCH', { linkedValue: 'reading' });
		expect((await history()).rows[1].widgetValue).toBe(0);
		await call(path, 'PATCH', { linkedValue: 'github-commits' });
		expect((await history()).rows[1].widgetValue).toBe(3);
		await call(path, 'PATCH', { linkedValue: 'number' });
		const own = await history();
		expect(own.widgetSource).toBeUndefined();
		expect(own.rows[1]).toEqual({ date: logged, entry: { values: { number: 12 } } });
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
