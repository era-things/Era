import { Hono, type Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import * as v from 'valibot';
import type { CalendarData } from '../../data-export';
import type { Measure } from '../../measures';
import { dateKeySchema, isRecord, resourceIdSchema } from '../../validation';
import type { openCalendar } from '../database';

export type Store = ReturnType<typeof openCalendar>;
export type ApiEnv = { Variables: { store: Store } };
export type ApiContext = Context<ApiEnv>;
export type ApiRouter = Hono<ApiEnv>;

export const apiRouter = () => new Hono<ApiEnv>();

export const reply = (
	c: ApiContext,
	value: unknown,
	status: ContentfulStatusCode = 200,
	headers: Record<string, string> = {}
) => c.json(value, status, { 'cache-control': 'no-store', ...headers });

export const noContent = (c: ApiContext) => c.body(null, 204);

export class ApiError extends Error {
	constructor(
		public status: ContentfulStatusCode,
		public code: string,
		message: string,
		public field?: string
	) {
		super(message);
	}
}

export function fail(
	status: ContentfulStatusCode,
	code: string,
	message: string,
	field?: string
): never {
	throw new ApiError(status, code, message, field);
}

export function invalid(message: string, field: string): never {
	return fail(400, 'invalid_value', message, field);
}

export async function readJson(c: ApiContext): Promise<unknown> {
	if (c.req.header('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json')
		fail(415, 'unsupported_media_type', 'Use Content-Type: application/json.');
	try {
		return await c.req.json<unknown>();
	} catch {
		fail(400, 'invalid_json', 'Request body is not valid JSON.', 'body');
	}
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

export function dayKey(value: string | undefined) {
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
