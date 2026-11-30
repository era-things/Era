import assert from 'node:assert/strict';
import test from 'node:test';
import * as v from 'valibot';
import { dayNotesSchema } from '../src/lib/day-notes.ts';
import { setWidgetSettings } from '../src/lib/widgets';
import { setWidgetValue } from '../src/lib/widget-data';
import { openCalendar } from '../src/lib/server/database';
import { emptyCalendar } from '../src/lib/calendar-records';

test('notes preserve text and independent days; clearing keeps the widget attached', () => {
	const text = '  First line\n\nSecond line  ';
	const first = setWidgetValue(emptyCalendar(), '2026-11-06', 'note', text);
	const second = setWidgetValue(first, '2026-11-07', 'note', 'Tomorrow');
	assert.equal(v.safeParse(dayNotesSchema, second.notes).success, true);
	assert.deepEqual(setWidgetValue(second, '2026-11-06', 'note', '').notes, {
		'2026-11-06': '',
		'2026-11-07': 'Tomorrow'
	});
	assert.deepEqual(first.notes, { '2026-11-06': text });
});

test('note schema accepts valid empty strings and rejects malformed data or bad dates', () => {
	for (const raw of [null, '{', '[]', 'null', '1'])
		assert.equal(v.safeParse(dayNotesSchema, raw).success, false);
	assert.equal(
		v.safeParse(dayNotesSchema, { '2026-11-07': '', '2026-11-08': '  ' }).success,
		true
	);
	assert.equal(v.safeParse(dayNotesSchema, { '2026-02-30': 'Invalid' }).success, false);
	assert.equal(v.safeParse(dayNotesSchema, { '2026-11-06': 12 }).success, false);
});

test('Note pin settings merge independently of empty attached notes', () => {
	const store = openCalendar(':memory:');
	try {
		store.update((data) => ({
			...data,
			layout: setWidgetSettings(data.layout, 'note', { visibility: 'available' })
		}));
		store.update((data) => setWidgetValue(data, '2026-11-15', 'note', ''));
		assert.equal(store.read().layout.widgets.note.visibility, 'available');
		assert.deepEqual(store.read().notes, { '2026-11-15': '' });
		store.update((data) => ({
			...data,
			layout: setWidgetSettings(data.layout, 'note', { visibility: 'pinned' })
		}));
		assert.equal(store.read().layout.widgets.note.visibility, 'pinned');
		assert.deepEqual(store.read().notes, { '2026-11-15': '' });
	} finally {
		store.db.close();
	}
});
