import * as v from 'valibot';
import type { DateKey } from '../../calendar';
import type { CalendarData } from '../../data-export';
import {
	dayKey,
	fail,
	invalid,
	noContent,
	object,
	reply,
	type ApiContext,
	type ApiRoute
} from './shared';

type DayItems<Item extends object> = {
	collectionPath: RegExp;
	collectionMethods?: Pick<ApiRoute['methods'], 'PATCH'>;
	itemPath: RegExp;
	idField: keyof Item & string;
	parseId: (value: unknown, field?: string) => string;
	normalizeId?: (id: string) => string;
	schema: v.GenericSchema<Item> & { entries: Record<keyof Item & string, v.GenericSchema> };
	label: string;
	notFoundCode: string;
	read: (data: CalendarData, date: DateKey) => Item[] | undefined;
	write: (data: CalendarData, date: DateKey, items: Item[]) => CalendarData;
};

export function nonBlankItemId(value: unknown, field = 'id'): string {
	if (typeof value !== 'string' || !value.trim()) invalid('Expected a non-empty identifier.', field);
	return value;
}

export function dayItemRoutes<Item extends object>(config: DayItems<Item>): ApiRoute[] {
	const { idField, read, write } = config;
	const fields = Object.entries<v.GenericSchema>(config.schema.entries).filter(
		([key]) => key !== idField
	);
	const editable = fields.map(([key]) => key);
	const required = fields
		.filter(([, schema]) => schema.type !== 'optional' && schema.type !== 'exact_optional')
		.map(([key]) => key);
	const normalizeId = config.normalizeId ?? ((id) => id);
	const matches = (item: Item, id: string) => normalizeId(String(item[idField])) === normalizeId(id);
	const missingItem = () =>
		fail(404, config.notFoundCode, `Unknown ${config.label}.`, idField);

	function listItems({ store, params }: ApiContext) {
		const date = dayKey(params.date);
		return reply({ items: read(store.readDay(date), date) ?? [] });
	}

	function getItem({ store, params }: ApiContext) {
		const date = dayKey(params.date);
		const id = config.parseId(params.id, idField);
		return reply(read(store.readDay(date), date)?.find((item) => matches(item, id)) ?? missingItem());
	}

	function writeItem({ store, params, body, method }: ApiContext) {
		const date = dayKey(params.date);
		const id = config.parseId(params.id, idField);
		const patch = method === 'PATCH';
		const payload = patch
			? object(body, editable)
			: object(body, [idField, ...editable], required);
		if (Object.hasOwn(payload, idField)) {
			const supplied = config.parseId(payload[idField], idField);
			if (normalizeId(supplied) !== normalizeId(id))
				invalid('Identifier must match the URL.', idField);
		}
		const saved = store.updateDay(date, (data) => {
			const items = [...(read(data, date) ?? [])];
			const index = items.findIndex((item) => matches(item, id));
			if (patch && index === -1) missingItem();
			const storedId = items[index]?.[idField];
			const candidate = patch
				? { ...items[index], ...payload }
				: { ...payload, [idField]: payload[idField] ?? storedId ?? id };
			const parsed = v.safeParse(config.schema, candidate);
			if (!parsed.success) invalid(`Invalid ${config.label}.`, 'body');
			if (index === -1) items.push(parsed.output);
			else items[index] = parsed.output;
			return write(data, date, items);
		});
		return reply(read(saved, date)?.find((item) => matches(item, id)));
	}

	function deleteItem({ store, params }: ApiContext) {
		const date = dayKey(params.date);
		const id = config.parseId(params.id, idField);
		store.updateDay(date, (data) => {
			const items = read(data, date);
			if (!items?.some((item) => matches(item, id))) return data;
			return write(data, date, items.filter((item) => !matches(item, id)));
		});
		return noContent();
	}

	return [
		{ pattern: config.collectionPath, methods: { GET: listItems, ...config.collectionMethods } },
		{
			pattern: config.itemPath,
			methods: { GET: getItem, PUT: writeItem, PATCH: writeItem, DELETE: deleteItem }
		}
	];
}
