import * as v from 'valibot';
import { normalizeEmoji, setDayEmoji } from '../../day-emojis';
import { gitHubActivitySchema } from '../../github-activity';
import { setDayMeasure, validMeasureValue } from '../../measures';
import type { ScreenApp } from '../../screen-apps';
import {
	clearManualWidgetValue,
	isVisible,
	removeWidgetValue,
	setAutomatedWidgetValue,
	setWidgetValue
} from '../../widget-data';
import { WIDGETS, automatedExtraFor, widgetFor } from '../../widgets';
import {
	dayKey,
	invalid,
	measureFor,
	noContent,
	object,
	parseBody,
	reply,
	resourceId,
	type ApiContext,
	type ApiRoute
} from './shared';
import { dayWidget, parseWidget, widgetId } from './widget-values';

const measureValueBody = v.strictObject({ value: v.unknown() });
const emojiBody = v.strictObject({
	emoji: v.nullable(v.string('Expected one emoji, or null.'))
});

function getDay({ store, params }: ApiContext) {
	const date = dayKey(params.date);
	const data = store.readDay(date);
	return reply({
		date,
		emoji: data.emojis[date] ?? null,
		widgets: WIDGETS.filter((item) => isVisible(data, date, item.id)).map((item) =>
			dayWidget(data, date, item.id)
		),
		measures: Object.entries(data.measures.days[date] ?? {}).map(([id, value]) => ({
			id,
			value
		}))
	});
}

function getDayWidget({ store, params }: ApiContext) {
	const date = dayKey(params.date);
	return reply(dayWidget(store.readDay(date), date, widgetId(params.id)));
}

function writeDayWidget(
	{ store, body, params }: ApiContext,
	source: 'manual' | 'automated'
) {
	const date = dayKey(params.date);
	const id = widgetId(params.id);
	const extra = automatedExtraFor(id);
	let extraValue: ScreenApp[] | undefined;
	let payload = body;
	if (source === 'automated' && extra) {
		const fieldNames = widgetFor(id).fields.map((field) => field.name);
		const parsed = object(body, [...fieldNames, extra.field], fieldNames);
		if (Object.hasOwn(parsed, extra.field)) {
			extraValue = parseBody(extra.schema, parsed[extra.field], extra.errorMessage, extra.field);
		}
		payload = Object.fromEntries(fieldNames.map((field) => [field, parsed[field]]));
	}
	const value = parseWidget(id, payload);
	const data = store.updateDay(date, (current) => {
		const setValue = source === 'automated' ? setAutomatedWidgetValue : setWidgetValue;
		const next = setValue(current, date, id, value);
		return extra && extraValue !== undefined
			? {
					...next,
					[extra.section]: { ...next[extra.section], [date]: extraValue }
				}
			: next;
	});
	return { data, date, id };
}

function putDayWidget(context: ApiContext) {
	const { data, date, id } = writeDayWidget(context, 'manual');
	return reply(dayWidget(data, date, id));
}

function putAutomatedDayWidget(context: ApiContext) {
	writeDayWidget(context, 'automated');
	return noContent();
}

function deleteManualDayWidget({ store, params }: ApiContext) {
	const date = dayKey(params.date);
	const id = widgetId(params.id);
	store.updateDay(date, (data) => clearManualWidgetValue(data, date, id));
	return noContent();
}

function deleteDayWidget({ store, params }: ApiContext) {
	const date = dayKey(params.date);
	const id = widgetId(params.id);
	store.updateDay(date, (data) => removeWidgetValue(data, date, id));
	return noContent();
}

function getDayMeasure({ store, params }: ApiContext) {
	const date = dayKey(params.date);
	const id = resourceId(params.id);
	const data = store.readDay(date);
	measureFor(data, id);
	return reply({
		date,
		id,
		attached: Object.hasOwn(data.measures.days[date] ?? {}, id),
		value: data.measures.days[date]?.[id] ?? null
	});
}

function changeDayMeasure({ store, body, params, method }: ApiContext) {
	const date = dayKey(params.date);
	const id = resourceId(params.id);
	const payload = method === 'PUT' ? parseBody(measureValueBody, body) : undefined;
	const data = store.updateDay(date, (current) => {
		const measure = measureFor(current, id);
		if (payload && !validMeasureValue(measure.type, payload.value))
			invalid(
				measure.type === 'boolean'
					? 'Expected a boolean.'
					: 'Use a non-negative whole number, or null.',
				'value'
			);
		return {
			...current,
			measures: setDayMeasure(
				current.measures,
				date,
				id,
				payload?.value as number | boolean | null | undefined
			)
		};
	});
	return method === 'DELETE'
		? noContent()
		: reply({ date, id, attached: true, value: data.measures.days[date][id] });
}

function getEmoji({ store, params }: ApiContext) {
	const date = dayKey(params.date);
	return reply({ date, emoji: store.readDay(date).emojis[date] ?? null });
}

function putEmoji({ store, body, params }: ApiContext) {
	const date = dayKey(params.date);
	const payload = parseBody(emojiBody, body, 'Expected one emoji, or null.', 'emoji');
	const emoji = payload.emoji === null ? '' : normalizeEmoji(payload.emoji);
	if (emoji === null) invalid('Expected one emoji, or null.', 'emoji');
	store.updateDay(date, (data) => ({ ...data, emojis: setDayEmoji(data.emojis, date, emoji) }));
	return reply({ date, emoji: emoji || null });
}

function getGitHubActivity({ store, params }: ApiContext) {
	const date = dayKey(params.date);
	return reply({ date, value: store.readDay(date).githubActivity[date] ?? null });
}

function putGitHubActivity({ store, params, body }: ApiContext) {
	const date = dayKey(params.date);
	const activity = parseBody(
		gitHubActivitySchema,
		body,
		'Use non-negative whole counts, distinct repository names, and absolute HTTP or HTTPS repository URLs.',
		'body'
	);
	store.updateDay(date, (data) => ({
		...data,
		githubActivity: { ...data.githubActivity, [date]: activity }
	}));
	return noContent();
}

export const dayRoutes = [
	{
		pattern: /^days\/(?<date>[^/]+)\/github-activity$/,
		methods: { GET: getGitHubActivity, PUT: putGitHubActivity }
	},
	{ pattern: /^days\/(?<date>[^/]+)$/, methods: { GET: getDay } },
	{
		pattern: /^days\/(?<date>[^/]+)\/widgets\/(?<id>[^/]+)$/,
		methods: { GET: getDayWidget, PUT: putDayWidget, DELETE: deleteDayWidget }
	},
	{
		pattern: /^days\/(?<date>[^/]+)\/widgets\/(?<id>[^/]+)\/automated$/,
		methods: { PUT: putAutomatedDayWidget }
	},
	{
		pattern: /^days\/(?<date>[^/]+)\/widgets\/(?<id>[^/]+)\/manual$/,
		methods: { DELETE: deleteManualDayWidget }
	},
	{
		pattern: /^days\/(?<date>[^/]+)\/measures\/(?<id>[^/]+)$/,
		methods: { GET: getDayMeasure, PUT: changeDayMeasure, DELETE: changeDayMeasure }
	},
	{ pattern: /^days\/(?<date>[^/]+)\/emoji$/, methods: { GET: getEmoji, PUT: putEmoji } }
] satisfies ApiRoute[];
