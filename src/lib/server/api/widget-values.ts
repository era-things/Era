import * as v from 'valibot';
import { widgetBody } from '../../api-values';
import type { CalendarData } from '../../data-export';
import {
	inferSleepField,
	parseSleepTime,
	sleepMetricsSchema,
	sleepSchema,
	type Sleep
} from '../../sleep';
import { isVisible, manualWidgetValue, widgetValue } from '../../widget-data';
import { WIDGETS, automatedExtraFor, widgetFor, type WidgetId, type WidgetValues } from '../../widgets';
import { fail, invalid, object, parseBody } from './shared';

export function widgetId(value: string | undefined): WidgetId {
	if (!WIDGETS.some((widget) => widget.id === value))
		fail(404, 'widget_not_found', 'Unknown widget.', 'id');
	return value as WidgetId;
}

export function dayWidget(data: CalendarData, date: string, id: WidgetId) {
	const manual = manualWidgetValue(data, date, id);
	const automated = data.automated[date]?.[id];
	const value = widgetValue(data, date, id);
	const automatedBody = automated === undefined ? null : widgetBody(id, automated);
	const extra = automatedExtraFor(id);
	const extraValue = extra ? data[extra.section][date] : undefined;
	return {
		date,
		id,
		attached: value !== undefined,
		visible: isVisible(data, date, id),
		value: value === undefined ? null : widgetBody(id, value),
		source: automated !== undefined ? 'automated' : manual !== undefined ? 'manual' : null,
		automatedValue:
			extra && extraValue && automatedBody ? { ...automatedBody, [extra.field]: extraValue } : automatedBody,
		manualValue: manual === undefined ? null : widgetBody(id, manual)
	};
}

export function definition(data: CalendarData, id: WidgetId) {
	const widget = widgetFor(id);
	return {
		id,
		name: widget.name,
		kind: widget.kind,
		...(widget.kind === 'counter' ? { unit: widget.unit } : {}),
		skins: widget.skins,
		settings: data.layout.widgets[id],
		defaultValue: widgetBody(id, widget.initial),
		fields: widget.fields
	};
}

function parseSleep(value: unknown): Sleep {
	const body = object(value, ['startTime', 'wakeUpTime', 'durationMinutes', 'metrics']);
	if (!['startTime', 'wakeUpTime', 'durationMinutes'].some((field) => Object.hasOwn(body, field)))
		invalid('Supply startTime, wakeUpTime, or durationMinutes.', 'body');
	const clock = (key: string): number | null => {
		const raw = body[key];
		if (raw === undefined || raw === null) return null;
		if (typeof raw !== 'string' || !/^\d{2}:[0-5]\d$/.test(raw))
			invalid('Use a time from 00:00 to 23:59, or null.', key);
		const parsed = parseSleepTime(raw);
		if (parsed === null) invalid('Use a time from 00:00 to 23:59, or null.', key);
		return parsed;
	};
	let sleep: Sleep = {
		start: clock('startTime'),
		end: clock('wakeUpTime'),
		duration: body.durationMinutes === undefined ? null : (body.durationMinutes as number | null)
	};
	if (sleep.duration !== null && !v.is(sleepSchema.entries.duration, sleep.duration))
		invalid('Use whole minutes from 0 through 1439, or null.', 'durationMinutes');
	if (!Object.hasOwn(body, 'durationMinutes')) sleep = inferSleepField(sleep, 'duration');
	else if (!Object.hasOwn(body, 'wakeUpTime')) sleep = inferSleepField(sleep, 'end');
	else if (!Object.hasOwn(body, 'startTime')) sleep = inferSleepField(sleep, 'start');
	if (Object.hasOwn(body, 'metrics')) {
		sleep.metrics = parseBody(
			sleepMetricsSchema,
			body.metrics,
			'Use whole minutes from 0 through 1440 and a score from 0 through 100.',
			'metrics'
		);
	}
	return parseBody(
		sleepSchema,
		sleep,
		'The supplied sleep times and duration are inconsistent.',
		'body'
	);
}

export function parseWidget<K extends WidgetId>(id: K, value: unknown): WidgetValues[K];
export function parseWidget(id: WidgetId, value: unknown): WidgetValues[WidgetId] {
	const widget = widgetFor(id);
	if (widget.kind === 'sleep') return parseSleep(value);
	const field = widget.fields[0].name;
	return parseBody(v.strictObject({ [field]: widget.schema }), value, widget.inputMessage, field)[
		field
	];
}
