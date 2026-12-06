import { expect, test } from 'bun:test';
import {
	BACKDROP_COLOR_PATTERNS,
	BACKDROP_COLOR_PERIODS,
	backdropCellColor,
	backdropColorEffects,
	backdropColorModes,
	backdropColorPeriods
} from '../src/lib/backdrop-color';
import { addDays } from '../src/lib/calendar';

test('backdrop patterns are stable by date and keep the base color at zero strength', () => {
	const color = '#91b5d9';
	const date = '2026-12-06';
	for (const mode of backdropColorModes) {
		for (const period of backdropColorPeriods) {
			const shades = backdropColorEffects.map((effect) => {
				const settings = { mode, period, effect, variation: 1 };
				const shaded = backdropCellColor(color, date, settings);
				expect(backdropCellColor(color, date, settings)).toBe(shaded);
				expect(backdropCellColor(color, date, { ...settings, variation: 0 })).toBe(color);
				return shaded;
			});
			expect(new Set(shades).size).toBe(3);
		}
	}
});

test('both patterns use one shade per period and change at calendar boundaries', () => {
	const periods = [
		['week', '2026-12-28', '2027-01-03', '2027-01-04'],
		['month', '2026-01-01', '2026-01-31', '2026-02-01'],
		['year', '2024-02-29', '2024-12-31', '2025-01-01']
	] as const;

	for (const [period, first, last, next] of periods) {
		const settings = { period, effect: 'lightness', variation: 1 } as const;
		const random = backdropCellColor('#91b5d9', first, { ...settings, mode: 'random' });
		const perlin = backdropCellColor('#91b5d9', first, { ...settings, mode: 'perlin' });
		expect(random).not.toBe(perlin);
		for (const mode of backdropColorModes) {
			const options = { ...settings, mode };
			const shade = backdropCellColor('#91b5d9', first, options);
			expect(backdropCellColor('#91b5d9', last, options)).toBe(shade);
			expect(backdropCellColor('#91b5d9', next, options)).not.toBe(shade);
		}
	}
});

test('Perlin noise changes more gradually than random noise between adjacent week and weekday cells', () => {
	const start = '2026-01-05';
	const sample = BACKDROP_COLOR_PERIODS.day.sample;
	for (const step of [1, 7]) {
		const meanNeighborChange = ({ noise }: (typeof BACKDROP_COLOR_PATTERNS)['random']) => {
			let total = 0;
			for (let week = 0; week < 16; week++) {
				for (let weekday = 0; weekday < 6; weekday++) {
					const day = addDays(start, week * 7 + weekday);
					total += Math.abs(noise(sample(day)) - noise(sample(addDays(day, step))));
				}
			}
			return total / (16 * 6);
		};
		expect(meanNeighborChange(BACKDROP_COLOR_PATTERNS.perlin)).toBeLessThan(
			meanNeighborChange(BACKDROP_COLOR_PATTERNS.random)
		);
	}
});
