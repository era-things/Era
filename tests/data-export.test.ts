import assert from 'node:assert/strict';
import test from 'node:test';
import { serializeDataExport, type CalendarData } from '../src/lib/data-export.ts';
import { emptyCalendar } from '../src/lib/calendar-records';
import { emptyLayout, setWidgetSettings } from '../src/lib/widgets';

test('export preserves all dates, zero/false values, icons and reminder completion history', () => {
	const data: CalendarData = {
		...emptyCalendar(),
		eras: [
			{
				id: 'project',
				name: 'Pet Project',
				description: 'Ship a demo',
				archived: false,
				linkedValue: 'hours',
				palette: 'violet'
			}
		],
		eraDays: { '2000-01-01': { project: { marked: true, values: { hours: 0 } } } },
		time: { '2000-01-01': { phone: 135, gym: 0, reading: null, movie: 116, steam: 90 } },
		automated: { '2000-01-01': { phone: 222, steps: null } },
		githubActivity: {
			'2000-01-01': {
				commits: 1,
				additions: 0,
				deletions: 10,
				repositories: [{ name: 'era-things/Era', commits: 1, additions: 0, deletions: 10 }]
			}
		},
		screenApps: { '2000-01-01': [{ package: 'com.example.app', name: 'Example', minutes: 60 }] },
		sleep: { '2000-01-01': { start: 1395, end: 420, duration: 465 } },
		layout: setWidgetSettings(emptyLayout(), 'weight', { visibility: 'pinned', skin: 'display' }),
		counters: { '2000-01-01': { weight: 72.5, steps: 0 } },
		notes: { '2000-01-01': 'First line\nSecond line', '2040-12-31': '  Keep spacing  ' },
		dayIcons: { '2000-01-01': 'BookOpen', '2040-12-31': 'Star' },
		measures: {
			definitions: [
				{ id: 'hours', name: 'Hours worked', type: 'uint', palette: 'green' },
				{ id: 'read', name: 'Read', type: 'boolean', palette: 'blue' }
			],
			days: { '2000-01-01': { hours: 0, read: false }, '2040-12-31': { hours: null } }
		},
		nutrition: {
			'2000-01-01': [
				{ id: 'food', name: 'Lunch', quantity: 2, kcal: 500, protein: 25.5, fat: 10, carbs: 60 }
			]
		},
		reminders: [
			{
				id: 'rent',
				text: 'Rent',
				period: 'monthly',
				start: '2026-11-01',
				overrideEmoji: true,
				leadDays: 'always',
				completedDates: ['2026-11-01']
			}
		]
	};
	const now = new Date('2026-11-01T12:00:00Z');
	assert.deepEqual(JSON.parse(serializeDataExport(data, now)), {
		app: 'Era',
		exportedAt: now.toISOString(),
		...data
	});
	assert.deepEqual(JSON.parse(serializeDataExport(emptyCalendar(), now)).reminders, []);
});
