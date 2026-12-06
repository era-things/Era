import type { DateKey } from './calendar';
import { paletteFor, type MeasuresState } from './measures';
import {
	ATWATER_KCAL_PER_GRAM,
	NUTRIENTS,
	nutritionCalorieBreakdown,
	type FoodItem,
	type NutritionCalorieBreakdown
} from './nutrition';
import { timelinePeriods, type TimelinePeriod } from './timeline-period';
import { widgetValue } from './widget-data';
import { widgetFor, type WidgetData } from './widgets';

export const TIMELINE_TRENDS_KEY = 'era:timeline-trends';
export const DEFAULT_TREND_IDS = ['weight', 'steps', 'nutrition'] as const;

export type TrendSourceGroup = 'metric' | 'measure';
export type TrendVisual = 'line' | 'bar';
export type TrendGapMode = 'none' | 'dashed' | 'interpolate';

export type TrendDataInput = Pick<WidgetData, 'counters' | 'nutrition' | 'sleep' | 'automated'> & {
	measures: MeasuresState;
};

export type TrendPartDefinition = {
	key: string;
	label: string;
	color: string;
	fill?: string;
	kcalPerGram?: number;
};

export type TrendSource = {
	id: string;
	name: string;
	group: TrendSourceGroup;
	visual: TrendVisual;
	gapMode: TrendGapMode;
	color: string;
	unit: string;
	decimals: number;
	zeroBaseline: boolean | 'auto';
	minSpan?: number;
	fixedMax?: number;
	parts?: readonly TrendPartDefinition[];
	readValues: (
		data: TrendDataInput,
		nutritionCache?: Map<DateKey, NutritionCalorieBreakdown>
	) => (day: DateKey) => number | undefined;
	partsForDay?: (
		data: TrendDataInput,
		day: DateKey,
		nutritionCache?: Map<DateKey, NutritionCalorieBreakdown>
	) => Record<string, number> | undefined;
};

export type TrendStatPart = {
	key: string;
	label: string;
	color: string;
	fill: string;
	avg: number;
	grams?: number;
};

export type TrendStat = {
	count: number;
	min: number;
	max: number;
	avg: number;
	parts?: TrendStatPart[];
};

export type TrendSeriesData = {
	source: TrendSource;
	bins: (TrendStat | undefined)[];
	min: number;
	max: number;
	loggedColumns: number[];
};

export type TrendScale = {
	min: number;
	max: number;
	ticks: number[];
	top: number;
	bottom: number;
	pixelsPerUnit: number;
};

export type TrendSegment = {
	d: string;
	areaD: string;
	dashed: boolean;
};

export type TrendBarPart = {
	key: string;
	label: string;
	color: string;
	fill: string;
	avg: number;
	grams?: number;
	y: number;
	height: number;
};

export type TrendPoint = {
	index: number;
	cx: number;
	y: number;
	yMin: number;
	yMax: number;
	stat: TrendStat;
	barParts?: TrendBarPart[];
	current: boolean;
	interpolated?: boolean;
};

export type TrendSeriesPlot = {
	id: string;
	name: string;
	visual: TrendVisual;
	gapMode: TrendGapMode;
	color: string;
	unit: string;
	decimals: number;
	parts?: readonly TrendPartDefinition[];
	scale: TrendScale;
	segments: TrendSegment[];
	points: TrendPoint[];
	byColumn: Map<number, TrendPoint>;
	pointAt: (columnIndex: number) => TrendPoint | undefined;
};

const nutritionHasData = widgetFor('nutrition').hasData as (
	items: FoodItem[],
	context: { automated: boolean }
) => boolean;

function dayNutritionBreakdown(
	data: TrendDataInput,
	day: DateKey,
	cache?: Map<DateKey, NutritionCalorieBreakdown>
) {
	if (cache?.has(day)) return cache.get(day);
	const items = widgetValue(data, day, 'nutrition');
	const automated = data.automated[day]?.nutrition !== undefined;
	if (!items || !nutritionHasData(items, { automated })) return undefined;
	const breakdown = nutritionCalorieBreakdown(items);
	cache?.set(day, breakdown);
	return breakdown;
}

export const NUTRITION_STACK_PARTS: readonly TrendPartDefinition[] = [
	{
		key: 'protein',
		label: 'Protein',
		color: NUTRIENTS[1].color,
		fill: `color-mix(in srgb, ${NUTRIENTS[1].color} 74%, var(--paper))`,
		kcalPerGram: ATWATER_KCAL_PER_GRAM.protein
	},
	{
		key: 'fat',
		label: 'Fat',
		color: NUTRIENTS[2].color,
		fill: `color-mix(in srgb, ${NUTRIENTS[2].color} 74%, var(--paper))`,
		kcalPerGram: ATWATER_KCAL_PER_GRAM.fat
	},
	{
		key: 'carbs',
		label: 'Carbs',
		color: NUTRIENTS[3].color,
		fill: `color-mix(in srgb, ${NUTRIENTS[3].color} 74%, var(--paper))`,
		kcalPerGram: ATWATER_KCAL_PER_GRAM.carbs
	},
	{
		key: 'undefined',
		label: 'Undefined',
		color: 'color-mix(in srgb, var(--muted) 65%, var(--paper))',
		fill: 'color-mix(in srgb, var(--muted) 42%, var(--paper))'
	}
];

const BUILT_IN_TRENDS: TrendSource[] = [
	{
		id: 'weight',
		name: 'Weight',
		group: 'metric',
		visual: 'line',
		gapMode: 'interpolate',
		color: paletteFor('teal').bright,
		unit: 'kg',
		decimals: 1,
		zeroBaseline: false,
		minSpan: 5,
		readValues: (data) => (day) => {
			const value = widgetValue(data, day, 'weight');
			return value !== null && value !== undefined ? value : undefined;
		}
	},
	{
		id: 'steps',
		name: 'Steps',
		group: 'metric',
		visual: 'bar',
		gapMode: 'none',
		color: paletteFor('blue').bright,
		unit: '',
		decimals: 0,
		zeroBaseline: true,
		readValues: (data) => (day) => {
			const value = widgetValue(data, day, 'steps');
			return value !== null && value !== undefined && value > 0 ? value : undefined;
		}
	},
	{
		id: 'nutrition',
		name: 'Nutrition',
		group: 'metric',
		visual: 'bar',
		gapMode: 'none',
		color: paletteFor('amber').bright,
		unit: 'kcal',
		decimals: 0,
		zeroBaseline: true,
		parts: NUTRITION_STACK_PARTS,
		readValues: (data, cache) => (day) => dayNutritionBreakdown(data, day, cache)?.kcal,
		partsForDay: (data, day, cache) => dayNutritionBreakdown(data, day, cache)
	},
	{
		id: 'sleep-score',
		name: 'Sleep score',
		group: 'metric',
		visual: 'line',
		gapMode: 'dashed',
		color: paletteFor('violet').bright,
		unit: '%',
		decimals: 0,
		zeroBaseline: 'auto',
		fixedMax: 100,
		readValues: (data) => (day) => widgetValue(data, day, 'sleep')?.metrics?.score
	}
];

export function trendSources(measures: MeasuresState): TrendSource[] {
	const customMeasures: TrendSource[] = measures.definitions
		.filter((measure) => measure.type === 'uint')
		.map((measure) => ({
			id: 'measure-' + measure.id,
			name: measure.name,
			group: 'measure',
			visual: 'bar',
			gapMode: 'none',
			color: paletteFor(measure.palette).bright,
			unit: '',
			decimals: 1,
			zeroBaseline: true,
			readValues: (data) => (day) => {
				const value = data.measures.days[day]?.[measure.id];
				return typeof value === 'number' ? value : undefined;
			}
		}));

	return [...BUILT_IN_TRENDS, ...customMeasures];
}

export function timelineTrendAvailability(
	sources: readonly TrendSource[],
	data: TrendDataInput,
	first: DateKey,
	last: DateKey
): TrendSource[] {
	const loggedDates: DateKey[] = [];
	const seen = new Set<DateKey>();
	for (const map of [
		data.counters,
		data.nutrition,
		data.sleep,
		data.automated,
		data.measures.days
	]) {
		for (const date of Object.keys(map)) {
			if (date >= first && date <= last && !seen.has(date)) {
				seen.add(date);
				loggedDates.push(date);
			}
		}
	}
	if (!loggedDates.length) return [];
	const nutritionCache = new Map<DateKey, NutritionCalorieBreakdown>();
	const available: TrendSource[] = [];
	for (const source of sources) {
		const readValue = source.readValues(data, nutritionCache);
		for (let i = 0; i < loggedDates.length; i++) {
			const value = readValue(loggedDates[i]);
			if (value !== undefined && Number.isFinite(value) && value !== 0) {
				available.push(source);
				break;
			}
		}
	}
	return available;
}

export function timelineTrends(
	sources: readonly TrendSource[],
	data: TrendDataInput,
	first: DateKey,
	last: DateKey,
	period: TimelinePeriod = 'week',
	periods = timelinePeriods(first, last, period)
) {
	const { dates, indexOf } = periods;
	const loggedDates = new Set<DateKey>();
	for (const map of [
		data.counters,
		data.nutrition,
		data.sleep,
		data.automated,
		data.measures.days
	]) {
		for (const date of Object.keys(map)) {
			if (date >= first && date <= last) loggedDates.add(date);
		}
	}

	const nutritionCache = new Map<DateKey, NutritionCalorieBreakdown>();
	const accumulators = sources.map((source) => ({
		source,
		readValue: source.readValues(data, nutritionCache),
		bins: new Array<
			| {
					sum: number;
					count: number;
					min: number;
					max: number;
					partSums?: Record<string, number>;
			  }
			| undefined
		>(dates.length),
		min: Infinity,
		max: -Infinity
	}));

	for (const date of loggedDates) {
		const column = indexOf(date);
		for (const item of accumulators) {
			const value = item.readValue(date);
			if (value === undefined || !Number.isFinite(value)) continue;
			const dayParts = item.source.partsForDay?.(data, date, nutritionCache);
			item.min = Math.min(item.min, value);
			item.max = Math.max(item.max, value);
			let current = item.bins[column];
			if (current) {
				current.sum += value;
				current.count += 1;
				current.min = Math.min(current.min, value);
				current.max = Math.max(current.max, value);
			} else {
				current = {
					sum: value,
					count: 1,
					min: value,
					max: value,
					...(item.source.parts ? { partSums: {} } : {})
				};
				item.bins[column] = current;
			}
			if (dayParts && current.partSums && item.source.parts) {
				for (const part of item.source.parts) {
					current.partSums[part.key] = (current.partSums[part.key] ?? 0) + (dayParts[part.key] ?? 0);
				}
			}
		}
	}

	const series: TrendSeriesData[] = [];
	for (const item of accumulators) {
		if (!Number.isFinite(item.min) || (item.min === 0 && item.max === 0)) continue;
		const bins: (TrendStat | undefined)[] = new Array(dates.length);
		const loggedColumns: number[] = [];
		for (let i = 0; i < dates.length; i++) {
			const bin = item.bins[i];
			if (!bin) continue;
			const parts =
				item.source.parts && bin.partSums
					? item.source.parts.map((part) => {
							const avg = (bin.partSums![part.key] ?? 0) / bin.count;
							return {
								key: part.key,
								label: part.label,
								color: part.color,
								fill: part.fill ?? `color-mix(in srgb, ${part.color} 72%, var(--paper))`,
								avg,
								...(part.kcalPerGram ? { grams: avg / part.kcalPerGram } : {})
							};
						})
					: undefined;
			bins[i] = {
				count: bin.count,
				min: bin.min,
				max: bin.max,
				avg: bin.sum / bin.count,
				...(parts ? { parts } : {})
			};
			loggedColumns.push(i);
		}
		series.push({ source: item.source, bins, min: item.min, max: item.max, loggedColumns });
	}

	return { dates, series };
}

export type TimelineTrendsData = ReturnType<typeof timelineTrends>;

function roundClean(value: number) {
	if (Math.abs(value) < 1e-12) return 0;
	return Number(value.toPrecision(12));
}

function interpolatedStat(
	series: TrendSeriesData,
	columnIndex: number
): { stat: TrendStat; interpolated: boolean } | undefined {
	const exact = series.bins[columnIndex];
	if (exact) return { stat: exact, interpolated: false };
	if (series.source.gapMode !== 'interpolate') return undefined;
	const { loggedColumns, bins } = series;
	if (loggedColumns.length < 2) return undefined;
	if (columnIndex < loggedColumns[0] || columnIndex > loggedColumns[loggedColumns.length - 1]) return undefined;

	let lo = 0;
	let hi = loggedColumns.length - 1;
	while (lo + 1 < hi) {
		const mid = (lo + hi) >> 1;
		if (loggedColumns[mid] < columnIndex) lo = mid;
		else hi = mid;
	}
	const w0 = loggedColumns[lo];
	const w1 = loggedColumns[hi];
	if (w0 >= columnIndex || w1 <= columnIndex) return undefined;
	const avg0 = bins[w0]!.avg;
	const avg1 = bins[w1]!.avg;
	const avg = avg0 + ((avg1 - avg0) * (columnIndex - w0)) / (w1 - w0);
	return { stat: { count: 0, min: avg, max: avg, avg }, interpolated: true };
}

export function trendScale(
	series: TrendSeriesData,
	top: number,
	bottom: number,
	rangeStart = 0,
	rangeEnd = series.bins.length
): TrendScale {
	const { source, loggedColumns, bins } = series;
	let min = Infinity;
	let max = -Infinity;
	for (const columnIndex of loggedColumns) {
		if (columnIndex < rangeStart || columnIndex >= rangeEnd) continue;
		const bin = bins[columnIndex]!;
		const low = source.visual === 'line' ? bin.min : bin.avg;
		const high = source.visual === 'line' ? bin.max : bin.avg;
		min = Math.min(min, low);
		max = Math.max(max, high);
	}
	if (source.gapMode === 'interpolate' && rangeEnd > rangeStart) {
		for (const edge of [rangeStart, rangeEnd - 1]) {
			const edgeStat = interpolatedStat(series, edge);
			if (edgeStat) {
				min = Math.min(min, edgeStat.stat.min);
				max = Math.max(max, edgeStat.stat.max);
			}
		}
	}
	if (!Number.isFinite(min)) {
		min = series.min;
		max = series.max;
	}

	if (source.fixedMax === 100 && min >= 0 && max <= 100 && min < 50) {
		return {
			min: 0,
			max: 100,
			ticks: [100, 75, 50, 25, 0],
			top,
			bottom,
			pixelsPerUnit: (bottom - top) / 100
		};
	}

	const zeroBaseline =
		source.zeroBaseline === 'auto'
			? min >= 0 && (max === 0 || (max - min) / max >= 0.45)
			: source.zeroBaseline;

	let rawMin = zeroBaseline ? Math.min(0, min) : min;
	let rawMax = zeroBaseline ? Math.max(0, max) : max;

	if (rawMin === rawMax) {
		if (zeroBaseline && rawMin === 0) {
			rawMax = 3;
		} else if (zeroBaseline) {
			rawMin = 0;
		} else {
			const pad =
				source.decimals === 0
					? Math.max(2, Math.round(Math.abs(rawMax) * 0.02))
					: Math.max(0.5, Math.abs(rawMax) * 0.02);
			rawMin -= pad;
			rawMax = source.fixedMax !== undefined ? Math.min(source.fixedMax, rawMax + pad) : rawMax + pad;
		}
	}

	const intervals = 3;
	const minSpan = !zeroBaseline ? source.minSpan : undefined;
	if (minSpan !== undefined && rawMax - rawMin <= minSpan) {
		const mid = (rawMin + rawMax) / 2;
		const minStep = minSpan / intervals;
		let mag = 10 ** Math.floor(Math.log10(Math.max(minStep, 1e-6)));
		for (let pass = 0; pass < 3; pass++) {
			const multipliers =
				mag >= 10
					? [1, 1.5, 2, 2.5, 5, 7.5, 10]
					: mag >= 1
						? [1, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10]
						: [1, 2, 5, 10];
			for (const mult of multipliers) {
				const candidate = roundClean(mult * mag);
				if (source.decimals === 0 && !Number.isInteger(candidate)) continue;
				const totalSpan = roundClean(intervals * candidate);
				if (totalSpan <= minSpan) continue;
				const candidateMin = Math.round(mid - totalSpan / 2);
				const candidateMax = roundClean(candidateMin + totalSpan);
				if (candidateMin <= rawMin + 1e-9 && candidateMax >= rawMax - 1e-9) {
					const ticks = [3, 2, 1, 0].map((index) => roundClean(candidateMin + index * candidate));
					return {
						min: candidateMin,
						max: candidateMax,
						ticks,
						top,
						bottom,
						pixelsPerUnit: (bottom - top) / Math.max(1e-9, candidateMax - candidateMin)
					};
				}
			}
			mag *= 10;
		}
	}

	const rawStep = (rawMax - rawMin) / intervals;
	let mag = 10 ** Math.floor(Math.log10(rawStep));
	let step = mag;
	let scaleMin = rawMin;
	const tightMin =
		rawMax - rawMin <= 1.5 && source.decimals > 0
			? roundClean(Math.floor(rawMin * 2) / 2)
			: Math.floor(rawMin);

	outer: for (let pass = 0; pass < 3; pass++) {
		const multipliers =
			mag >= 10
				? [1, 1.5, 2, 2.5, 5, 7.5, 10]
				: !zeroBaseline && mag >= 1
					? [1, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10]
					: [1, 2, 5, 10];
		for (const mult of multipliers) {
			const candidate = roundClean(mult * mag);
			if (source.decimals === 0 && !Number.isInteger(candidate)) continue;
			let candidateMin =
				zeroBaseline && rawMin >= 0
					? 0
					: !zeroBaseline && candidate >= 1
						? tightMin
						: roundClean(Math.floor(rawMin / candidate) * candidate);
			let candidateMax = roundClean(candidateMin + intervals * candidate);
			if (source.fixedMax !== undefined && candidateMax > source.fixedMax) {
				candidateMax = source.fixedMax;
				candidateMin = roundClean(candidateMax - intervals * candidate);
				if (zeroBaseline && rawMin >= 0 && candidateMin < 0) continue;
				if (candidateMin > rawMin + 1e-9) continue;
			}
			if (candidateMax >= rawMax - 1e-9) {
				step = candidate;
				scaleMin = candidateMin;
				break outer;
			}
		}
		mag *= 10;
	}

	const ticks = [3, 2, 1, 0].map((index) => roundClean(scaleMin + index * step));
	const scaleMax = ticks[0];
	const finalMin = ticks[ticks.length - 1];
	const pixelsPerUnit = (bottom - top) / Math.max(1e-9, scaleMax - finalMin);
	return { min: finalMin, max: scaleMax, ticks, top, bottom, pixelsPerUnit };
}

function pointForColumn(
	columnIndex: number,
	stat: TrendStat,
	scale: TrendScale,
	cell: number,
	pitch: number,
	current: boolean
): TrendPoint {
	const yFor = (val: number) => roundClean(scale.bottom - (val - scale.min) * scale.pixelsPerUnit);
	let barParts: TrendBarPart[] | undefined;
	if (stat.parts) {
		let y = scale.bottom;
		barParts = [];
		for (const part of stat.parts) {
			if (part.avg <= 0) continue;
			const height = part.avg * scale.pixelsPerUnit;
			y -= height;
			barParts.push({
				key: part.key,
				label: part.label,
				color: part.color,
				fill: part.fill,
				avg: part.avg,
				...(part.grams !== undefined ? { grams: part.grams } : {}),
				y: roundClean(y),
				height: roundClean(height)
			});
		}
	}
	return {
		index: columnIndex,
		cx: columnIndex * pitch + cell / 2,
		y: yFor(stat.avg),
		yMin: yFor(stat.min),
		yMax: yFor(stat.max),
		stat,
		...(barParts ? { barParts } : {}),
		current
	};
}

export function trendSeriesPlot(
	series: TrendSeriesData,
	dates: readonly DateKey[],
	start: number,
	end: number,
	top: number,
	bottom: number,
	cell: number,
	pitch: number,
	currentPeriod: DateKey,
	scaleStart = start,
	scaleEnd = end,
	scale = trendScale(series, top, bottom, scaleStart, scaleEnd)
): TrendSeriesPlot {
	const { loggedColumns, bins, source } = series;

	let firstPos = loggedColumns.findIndex((index) => index >= start);
	if (firstPos === -1) firstPos = loggedColumns.length;
	const fromPos = source.visual === 'line' ? Math.max(0, firstPos - 1) : firstPos;

	let lastPos = loggedColumns.length - 1;
	while (lastPos >= 0 && loggedColumns[lastPos] >= end) lastPos--;
	const toPos = source.visual === 'line' ? Math.min(loggedColumns.length - 1, lastPos + 1) : lastPos;

	const points: TrendPoint[] = [];
	const byColumn = new Map<number, TrendPoint>();
	const segments: TrendSegment[] = [];

	let prevPoint: TrendPoint | undefined;
	let runPoints: TrendPoint[] = [];
	let currentDashed: boolean | undefined;

	const flushSegment = () => {
		if (runPoints.length >= 2 && currentDashed !== undefined) {
			const d = runPoints.map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt.cx} ${pt.y}`).join(' ');
			const firstPt = runPoints[0];
			const lastPt = runPoints[runPoints.length - 1];
			const areaD = currentDashed ? '' : `${d} L${lastPt.cx} ${bottom} L${firstPt.cx} ${bottom} Z`;
			segments.push({ d, areaD, dashed: currentDashed });
		}
		runPoints = [];
		currentDashed = undefined;
	};

	for (let pos = fromPos; pos <= toPos; pos++) {
		const columnIndex = loggedColumns[pos];
		const stat = bins[columnIndex]!;
		const current = dates[columnIndex] === currentPeriod;
		const point = pointForColumn(columnIndex, stat, scale, cell, pitch, current);
		if (columnIndex >= start && columnIndex < end) {
			points.push(point);
			byColumn.set(columnIndex, point);
		}
		if (source.visual === 'line') {
			if (prevPoint) {
				const dashed =
					source.gapMode === 'interpolate'
						? false
						: columnIndex - prevPoint.index > 1 || current;
				if (currentDashed !== dashed) {
					flushSegment();
					currentDashed = dashed;
					runPoints = [prevPoint, point];
				} else {
					runPoints.push(point);
				}
			}
			prevPoint = point;
		}
	}
	flushSegment();

	function pointAt(columnIndex: number): TrendPoint | undefined {
		const exact = byColumn.get(columnIndex);
		if (exact) return exact;
		if (columnIndex < 0 || columnIndex >= dates.length) return undefined;
		const found = interpolatedStat(series, columnIndex);
		if (!found) return undefined;
		return {
			...pointForColumn(columnIndex, found.stat, scale, cell, pitch, dates[columnIndex] === currentPeriod),
			interpolated: found.interpolated
		};
	}

	return {
		id: source.id,
		name: source.name,
		visual: source.visual,
		gapMode: source.gapMode,
		color: source.color,
		unit: source.unit,
		decimals: source.decimals,
		...(source.parts ? { parts: source.parts } : {}),
		scale,
		segments,
		points,
		byColumn,
		pointAt
	};
}

export function formatTrendTick(value: number): string {
	const abs = Math.abs(value);
	if (abs >= 1000) {
		const scaled = roundClean(value / 1000);
		if (Number.isInteger(scaled) || Number.isInteger(roundClean(scaled * 10))) {
			return `${scaled}k`;
		}
		return String(Math.round(value));
	}
	return String(roundClean(value));
}

export function formatTrendValue(value: number, decimals: number, unit: string): string {
	const formatted = new Intl.NumberFormat('en-US', {
		maximumFractionDigits: decimals
	}).format(value);
	if (!unit) return formatted;
	return unit === '%' ? `${formatted}%` : `${formatted} ${unit}`;
}

export function formatTrendSpan(stat: TrendStat, decimals: number): string | undefined {
	if (stat.count <= 1 || stat.min === stat.max) return undefined;
	const format = new Intl.NumberFormat('en-US', { maximumFractionDigits: decimals });
	const min = format.format(stat.min);
	const max = format.format(stat.max);
	return min === max ? undefined : `${min}–${max}`;
}

export function formatTrendRange(stat: TrendStat, decimals: number, unit: string): string {
	const span = formatTrendSpan(stat, decimals);
	if (!span) return `${stat.count}d`;
	const suffix = unit ? (unit === '%' ? '%' : ` ${unit}`) : '';
	return `${span}${suffix} · ${stat.count}d`;
}
