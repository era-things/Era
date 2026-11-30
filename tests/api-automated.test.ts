import { test, expect } from 'bun:test';
import { openCalendar } from '../src/lib/server/database';
import { emptyCalendar } from '../src/lib/calendar-records';
import { serializeDataExport } from '../src/lib/data-export';
import { restoreBackup } from '../src/lib/server/backup';
import { apiTestClient } from './api-client-helper';

test('automated writes need no credentials, preserve manual values, and survive export and restore', async () => {
	const { store, call } = apiTestClient();
	const restored = openCalendar(':memory:');
	const path = 'days/2026-11-17/widgets/phone';
	const automated = `${path}/automated`;
	try {
		const firstReport = { durationMinutes: 222 };
		expect((await call(automated, 'PUT', { durationMinutes: 1441 })).status).toBe(400);
		await call(path, 'PUT', { durationMinutes: null });
		expect((await call(automated, 'PUT', firstReport)).status).toBe(204);
		const latestReport = { durationMinutes: 230 };
		expect((await call(automated, 'PUT', latestReport)).status).toBe(204);
		expect(await (await call(path)).json()).toMatchObject({
			attached: true,
			source: 'automated',
			value: latestReport,
			manualValue: { durationMinutes: null },
			automatedValue: latestReport
		});
		restoreBackup(restored, JSON.parse(serializeDataExport(store.read())));
		expect(restored.read()).toEqual(store.read());
		for (let attempt = 0; attempt < 2; attempt++) {
			expect((await call(`${path}/manual`, 'DELETE')).status).toBe(204);
			expect(await (await call(path)).json()).toMatchObject({
				attached: true,
				source: 'automated',
				manualValue: null,
				value: latestReport
			});
		}
		await call(path, 'PUT', { durationMinutes: 0 });
		expect((await call(path, 'DELETE')).status).toBe(204);
		expect(await (await call(path)).json()).toMatchObject({
			attached: false,
			visible: false,
			source: null,
			value: null,
			automatedValue: null,
			manualValue: null
		});
		await call(path, 'PUT', { durationMinutes: 180 });
		expect((await call(`${path}/manual`, 'DELETE')).status).toBe(204);
		expect(store.read()).toEqual(emptyCalendar());

		const steps = 'days/2026-11-17/widgets/steps';
		expect((await call(`${steps}/automated`, 'PUT', { value: null })).status).toBe(204);
		const manual = await call(steps, 'PUT', { value: 8200 });
		expect(await manual.json()).toMatchObject({
			attached: true,
			source: 'automated',
			value: { value: null },
			manualValue: { value: 8200 }
		});
	} finally {
		restored.db.close();
		store.db.close();
	}
});

test('GitHub activity stores validated daily totals and replaces them on replay', async () => {
	const { store, call } = apiTestClient();
	const date = '2026-11-17';
	const path = `days/${date}/github-activity`;
	const value = { commits: 2, additions: 120, deletions: 4 };
	try {
		expect(await (await call(path)).json()).toEqual({ date, value: null });
		expect((await call(path, 'PUT', { ...value, deletions: -1 })).status).toBe(400);
		expect((await call(path, 'PUT', { ...value, commits: 1 })).status).toBe(204);
		expect((await call(path, 'PUT', value)).status).toBe(204);
		expect(await (await call(path)).json()).toEqual({ date, value });
		expect(store.read().githubActivity).toEqual({ [date]: value });
		const repo = { name: 'era-things/Era', url: 'https://github.com/era-things/Era', ...value };
		const detailed = { ...value, repositories: [repo] };
		expect((await call(path, 'PUT', detailed)).status).toBe(204);
		expect((await call(path, 'PUT', { ...value, repositories: [repo, repo] })).status).toBe(400);
		for (const url of [
			'javascript:alert(1)',
			'/era-things/Era',
			'https://user:secret@github.com/era-things/Era'
		]) {
			expect((await call(path, 'PUT', { ...value, repositories: [{ ...repo, url }] })).status).toBe(
				400
			);
		}
		expect(await (await call(path)).json()).toEqual({ date, value: detailed });
	} finally {
		store.db.close();
	}
});

test('automated phone writes store and replace daily app usage alongside the total', async () => {
	const { store, call } = apiTestClient();
	const day = '2026-11-17';
	const path = `days/${day}/widgets/phone`;
	const automated = `${path}/automated`;
	const apps = [
		{ package: 'com.example.app', name: 'Example', minutes: 12, lastUsed: '2026-11-17T23:45:00Z' }
	];
	try {
		expect((await call(automated, 'PUT', { durationMinutes: 40, apps })).status).toBe(204);
		expect((await call(automated, 'PUT', { durationMinutes: 42 })).status).toBe(204);
		expect(
			(await call(automated, 'PUT', { durationMinutes: 90, apps: [...apps, ...apps] })).status
		).toBe(400);
		const { automatedValue, value } = await (await call(path)).json();
		expect(value).toEqual({ durationMinutes: 42 });
		expect(automatedValue).toEqual({ durationMinutes: 42, apps });
		expect((await call(automated, 'PUT', { durationMinutes: 42, apps: [] })).status).toBe(204);
		expect((await (await call(path)).json()).automatedValue.apps).toEqual([]);
		expect((await call(path, 'DELETE')).status).toBe(204);
		expect(store.read().screenApps).toEqual({});
	} finally {
		store.db.close();
	}
});

test('phone app item writes preserve the automated duration and neighboring apps', async () => {
	const { store, call } = apiTestClient();
	const widget = 'days/2026-11-17/widgets/phone';
	const apps = `${widget}/apps`;
	const app = `${apps}/com.example.app`;
	const example = { name: 'Example', minutes: 12, lastUsed: '2026-11-17T23:45:00Z' };
	const other = { package: 'com.example.other', name: 'Other', minutes: 3 };
	try {
		expect((await call(app, 'PUT', example)).status).toBe(409);
		expect(
			(await call(`${widget}/automated`, 'PUT', { durationMinutes: 40, apps: [other] })).status
		).toBe(204);
		const missing = await call(app, 'PUT', { name: example.name });
		expect(missing.status).toBe(400);
		expect(await missing.json()).toMatchObject({ error: { code: 'required_field', field: 'minutes' } });
		const unknown = await call(app, 'PATCH', { package: 'different.app' });
		expect(unknown.status).toBe(400);
		expect(await unknown.json()).toMatchObject({ error: { code: 'unknown_field', field: 'package' } });
		expect((await call(app, 'PUT', { name: example.name, minutes: example.minutes })).status).toBe(200);
		expect((await call(app, 'PUT', example)).status).toBe(200);
		expect((await call(app, 'PATCH', { minutes: 20 })).status).toBe(200);
		expect((await call(app, 'PATCH', { minutes: 1441 })).status).toBe(400);
		const updated = { package: 'com.example.app', ...example, minutes: 20 };
		expect(await (await call(app)).json()).toEqual(updated);
		expect(await (await call(apps)).json()).toEqual({ items: [other, updated] });
		expect(await (await call(widget)).json()).toMatchObject({
			source: 'automated',
			automatedValue: { durationMinutes: 40, apps: [other, updated] }
		});
		expect((await call(app, 'DELETE')).status).toBe(204);
		expect((await call(app, 'DELETE')).status).toBe(204);
		expect(await (await call(widget)).json()).toMatchObject({
			automatedValue: { durationMinutes: 40, apps: [other] }
		});
	} finally {
		store.db.close();
	}
});

test('GitHub repository item writes preserve daily totals and match names case-insensitively', async () => {
	const { store, call } = apiTestClient();
	const day = '2026-11-17';
	const activity = `days/${day}/github-activity`;
	const repositories = `${activity}/repositories`;
	const repo = `${repositories}/era-things/Era`;
	const totals = { commits: 5, additions: 140, deletions: 12 };
	const other = { name: 'Other', commits: 1, additions: 100, deletions: 4 };
	const detail = {
		commits: 2,
		additions: 10,
		deletions: 3,
		url: 'https://github.com/era-things/Era'
	};
	try {
		expect((await call(repo, 'PUT', detail)).status).toBe(409);
		expect((await call(activity, 'PUT', { ...totals, repositories: [other] })).status).toBe(204);
		expect((await call(repo, 'PUT', detail)).status).toBe(200);
		expect(await (await call(`${repositories}/ERA-THINGS/era`, 'PUT', detail)).json()).toEqual({
			name: 'era-things/Era',
			...detail
		});
		const update = await call(`${repositories}/ERA-THINGS/era`, 'PATCH', { additions: 22 });
		const updated = { name: 'era-things/Era', ...detail, additions: 22 };
		expect(await update.json()).toEqual(updated);
		expect(await (await call(repositories)).json()).toEqual({ items: [other, updated] });
		expect(await (await call(activity)).json()).toEqual({
			date: day,
			value: { ...totals, repositories: [other, updated] }
		});
		expect((await call(repo, 'DELETE')).status).toBe(204);
		expect((await call(repo)).status).toBe(404);
		expect(await (await call(activity)).json()).toEqual({
			date: day,
			value: { ...totals, repositories: [other] }
		});
	} finally {
		store.db.close();
	}
});

test('automated sleep metrics persist independently of the clock duration', async () => {
	const { store, call } = apiTestClient();
	const day = '2026-11-17';
	const path = `days/${day}/widgets/sleep`;
	const clocks = { startTime: '23:00', wakeUpTime: '07:00' };
	const metrics = { asleepMinutes: 440, awakeMinutes: 25, score: 83 };
	try {
		expect(
			(
				await call(`${path}/automated`, 'PUT', {
					...clocks,
					metrics: { ...metrics, score: 101 }
				})
			).status
		).toBe(400);
		expect((await call(`${path}/automated`, 'PUT', { ...clocks, metrics })).status).toBe(204);
		const { automatedValue } = await (await call(path)).json();
		expect(automatedValue).toEqual({ ...clocks, durationMinutes: 480, metrics });
		const restored = openCalendar(':memory:');
		try {
			restoreBackup(restored, JSON.parse(serializeDataExport(store.read())));
			expect(restored.read().automated[day].sleep?.metrics).toEqual(metrics);
		} finally {
			restored.db.close();
		}
		expect((await call(`${path}/automated`, 'PUT', clocks)).status).toBe(204);
		expect((await (await call(path)).json()).automatedValue).toEqual({
			...clocks,
			durationMinutes: 480
		});
	} finally {
		store.db.close();
	}
});

test('automated writes show a with-data widget only on days with data', async () => {
	const { store, call } = apiTestClient();
	const day = 'days/2026-11-17';
	const path = `${day}/widgets/gym`;
	const otherDay = 'days/2026-11-18/widgets/gym';
	const value = { durationMinutes: 45 };
	try {
		expect((await call('widgets/gym', 'PATCH', { visibility: 'with-data' })).status).toBe(200);
		for (let attempt = 0; attempt < 2; attempt++) {
			expect((await call(`${path}/automated`, 'PUT', value)).status).toBe(204);
		}
		const { widgets } = await (await call(day)).json();
		expect(widgets.find((widget: { id: string }) => widget.id === 'gym')).toMatchObject({
			attached: true,
			visible: true,
			source: 'automated',
			value
		});
		expect(await (await call(otherDay)).json()).toMatchObject({
			attached: false,
			visible: false
		});
		expect(store.read().layout.widgets.gym.visibility).toBe('with-data');
	} finally {
		store.db.close();
	}
});
