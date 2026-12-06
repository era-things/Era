import * as v from 'valibot';
import { daysBetween, type DateKey } from './calendar';

const MAX_TINT_PERCENT = 18;
const MAX_SATURATION_CHANGE = 0.5;
const MAX_HUE_SHIFT = 24;
const CELLS_PER_NOISE_INTERVAL = 3;

export const backdropColorVariationSchema = v.pipe(v.number(), v.minValue(0), v.maxValue(1));

type BackdropSample = { seed: number; column: number; row: number };
type BackdropNoise = (sample: BackdropSample) => number;
type BackdropColorTransform = (color: string, strength: number) => string;

const WEEK_ORIGIN = '1970-01-05';

function daySample(day: DateKey): BackdropSample {
	const days = daysBetween(WEEK_ORIGIN, day);
	const column = Math.floor(days / 7);
	return { seed: days, column, row: days - column * 7 };
}

export const BACKDROP_COLOR_PERIODS = {
	day: { label: 'Day', sample: daySample },
	week: {
		label: 'Week',
		sample(day) {
			const column = Math.floor(daysBetween(WEEK_ORIGIN, day) / 7);
			return { seed: column, column, row: 0 };
		}
	},
	month: {
		label: 'Month',
		sample(day) {
			const year = Number(day.slice(0, 4));
			const month = Number(day.slice(5, 7));
			const column = (year - 1970) * 12 + month - 1;
			return { seed: column, column, row: 0 };
		}
	},
	year: {
		label: 'Year',
		sample(day) {
			const column = Number(day.slice(0, 4)) - 1970;
			return { seed: column, column, row: 0 };
		}
	}
} satisfies Record<string, { label: string; sample: (day: DateKey) => BackdropSample }>;

export type BackdropColorPeriod = keyof typeof BACKDROP_COLOR_PERIODS;
export const backdropColorPeriods = Object.keys(BACKDROP_COLOR_PERIODS) as BackdropColorPeriod[];
export const backdropColorPeriodSchema = v.picklist(backdropColorPeriods);

function hash(seed: number) {
	seed = Math.imul(seed ^ (seed >>> 16), 0x7feb352d);
	seed = Math.imul(seed ^ (seed >>> 15), 0x846ca68b);
	return (seed ^ (seed >>> 16)) >>> 0;
}

function seededNoise({ seed }: BackdropSample) {
	return hash(seed) / 0x80000000 - 1;
}

const diagonal = Math.SQRT1_2;
const gradients = [
	[1, 0],
	[diagonal, diagonal],
	[0, 1],
	[-diagonal, diagonal],
	[-1, 0],
	[-diagonal, -diagonal],
	[0, -1],
	[diagonal, -diagonal]
] as const;

function gradientDot(x: number, y: number, dx: number, dy: number) {
	const seed = Math.imul(x, 0x1f123bb5) ^ Math.imul(y, 0x5f356495);
	const [gx, gy] = gradients[hash(seed) % gradients.length];
	return gx * dx + gy * dy;
}

const fade = (t: number) => t ** 3 * (t * (6 * t - 15) + 10);
const interpolate = (a: number, b: number, t: number) => a + (b - a) * t;

function perlinNoise({ column, row }: BackdropSample) {
	const x = (column + 0.5) / CELLS_PER_NOISE_INTERVAL;
	const y = (row + 0.5) / CELLS_PER_NOISE_INTERVAL;
	const left = Math.floor(x);
	const top = Math.floor(y);
	const dx = x - left;
	const dy = y - top;
	const tx = fade(dx);
	const upper = interpolate(
		gradientDot(left, top, dx, dy),
		gradientDot(left + 1, top, dx - 1, dy),
		tx
	);
	const lower = interpolate(
		gradientDot(left, top + 1, dx, dy - 1),
		gradientDot(left + 1, top + 1, dx - 1, dy - 1),
		tx
	);
	return interpolate(upper, lower, fade(dy)) * Math.SQRT2;
}

export const BACKDROP_COLOR_PATTERNS = {
	random: { label: 'Random', noise: seededNoise },
	perlin: { label: 'Perlin noise', noise: perlinNoise }
} satisfies Record<string, { label: string; noise: BackdropNoise }>;

export type BackdropColorMode = keyof typeof BACKDROP_COLOR_PATTERNS;
export const backdropColorModes = Object.keys(BACKDROP_COLOR_PATTERNS) as BackdropColorMode[];
export const backdropColorModeSchema = v.picklist(backdropColorModes);

function varyLightness(color: string, strength: number) {
	const tint = strength < 0 ? 'var(--ink)' : 'var(--paper)';
	const amount = (Math.abs(strength) * MAX_TINT_PERCENT).toFixed(2);
	return `color-mix(in oklab, ${color}, ${tint} ${amount}%)`;
}

function varySaturation(color: string, strength: number) {
	const scale = (1 + strength * MAX_SATURATION_CHANGE).toFixed(4);
	return `hsl(from ${color} h clamp(0, calc(s * ${scale}), 100) l)`;
}

function varyHue(color: string, strength: number) {
	const shift = (strength * MAX_HUE_SHIFT).toFixed(2);
	return `hsl(from ${color} calc(h + ${shift}) s l)`;
}

export const BACKDROP_COLOR_EFFECTS = {
	lightness: { label: 'Lightness', transform: varyLightness },
	saturation: { label: 'Saturation', transform: varySaturation },
	hue: { label: 'Hue', transform: varyHue }
} satisfies Record<string, { label: string; transform: BackdropColorTransform }>;

export type BackdropColorEffect = keyof typeof BACKDROP_COLOR_EFFECTS;
export const backdropColorEffects = Object.keys(BACKDROP_COLOR_EFFECTS) as BackdropColorEffect[];
export const backdropColorEffectSchema = v.picklist(backdropColorEffects);

export const backdropColorSchema = v.strictObject({
	variation: backdropColorVariationSchema,
	mode: backdropColorModeSchema,
	period: backdropColorPeriodSchema,
	effect: backdropColorEffectSchema
});
export const backdropColorPatchSchema = v.partial(backdropColorSchema);

export type BackdropColorSettings = v.InferOutput<typeof backdropColorSchema>;

export const DEFAULT_BACKDROP_COLOR: BackdropColorSettings = {
	variation: 0.5,
	mode: 'perlin',
	period: 'day',
	effect: 'saturation'
};

const backdropColorCache = new Map<string, string>();
let backdropColorCacheSettingsKey = '';

export function backdropCellColor(
	color: string,
	day: DateKey,
	{ variation, mode, period, effect }: BackdropColorSettings
): string {
	if (!variation) return color;

	const settingsKey = `${variation}|${mode}|${period}|${effect}`;
	if (settingsKey !== backdropColorCacheSettingsKey) {
		backdropColorCacheSettingsKey = settingsKey;
		backdropColorCache.clear();
	}
	const key = `${color}|${day}`;
	const cached = backdropColorCache.get(key);
	if (cached !== undefined) return cached;
	if (backdropColorCache.size >= 20_000) backdropColorCache.clear();

	const sample = BACKDROP_COLOR_PERIODS[period].sample(day);
	const shade = BACKDROP_COLOR_PATTERNS[mode].noise(sample);
	const strength = Math.max(-1, Math.min(1, shade)) * variation;
	const result = BACKDROP_COLOR_EFFECTS[effect].transform(color, strength);
	backdropColorCache.set(key, result);
	return result;
}
