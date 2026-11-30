import { test, expect } from 'bun:test';
import * as v from 'valibot';
import { validTime } from '../src/lib/duration';
import { TIME_WIDGETS } from '../src/lib/widgets';
import { attachWidget, isAttached, setWidgetValue, widgetMapSchema } from '../src/lib/widget-data';
import { emptyCalendar } from '../src/lib/calendar-records';
import { openCalendar } from '../src/lib/server/database';

const timeDaysSchema = widgetMapSchema(TIME_WIDGETS);

test('daily durations accept whole minutes from zero through 24 hours', () => {
	for (const value of [0, 1, 59, 60, 1439, 1440]) expect(validTime(value)).toBe(true);
	for (const value of [-1, 1441, 0.5, NaN, Infinity, '60', undefined, null])
		expect(validTime(value)).toBe(false);
	expect(
		v.safeParse(timeDaysSchema, { '2026-11-17': { phone: 0, gym: null, reading: 1440 } }).success
	).toBe(true);
	for (const bad of [
		{ '2026-11-17': { movie: 1.5 } },
		{ '2026-11-17': { steam: -1 } },
		{ '2026-11-17': { extra: 4 } },
		{ '2026-02-30': { phone: 60 } }
	])
		expect(v.safeParse(timeDaysSchema, bad).success).toBe(false);
});

test('all activities store independently, preserve cleared attachments, and survive storage', () => {
	const store = openCalendar(':memory:');
	try {
		let next = emptyCalendar();
		for (const [index, { id }] of TIME_WIDGETS.entries()) {
			next = attachWidget(next, '2026-11-17', id);
			expect(next.time['2026-11-17'][id]).toBe(0);
			next = setWidgetValue(next, '2026-11-17', id, (index + 1) * 65);
		}
		next = setWidgetValue(next, '2026-11-18', 'phone', 1440);
		next = setWidgetValue(next, '2026-11-17', 'gym', null);
		expect(isAttached(next, '2026-11-17', 'gym')).toBe(true);
		expect(isAttached(next, '2026-11-18', 'gym')).toBe(false);
		store.update(() => next);
		expect(store.read()).toEqual(next);
		const invalid = structuredClone(next);
		invalid.time['2026-11-17'].phone = 1441;
		expect(() => store.update(() => invalid)).toThrow('Invalid calendar data');
		expect(store.read()).toEqual(next);
		expect(setWidgetValue(next, '2026-11-17', 'phone', 0.5)).toBe(next);
	} finally {
		store.db.close();
	}
});

test('edits to different daily activities preserve both values', () => {
	const store = openCalendar(':memory:');
	try {
		store.update((data) => setWidgetValue(data, '2026-11-17', 'phone', 120));
		store.update((data) => setWidgetValue(data, '2026-11-17', 'steam', 90));
		expect(store.read().time['2026-11-17']).toEqual({ phone: 120, steam: 90 });
	} finally {
		store.db.close();
	}
});
