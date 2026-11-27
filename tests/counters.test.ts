import { test, expect } from 'bun:test';
import * as v from 'valibot';
import { widgetMapSchema } from '../src/lib/widget-data';
import { WIDGETS, validCounterValue } from '../src/lib/widgets';

const counterDaysSchema = widgetMapSchema(WIDGETS.filter((widget) => widget.kind === 'counter'));

test('weight accepts decimals while steps require non-negative safe whole numbers', () => {
	for (const value of [-1, Infinity, NaN, '72', null, true, Number.MAX_SAFE_INTEGER + 1]) {
		expect(validCounterValue('weight', value)).toBe(false);
		expect(validCounterValue('steps', value)).toBe(false);
	}
	expect(validCounterValue('weight', 72.65)).toBe(true);
	expect(validCounterValue('steps', 72.65)).toBe(false);
	expect(validCounterValue('steps', 0)).toBe(true);
});

test('counter schema accepts empty attached counters and rejects invalid dates and values', () => {
	expect(
		v.safeParse(counterDaysSchema, { '2026-11-16': { steps: 0, weight: null } }).success
	).toBe(true);
	for (const bad of [
		{ '2026-02-30': { weight: 72 } },
		{ '2026-11-15': { weight: 72.65, steps: 1.5 } },
		{ '2026-11-15': { weight: 72.65, unknown: 4 } },
		{ '2026-11-17': { weight: -1 } }
	])
		expect(v.safeParse(counterDaysSchema, bad).success).toBe(false);
});
