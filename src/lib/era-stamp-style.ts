import * as v from 'valibot';

const integerBetween = (min: number, max: number) =>
	v.pipe(v.number(), v.integer(), v.minValue(min), v.maxValue(max));

export const eraStampStyleSchema = v.strictObject({
	opacity: integerBetween(0, 100),
	opacityVariation: integerBetween(0, 100),
	size: integerBetween(25, 150),
	sizeVariation: integerBetween(0, 100),
	rotation: integerBetween(-180, 180),
	rotationVariation: integerBetween(0, 180),
	intervalDays: v.exactOptional(integerBetween(1, 7))
});
