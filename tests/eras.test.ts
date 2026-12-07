import { expect, test } from 'bun:test';
import { eraWidgetStats, formatEraCellValue, formatEraMonthSum } from '../src/lib/eras';

test('formatEraCellValue formats linked hours with at most one decimal', () => {
	expect(formatEraCellValue('hours', 0)).toBe('0');
	expect(formatEraCellValue('hours', 30)).toBe('0.5');
	expect(formatEraCellValue('hours', 35)).toBe('0.6');
	expect(formatEraCellValue('hours', 60)).toBe('1');
	expect(formatEraCellValue('hours', 90)).toBe('1.5');
	expect(formatEraCellValue('hours', 95)).toBe('1.6');
	expect(formatEraCellValue('hours', 1440)).toBe('24');

	// Hour-based widget sources store durations in minutes as well.
	expect(formatEraCellValue('sleep', 450)).toBe('7.5');
	expect(formatEraCellValue('phone', 135)).toBe('2.3');
	expect(formatEraCellValue('reading', 60)).toBe('1');
});

test('formatEraCellValue formats numeric, boolean, and missing values cleanly', () => {
	expect(formatEraCellValue('boolean', true)).toBe('On');
	expect(formatEraCellValue('boolean', false)).toBe('Off');
	expect(formatEraCellValue('number', 8)).toBe('8');
	expect(formatEraCellValue('number', -1.5)).toBe('-1.5');
	expect(formatEraCellValue('number', -0.02)).toBe('0');
	expect(formatEraCellValue('weight', 72.3333)).toBe('72.3');
	expect(formatEraCellValue('steps', 8200)).toBe('8.2K');
	expect(formatEraCellValue('github-commits', 12)).toBe('12');
	expect(formatEraCellValue('hours', undefined)).toBe('');
	expect(formatEraCellValue('none', 60)).toBe('');
});

test('formatEraMonthSum summarizes monthly linked values', () => {
	expect(formatEraMonthSum('hours', [60, 480, undefined])).toBe('9 hours');
	expect(formatEraMonthSum('hours', [60])).toBe('1 hour');
	expect(formatEraMonthSum('hours', [90])).toBe('1.5 hours');
	expect(formatEraMonthSum('hours', [undefined])).toBe('');
	expect(formatEraMonthSum('sleep', [450, 450])).toBe('15 hours');
	expect(formatEraMonthSum('number', [2, 6, 10])).toBe('18');
	expect(formatEraMonthSum('boolean', [true, false, true])).toBe('2 / 3');
	expect(formatEraMonthSum('steps', [8200, 1800])).toBe('10,000');
	expect(formatEraMonthSum('weight', [72, 73.8, 72.5, undefined])).toBe('Δ 1.8 kg');
	expect(formatEraMonthSum('weight', [72])).toBe('Δ 0 kg');
	expect(formatEraMonthSum('weight', [undefined])).toBe('');
	expect(formatEraMonthSum('github-commits', [1])).toBe('1 commit');
	expect(formatEraMonthSum('github-commits', [2, 3])).toBe('5 commits');
	expect(formatEraMonthSum('none', [1, 2])).toBe('');
});

test('eraWidgetStats computes overall totals and averages for widget-linked eras', () => {
	expect(
		eraWidgetStats('gym', [{ widgetValue: 60 }, { widgetValue: undefined }, { widgetValue: 90 }])
	).toEqual({
		kind: 'hours',
		total: 150,
		average: 75,
		min: 60,
		max: 90,
		count: 2,
		unit: undefined,
		omitTotal: false,
		omitAverage: false,
		omitMinMax: false,
		showDelta: false
	});
	expect(
		eraWidgetStats('weight', [
			{ widgetValue: 72 },
			{ widgetValue: 72.5, widgetValueInterpolated: true },
			{ widgetValue: 73 }
		])
	).toEqual({
		kind: 'number',
		total: 145,
		average: 72.5,
		min: 72,
		max: 73,
		count: 2,
		unit: 'kg',
		omitTotal: true,
		omitAverage: true,
		omitMinMax: false,
		showDelta: true
	});
	expect(eraWidgetStats('github-commits', [{ widgetValue: 2 }, { widgetValue: 4 }])).toEqual({
		kind: 'number',
		total: 6,
		average: 3,
		min: 2,
		max: 4,
		count: 2,
		unit: 'commits',
		omitTotal: false,
		omitAverage: false,
		omitMinMax: true,
		showDelta: false
	});
});
