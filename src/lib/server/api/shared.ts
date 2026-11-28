import * as v from 'valibot';
import type { CalendarData } from '../../data-export';
import type { Measure } from '../../measures';
import { dateKeySchema, isRecord, resourceIdSchema } from '../../validation';
import type { openCalendar } from '../database';

export type Store = ReturnType<typeof openCalendar>;
export type ApiMethod = 'GET' | 'PUT' | 'PATCH' | 'POST' | 'DELETE';
export type ApiContext = {
	store: Store;
	headers: Headers;
	url: URL;
	body: unknown;
	params: Record<string, string>;
	method: string;
};
export type ApiHandler = (context: ApiContext) => Response | Promise<Response>;
export type ApiRoute = { pattern: RegExp; methods: Partial<Record<ApiMethod, ApiHandler>> };
export const reply = (value: unknown, status = 200, headers: Record<string, string> = {}) =>
	Response.json(value, { status, headers: { 'cache-control': 'no-store', ...headers } });

export class ApiError extends Error {
	constructor(
		public status: number,
		public code: string,
		message: string,
		public field?: string
	) {
		super(message);
	}
}

export function fail(status: number, code: string, message: string, field?: string): never {
	throw new ApiError(status, code, message, field);
}

export const noContent = () => new Response(null, { status: 204 });

export function invalid(message: string, field: string): never {
	return fail(400, 'invalid_value', message, field);
}

export function parseBody<TSchema extends v.GenericSchema>(
	schema: TSchema,
	value: unknown,
	fallbackMessage?: string,
	fallbackField = 'body'
): v.InferOutput<TSchema> {
	const result = v.safeParse(schema, value);
	if (result.success) return result.output;
	if (!isRecord(value) && schema.type === 'strict_object')
		invalid('Expected a JSON object.', 'body');
	const unknownField = result.issues.find(
		(issue) =>
			issue.type === 'strict_object' &&
			issue.path?.at(-1)?.origin === 'key' &&
			issue.expected === 'never'
	);
	const issue = unknownField ?? result.issues[0];
	const dotPath = v.getDotPath(issue);
	const field = dotPath || fallbackField;
	if (unknownField) fail(400, 'unknown_field', `Unknown field: ${field}.`, field);
	if (
		issue.type === 'strict_object' &&
		issue.path?.at(-1)?.origin === 'key' &&
		issue.input === undefined
	)
		fail(400, 'required_field', `Missing field: ${field}.`, field);
	invalid(fallbackMessage ?? issue.message, field);
}

export function object(
	value: unknown,
	allowed: string[],
	required: string[] = []
): Record<string, unknown> {
	if (!isRecord(value)) invalid('Expected a JSON object.', 'body');
	for (const key of Object.keys(value))
		if (!allowed.includes(key)) fail(400, 'unknown_field', `Unknown field: ${key}.`, key);
	for (const key of required)
		if (!Object.hasOwn(value, key)) fail(400, 'required_field', `Missing field: ${key}.`, key);
	return value;
}

export function resourceId(value: unknown, field = 'id'): string {
	return parseBody(resourceIdSchema, value, 'Use 1–80 letters, digits, or hyphens.', field);
}

export function dayKey(value: string | null) {
	return parseBody(dateKeySchema, value, 'Use a real calendar date in YYYY-MM-DD format.', 'date');
}

export function findOr404<T extends { id: string }>(
	items: readonly T[],
	id: string,
	code: string,
	message: string,
	field = 'id'
): T {
	const item = items.find((item) => item.id === id);
	if (!item) fail(404, code, message, field);
	return item;
}

export function measureFor(data: CalendarData, id: string) {
	return findOr404(data.measures.definitions, id, 'measure_not_found', 'Unknown measure.');
}

export function uniqueMeasureName(data: CalendarData, measure: Measure) {
	if (
		data.measures.definitions.some(
			(item) =>
				item.id !== measure.id && item.name.toLocaleLowerCase() === measure.name.toLocaleLowerCase()
		)
	)
		fail(409, 'duplicate_name', 'A measure with this name already exists.', 'name');
}
