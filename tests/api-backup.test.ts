import { test, expect } from 'bun:test';
import { emptyCalendar } from '../src/lib/calendar-records';
import { serializeDataExport } from '../src/lib/data-export';
import { setWidgetSettings } from '../src/lib/widgets';
import { setWidgetValue } from '../src/lib/widget-data';
import { createReminder } from '../src/lib/reminders';
import { DEFAULT_TIMELINE_COLOR } from '../src/lib/timeline-color';
import { apiTestClient } from './api-client-helper';

test('grid color is validated and included in backup merging', async () => {
	const { store, call } = apiTestClient();
	try {
		const path = 'settings/timeline-color';
		expect((await call(path, 'PUT', { color: '#abc' })).status).toBe(400);
		expect(store.read().timelineColor).toBe(DEFAULT_TIMELINE_COLOR);
		expect((await call(path, 'PUT', { color: '#406C99' })).status).toBe(200);
		const backup = JSON.parse(serializeDataExport(store.read()));
		expect(backup.timelineColor).toBe('#406c99');
		expect((await call(path, 'PUT', { color: DEFAULT_TIMELINE_COLOR })).status).toBe(200);
		expect(await (await call('data/import/preview', 'POST', backup)).json()).toEqual({
			days: 0,
			overwrittenDays: 0,
			overwritesOtherData: true
		});
		expect((await call('data/import', 'POST', backup)).status).toBe(200);
		expect(store.read().timelineColor).toBe('#406c99');
	} finally {
		store.db.close();
	}
});

test('import restores a complete Era backup into an empty calendar', async () => {
	const { store, call } = apiTestClient();
	try {
		const day = '2026-11-17';
		const data = setWidgetValue(emptyCalendar(), day, 'phone', 180);
		data.automated[day] = { phone: 222, steps: null };
		data.layout = setWidgetSettings(data.layout, 'phone', { visibility: 'pinned' });
		data.emojis[day] = '🎉';
		data.notes[day] = 'First line\nSecond line';
		data.counters[day] = { steps: 0, weight: 72.5 };
		data.sleep[day] = { start: 1395, end: 420, duration: 465 };
		data.githubActivity[day] = {
			commits: 1,
			additions: 8,
			deletions: 2,
			repositories: [
				{
					name: 'era-things/Era',
					url: 'https://github.com/era-things/Era',
					commits: 1,
					additions: 8,
					deletions: 2
				}
			]
		};
		data.nutrition[day] = [
			{ id: 'lunch', name: 'Lunch', quantity: 1.25, kcal: 500, protein: 25.5, fat: 10, carbs: 60 }
		];
		data.measures = {
			definitions: [{ id: 'read', name: 'Read', type: 'boolean', palette: 'green' }],
			days: { [day]: { read: false } }
		};
		data.reminders = [{ ...createReminder('Walk', day), completedDates: [day] }];
		const backup = JSON.parse(serializeDataExport(data));
		const invalid = await call('data/import', 'POST', { ...backup, time: null });
		expect(invalid.status).toBe(400);
		expect(store.read()).toEqual(emptyCalendar());
		const imported = await call('data/import', 'POST', backup);
		expect(imported.status).toBe(200);
		expect(await imported.json()).toEqual(data);
		expect(store.read()).toEqual(data);
		const exported = await (await call('data')).json();
		expect(exported.automated).toEqual({ [day]: { phone: 222, steps: null } });
		const patch = {
			app: backup.app,
			exportedAt: backup.exportedAt,
			automated: { [day]: { steps: 8200 } },
			counters: { [day]: { weight: 73 } },
			time: { [day]: { gym: 60 }, '2026-11-18': { phone: 0 } }
		};
		const preview = await (await call('data/import/preview', 'POST', patch)).json();
		expect(preview).toEqual({ days: 2, overwrittenDays: 1, overwritesOtherData: false });
		expect(store.read()).toEqual(data);
		const changed = await call('data/import', 'POST', patch, {
			'x-era-import-preview': JSON.stringify({ ...preview, overwrittenDays: 0 })
		});
		expect(changed.status).toBe(409);
		expect((await changed.json()).preview).toEqual(preview);
		expect(store.read()).toEqual(data);
		const merged = await call('data/import', 'POST', patch, {
			'x-era-import-preview': JSON.stringify(preview)
		});
		expect(merged.status).toBe(200);
		expect(store.read()).toEqual({
			...data,
			automated: { [day]: { phone: 222, steps: 8200 } },
			counters: { [day]: { steps: 0, weight: 73 } },
			time: { [day]: { phone: 180, gym: 60 }, '2026-11-18': { phone: 0 } }
		});
		const layout = emptyCalendar().layout;
		const settings = { app: backup.app, exportedAt: backup.exportedAt, layout };
		expect(await (await call('data/import/preview', 'POST', settings)).json()).toEqual({
			days: 0,
			overwrittenDays: 0,
			overwritesOtherData: true
		});
		expect((await call('data/import', 'POST', settings)).status).toBe(200);
		expect(store.read().layout).toEqual(layout);
		expect(store.read().time[day]).toEqual({ phone: 180, gym: 60 });
	} finally {
		store.db.close();
	}
});
