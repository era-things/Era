import { expect, test } from 'bun:test';
import { emptyCalendar } from '../src/lib/calendar-records';
import {
	formatTrendRange,
	formatTrendSpan,
	formatTrendTick,
	formatTrendValue,
	trendScale,
	trendSeriesPlot,
	trendSources,
	timelineTrends
} from '../src/lib/timeline-trends';

test('trendSources assigns line/bar visuals and includes built-ins, uint measures, and number eras', () => {
	const sources = trendSources(
		[
			{ id: 'h', name: 'Hours', description: '', archived: false, linkedValue: 'hours' },
			{ id: 'n', name: 'Pages', description: '', archived: false, linkedValue: 'number', palette: 'rose' }
		],
		{
			definitions: [
				{ id: 'water', name: 'Water', type: 'uint', palette: 'blue' },
				{ id: 'mood', name: 'Active', type: 'boolean', palette: 'green' }
			],
			days: {}
		}
	);
	expect(sources.map((s) => [s.id, s.visual])).toEqual([
		['weight', 'line'],
		['steps', 'bar'],
		['nutrition', 'bar'],
		['sleep-score', 'line'],
		['measure-water', 'bar'],
		['era-n', 'line']
	]);
});

test('timelineTrends aggregates daily averages, min/max, automated overrides, nutrition Atwater parts, and ignores empty entries', () => {
	const data = {
		...emptyCalendar(),
		eras: [{ id: 'pages', name: 'Pages', description: '', archived: false, linkedValue: 'number' as const }],
		measures: {
			definitions: [{ id: 'water', name: 'Water', type: 'uint' as const, palette: 'blue' as const }],
			days: {
				'2026-11-16': { water: 6 },
				'2026-11-18': { water: 8 }
			}
		},
		eraDays: {
			'2026-11-16': { pages: { values: { number: 20 } } },
			'2026-11-17': { pages: { values: { number: 30 } } }
		},
		counters: {
			'2026-11-16': { weight: 72.0, steps: 0 },
			'2026-11-17': { weight: 73.0, steps: 8000 },
			'2026-11-18': { weight: null, steps: 10000 }
		},
		nutrition: {
			'2026-11-16': [],
			'2026-11-17': [{ id: 'a', name: 'Oats', quantity: 1, kcal: 400, protein: 15, fat: 8, carbs: 65 }],
			'2026-11-18': [
				{ id: 'b', name: 'Lunch', quantity: 2, kcal: 600, protein: 30, fat: 20, carbs: 70 },
				{ id: 'c', name: 'Drink', quantity: 1, kcal: 200, protein: 0, fat: 0, carbs: 0 }
			]
		},
		automated: {
			'2026-11-17': { weight: 72.5 }
		},
		sleep: {
			'2026-11-16': { start: null, end: null, duration: 480, metrics: { asleepMinutes: 460, awakeMinutes: 20, score: 88 } }
		}
	};

	const sources = trendSources(data.eras, data.measures);
	const result = timelineTrends(sources, data, '2026-11-16', '2026-11-29');
	expect(result.dates).toEqual(['2026-11-16', '2026-11-23']);

	const byId = new Map(result.series.map((s) => [s.source.id, s]));
	expect(byId.get('weight')?.bins[0]).toEqual({ count: 2, min: 72.0, max: 72.5, avg: 72.25 });
	expect(byId.get('steps')?.bins[0]).toEqual({ count: 2, min: 8000, max: 10000, avg: 9000 });
	// Day 17: 400 kcal (P:60, F:72, C:260 -> 392, U:8); Day 18: 1200+200=1400 kcal (P:240, F:360, C:560 -> 1160, U:40+200=240).
	const nutritionBin = byId.get('nutrition')?.bins[0];
	expect(nutritionBin?.count).toBe(2);
	expect(nutritionBin?.min).toBe(400);
	expect(nutritionBin?.max).toBe(1400);
	expect(nutritionBin?.avg).toBe(900);
	expect(nutritionBin?.parts?.map((p) => [p.key, p.avg, p.grams])).toEqual([
		['protein', 150, 37.5],
		['fat', 216, 24],
		['carbs', 410, 102.5],
		['undefined', 124, undefined]
	]);
	const nutritionPlot = trendSeriesPlot(
		byId.get('nutrition')!,
		result.dates,
		0,
		2,
		22,
		191,
		24,
		27,
		'2026-11-23'
	);
	const barParts = nutritionPlot.points[0].barParts!;
	expect(barParts).toHaveLength(4);
	expect(barParts.at(-1)!.y).toBeCloseTo(nutritionPlot.points[0].y, 6);
	expect(byId.get('sleep-score')?.bins[0]).toEqual({ count: 1, min: 88, max: 88, avg: 88 });
	expect(byId.get('measure-water')?.bins[0]).toEqual({ count: 2, min: 6, max: 8, avg: 7 });
	expect(byId.get('era-pages')?.bins[0]).toEqual({ count: 2, min: 20, max: 30, avg: 25 });

	const daily = timelineTrends(sources, data, '2026-11-17', '2026-11-19', 'day');
	const dailyById = new Map(daily.series.map((series) => [series.source.id, series]));
	expect(daily.dates).toEqual(['2026-11-17', '2026-11-18', '2026-11-19']);
	expect(dailyById.get('steps')?.bins.map((bin) => bin?.avg)).toEqual([8000, 10000, undefined]);
	expect(dailyById.get('nutrition')?.bins.map((bin) => bin?.avg)).toEqual([400, 1400, undefined]);
	expect(dailyById.get('weight')?.bins[0]).toEqual({ count: 1, min: 72.5, max: 72.5, avg: 72.5 });
});

test('trendScale picks 4 compact ticks per track and scales to the visible week window', () => {
	const data = {
		...emptyCalendar(),
		counters: {
			'2026-11-02': { steps: 28000 }, // week 0 outlier outside window
			'2026-11-16': { weight: 71.8, steps: 3200 }, // week 2
			'2026-11-23': { weight: 73.4, steps: 9200 } // week 3
		},
		sleep: {
			'2026-11-16': { start: null, end: null, duration: 480, metrics: { asleepMinutes: 460, awakeMinutes: 20, score: 82 } },
			'2026-11-23': { start: null, end: null, duration: 480, metrics: { asleepMinutes: 460, awakeMinutes: 20, score: 94 } }
		}
	};
	const sources = trendSources([], data.measures).filter((s) =>
		['weight', 'steps', 'sleep-score'].includes(s.id)
	);
	const { series } = timelineTrends(sources, data, '2026-11-02', '2026-11-29');
	const byId = new Map(series.map((s) => [s.source.id, s]));

	expect(trendScale(byId.get('weight')!, 22, 191, 2, 4).ticks).toEqual([76, 74, 72, 70]);
	// Visible window [2, 4) ignores week 0's 28k spike so steps scale tightly to 0..15k.
	expect(trendScale(byId.get('steps')!, 22, 191, 2, 4).ticks).toEqual([15000, 10000, 5000, 0]);
	expect(trendScale(byId.get('sleep-score')!, 22, 191, 2, 4).ticks).toEqual([94, 90, 86, 82]);

	const narrowWeight = timelineTrends(
		[sources[0]],
		{
			...emptyCalendar(),
			counters: {
				'2026-11-16': { weight: 54.9 },
				'2026-11-23': { weight: 56.1 }
			}
		},
		'2026-11-16',
		'2026-11-29'
	).series[0];
	expect(trendScale(narrowWeight, 22, 191).ticks).toEqual([59, 57, 55, 53]);

	const wideWeight = timelineTrends(
		[sources[0]],
		{
			...emptyCalendar(),
			counters: {
				'2026-11-16': { weight: 54.9 },
				'2026-11-23': { weight: 62.0 }
			}
		},
		'2026-11-16',
		'2026-11-29'
	).series[0];
	expect(trendScale(wideWeight, 22, 191).ticks).toEqual([63, 60, 57, 54]);

	const wideSleep = timelineTrends(
		[sources[2]],
		{
			...emptyCalendar(),
			sleep: {
				'2026-11-16': { start: null, end: null, duration: 480, metrics: { asleepMinutes: 460, awakeMinutes: 20, score: 62 } },
				'2026-11-23': { start: null, end: null, duration: 480, metrics: { asleepMinutes: 460, awakeMinutes: 20, score: 99 } }
			}
		},
		'2026-11-16',
		'2026-11-29'
	).series[0];
	expect(trendScale(wideSleep, 22, 191).ticks).toEqual([100, 85, 70, 55]);
});

test('weight interpolates continuously across multi-month gaps while dashed line series split gaps', () => {
	const data = {
		...emptyCalendar(),
		counters: {
			'2026-08-03': { weight: 76.0 }, // week 0
			'2026-11-02': { weight: 70.0 }  // week 13 (~3 months later)
		},
		sleep: {
			'2026-08-03': { start: null, end: null, duration: 480, metrics: { asleepMinutes: 460, awakeMinutes: 20, score: 80 } },
			'2026-08-10': { start: null, end: null, duration: 480, metrics: { asleepMinutes: 460, awakeMinutes: 20, score: 84 } },
			'2026-08-24': { start: null, end: null, duration: 480, metrics: { asleepMinutes: 460, awakeMinutes: 20, score: 90 } }
		}
	};
	const allSources = trendSources([], data.measures);
	const weightSource = allSources.find((s) => s.id === 'weight')!;
	const sleepSource = allSources.find((s) => s.id === 'sleep-score')!;

	const weightTrends = timelineTrends([weightSource], data, '2026-08-03', '2026-11-15');
	// Window [2, 10) sits completely inside the 3-month gap between week 0 and week 13.
	const weightPlot = trendSeriesPlot(
		weightTrends.series[0],
		weightTrends.dates,
		2,
		10,
		22,
		191,
		24,
		27,
		'2026-11-09'
	);
	expect(weightPlot.points).toHaveLength(0);
	expect(weightPlot.segments).toHaveLength(1);
	expect(weightPlot.segments[0].dashed).toBe(false);
	expect(weightPlot.segments[0].areaD).toContain('Z');
	// Scale uses the visible [7, 13) interpolated segment (~72.77 down to ~70.46).
	const subPlot = trendSeriesPlot(
		weightTrends.series[0],
		weightTrends.dates,
		7,
		13,
		22,
		191,
		24,
		27,
		'2026-11-09'
	);
	expect(subPlot.scale.ticks).toEqual([75, 73, 71, 69]);
	expect(weightPlot.scale.ticks).toEqual([76, 74, 72, 70]);
	expect(weightPlot.pointAt(6)).toMatchObject({
		interpolated: true,
		stat: { count: 0 }
	});
	expect(weightPlot.pointAt(6)!.stat.avg).toBeCloseTo(76 - (6 * 6) / 13, 5);
	expect(weightPlot.pointAt(14)).toBeUndefined();

	const sleepTrends = timelineTrends([sleepSource], data, '2026-08-03', '2026-08-30');
	const sleepPlot = trendSeriesPlot(
		sleepTrends.series[0],
		sleepTrends.dates,
		0,
		4,
		18,
		66,
		24,
		27,
		'2026-08-24'
	);
	expect(sleepPlot.segments).toHaveLength(2);
	expect(sleepPlot.segments[0].dashed).toBe(false);
	expect(sleepPlot.segments[1].dashed).toBe(true);
	expect(sleepPlot.segments[1].areaD).toBe('');
	expect(sleepPlot.pointAt(2)).toBeUndefined();
});

test('formatting helpers format ticks, values, and ranges cleanly', () => {
	expect(formatTrendTick(0)).toBe('0');
	expect(formatTrendTick(2500)).toBe('2.5k');
	expect(formatTrendTick(15000)).toBe('15k');
	expect(formatTrendTick(72.5)).toBe('72.5');
	expect(formatTrendValue(72.46, 1, 'kg')).toBe('72.5 kg');
	expect(formatTrendValue(88, 0, '%')).toBe('88%');
	expect(formatTrendRange({ count: 1, min: 72, max: 72, avg: 72 }, 1, 'kg')).toBe('1d');
	expect(formatTrendSpan({ count: 1, min: 72, max: 72, avg: 72 }, 1)).toBeUndefined();
	expect(formatTrendSpan({ count: 2, min: 72.01, max: 72.02, avg: 72.015 }, 1)).toBeUndefined();
	expect(formatTrendSpan({ count: 5, min: 71.8, max: 72.6, avg: 72.2 }, 1)).toBe('71.8–72.6');
	expect(formatTrendRange({ count: 5, min: 71.8, max: 72.6, avg: 72.2 }, 1, 'kg')).toBe('71.8–72.6 kg · 5d');
});
