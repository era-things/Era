import * as v from 'valibot';
import { daysBetween, type DateKey } from './calendar';

export const DEFAULT_ERA_STAMP_INTERVAL = 1;
export const MAX_ERA_STAMP_INTERVAL = 7;

export const ERA_STAMP_CONTROLS = [
	{
		key: 'opacity',
		variation: 'opacityVariation',
		label: 'Opacity',
		unit: '%',
		min: 0,
		max: 100,
		variationMax: 100
	},
	{
		key: 'size',
		variation: 'sizeVariation',
		label: 'Size',
		unit: '%',
		min: 25,
		max: 150,
		variationMax: 100
	},
	{
		key: 'rotation',
		variation: 'rotationVariation',
		label: 'Rotation',
		unit: '°',
		min: -180,
		max: 180,
		variationMax: 180
	}
] as const;

const integerBetween = (min: number, max: number) =>
	v.pipe(v.number(), v.integer(), v.minValue(min), v.maxValue(max));
const [opacity, size, rotation] = ERA_STAMP_CONTROLS;

export const eraStampStyleSchema = v.strictObject({
	opacity: integerBetween(opacity.min, opacity.max),
	opacityVariation: integerBetween(0, opacity.variationMax),
	size: integerBetween(size.min, size.max),
	sizeVariation: integerBetween(0, size.variationMax),
	rotation: integerBetween(rotation.min, rotation.max),
	rotationVariation: integerBetween(0, rotation.variationMax),
	intervalDays: v.exactOptional(integerBetween(DEFAULT_ERA_STAMP_INTERVAL, MAX_ERA_STAMP_INTERVAL))
});

export type EraStampStyle = v.InferOutput<typeof eraStampStyleSchema>;
export type EraStampAppearance = Pick<EraStampStyle, 'opacity' | 'size' | 'rotation'>;

export const DEFAULT_ERA_STAMP_STYLE: EraStampStyle = {
	opacity: 100,
	opacityVariation: 0,
	size: 100,
	sizeVariation: 0,
	rotation: 0,
	rotationVariation: 0
};

export function showsEraStamp(
	day: DateKey,
	earliest: DateKey,
	interval = DEFAULT_ERA_STAMP_INTERVAL
) {
	return interval === DEFAULT_ERA_STAMP_INTERVAL || daysBetween(earliest, day) % interval === 0;
}

function randomFraction(seed: string) {
	let hash = 2166136261;
	for (let index = 0; index < seed.length; index++) {
		hash = Math.imul(hash ^ seed.charCodeAt(index), 16777619);
	}
	// Mix the bits again so neighboring date keys produce independent-looking values.
	hash = Math.imul(hash ^ (hash >>> 16), 0x7feb352d);
	hash = Math.imul(hash ^ (hash >>> 15), 0x846ca68b);
	return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}

function vary(base: number, amount: number, seed: string, min: number, max: number) {
	if (amount === 0) return base;
	const low = Math.max(min, base - amount);
	const high = Math.min(max, base + amount);
	return Math.round((low + (high - low) * randomFraction(seed)) * 100) / 100;
}

export function eraStampAppearance(
	eraId: string,
	day: DateKey,
	style = DEFAULT_ERA_STAMP_STYLE
): EraStampAppearance {
	// Keep each day's draw stable even when the user adjusts a base value or a variation range.
	const seed = `${eraId}:${day}`;
	return {
		opacity: vary(
			style.opacity,
			style.opacityVariation,
			seed + ':opacity',
			opacity.min,
			opacity.max
		),
		size: vary(style.size, style.sizeVariation, seed + ':size', size.min, size.max),
		rotation: vary(style.rotation, style.rotationVariation, seed + ':rotation', -360, 360)
	};
}
