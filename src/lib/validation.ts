import * as v from 'valibot';
import { isDateKey } from './calendar';

export const isResourceId = (value: unknown): value is string =>
	typeof value === 'string' && /^[a-zA-Z0-9-]{1,80}$/.test(value) && !(value in Object.prototype);

export const isRecord = (value: unknown): value is Record<string, unknown> =>
	!!value && typeof value === 'object' && !Array.isArray(value);

export const resourceIdSchema = v.pipe(
	v.string('Use 1–80 letters, digits, or hyphens.'),
	v.check((s) => isResourceId(s), 'Use 1–80 letters, digits, or hyphens.')
);

export const dateKeySchema = v.pipe(
	v.string('Use a real calendar date in YYYY-MM-DD format.'),
	v.check((s) => isDateKey(s), 'Use a real calendar date in YYYY-MM-DD format.')
);

export const nonNegIntSchema = v.pipe(
	v.number('Use a non-negative whole number.'),
	v.safeInteger('Use a non-negative whole number.'),
	v.minValue(0, 'Use a non-negative whole number.')
);

export const nonNegNumSchema = v.pipe(
	v.number('Use a non-negative number.'),
	v.finite('Use a non-negative number.'),
	v.minValue(0, 'Use a non-negative number.'),
	v.maxValue(Number.MAX_SAFE_INTEGER, 'Use a non-negative number.')
);

export function wholeRangeSchema(max: number, message = `Use whole numbers from 0 through ${max}.`) {
	return v.pipe(v.number(message), v.integer(message), v.minValue(0, message), v.maxValue(max, message));
}

export function storedTrimmedString(min: number, max: number, message = `Use ${min}–${max} characters.`) {
	return v.pipe(
		v.string(message),
		v.check((s) => s === s.trim(), message),
		v.minLength(min, message),
		v.maxLength(max, message)
	);
}

export function trimmedInputString(min: number, max: number, message = `Use ${min}–${max} characters.`) {
	return v.pipe(v.string(message), v.trim(), v.minLength(min, message), v.maxLength(max, message));
}

export function plainRecordSchema<
	TKey extends v.BaseSchema<string, string, v.BaseIssue<unknown>>,
	TValue extends v.GenericSchema
>(keySchema: TKey, valueSchema: TValue) {
	return v.intersect([
		v.custom<Record<v.InferOutput<TKey>, v.InferOutput<TValue>>>(isRecord, 'Expected an object.'),
		v.record(keySchema, valueSchema)
	]);
}

export function dayRecordSchema<TSchema extends v.GenericSchema>(valueSchema: TSchema) {
	return plainRecordSchema(dateKeySchema, valueSchema);
}
