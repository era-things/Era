import { test, expect } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openCalendar } from '../src/lib/server/database';
import { setWidgetValue } from '../src/lib/widget-data';
import { setEraMarks } from '../src/lib/eras';

test('opening a version 4 calendar removes the retired era focus record and preserves entries', () => {
	const dir = mkdtempSync(join(tmpdir(), 'era-test-'));
	const path = join(dir, 'calendar.sqlite');
	const retiredKey = JSON.stringify(['era-focus']);
	try {
		const original = openCalendar(path);
		const data = original.update((current) => ({
			...current,
			eras: [{ id: 'project', name: 'Project', description: '', archived: false, linkedValue: 'none' }],
			eraDays: { '2026-11-22': { project: { marked: true } } }
		}));
		try {
			original.db.exec('PRAGMA user_version=4');
			original.db.query('INSERT INTO records(key,value) VALUES (?,?)').run(retiredKey, '"project"');
		} finally {
			original.db.close();
		}
		const reopened = openCalendar(path);
		try {
			expect(reopened.db.query('PRAGMA user_version').get()).toEqual({ user_version: 8 });
			expect(reopened.read()).toEqual(data);
		} finally {
			reopened.db.close();
		}
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test('opening a version 5 calendar moves a combined random mode to the period setting and consolidates to version 7', () => {
	const dir = mkdtempSync(join(tmpdir(), 'era-test-'));
	const path = join(dir, 'calendar.sqlite');
	try {
		const original = openCalendar(path);
		try {
			original.db.exec('PRAGMA user_version=5');
			original.db.query('INSERT INTO records(key,value) VALUES (?,?)').run(
				JSON.stringify(['backdrop-color-mode']),
				JSON.stringify('random-week')
			);
			original.db.query('INSERT INTO records(key,value) VALUES (?,?)').run(
				JSON.stringify(['emoji', '2026-11-22']),
				JSON.stringify('⭐')
			);
			original.db.query('INSERT INTO records(key,value) VALUES (?,?)').run(
				JSON.stringify(['era', 'project']),
				JSON.stringify({
					id: 'project',
					name: 'Project',
					description: '',
					archived: false,
					linkedValue: 'none',
					stampStyle: { opacity: 50, opacityVariation: 0, size: 100, sizeVariation: 0, rotation: 0, rotationVariation: 0 }
				})
			);
			original.db.query('INSERT INTO records(key,value) VALUES (?,?)').run(
				JSON.stringify(['location', 'home']),
				JSON.stringify({ id: 'home', name: 'Home', description: '', archived: false })
			);
			original.db.query('INSERT INTO records(key,value) VALUES (?,?)').run(
				JSON.stringify(['location-day', '2026-11-22']),
				JSON.stringify('home')
			);
		} finally {
			original.db.close();
		}
		const reopened = openCalendar(path);
		try {
			expect(reopened.db.query('PRAGMA user_version').get()).toEqual({ user_version: 8 });
			expect(reopened.read()).toMatchObject({
				backdropColor: {
					mode: 'random',
					period: 'week'
				},
				eras: [
					{ id: 'project', name: 'Project', description: '', archived: false, linkedValue: 'none' }
				],
				backdrops: [{ id: 'home', name: 'Home', description: '', archived: false }],
				backdropDays: { '2026-11-22': 'home' }
			});
			expect(reopened.read().eras[0]).not.toHaveProperty('stampStyle');
		} finally {
			reopened.db.close();
		}
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test('active eras catch up after reopening and keep manual changes on processed days', () => {
	const dir = mkdtempSync(join(tmpdir(), 'era-test-'));
	const path = join(dir, 'calendar.sqlite');
	try {
		const initial = openCalendar(path);
		try {
			initial.update((data) => ({
				...data,
				eras: [
					{
						id: 'project',
						name: 'Project',
						description: '',
						archived: false,
						linkedValue: 'hours',
						autoMarkedThrough: '2026-11-20'
					},
					{ id: 'rest', name: 'Rest', description: '', archived: false, linkedValue: 'none' }
				],
				eraDays: { '2026-11-22': { project: { values: { hours: 60 } } } }
			}));
		} finally {
			initial.db.close();
		}
		const reopened = openCalendar(path);
		try {
			let notifications = 0;
			const unsubscribe = reopened.subscribe(() => notifications++);
			reopened.markActiveEraDays('2026-11-23');
			expect(reopened.read().eraDays).toEqual({
				'2026-11-21': { project: { marked: true } },
				'2026-11-22': { project: { marked: true, values: { hours: 60 } } },
				'2026-11-23': { project: { marked: true } }
			});
			expect(reopened.read().eras[0].autoMarkedThrough).toBe('2026-11-23');
			reopened.markActiveEraDays('2026-11-23');
			expect(notifications).toBe(1);
			unsubscribe();
			reopened.update((data) => ({
				...data,
				eraDays: setEraMarks(data.eraDays, 'project', [], ['2026-11-21'])
			}));
			reopened.markActiveEraDays('2026-11-24');
			expect(reopened.read().eraDays['2026-11-21']).toBeUndefined();
			expect(reopened.read().eraDays['2026-11-24']).toEqual({ project: { marked: true } });
		} finally {
			reopened.db.close();
		}
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test('independent edits survive reopening and invalid batches roll back atomically', () => {
	const dir = mkdtempSync(join(tmpdir(), 'era-test-'));
	const path = join(dir, 'calendar.sqlite');
	const store = openCalendar(path);
	try {
		store.update((data) => setWidgetValue(data, '2026-11-12', 'note', 'first'));
		store.update((data) => setWidgetValue(data, '2026-11-13', 'note', 'second'));
		expect(() =>
			store.transaction(() => {
				store.update((data) => setWidgetValue(data, '2026-11-14', 'note', 'roll back'));
				store.update((data) => ({ ...data, time: { '2026-11-14': { phone: 1441 } } }));
			})
		).toThrow('Invalid calendar data');
		store.db.close();
		const reopened = openCalendar(path);
		try {
			expect(reopened.read().notes).toEqual({ '2026-11-12': 'first', '2026-11-13': 'second' });
			expect(reopened.read().time).toEqual({});
		} finally {
			reopened.db.close();
		}
	} finally {
		store.db.close();
		rmSync(dir, { recursive: true, force: true });
	}
});
