import { daysBetween, type DateKey } from './calendar';
import type { CalendarData } from './data-export';
import { formatDuration } from './duration';
import { GITHUB_ACTIVITY_RECORD_KIND } from './github-activity';
import { sleepWidgetDuration, widgetValue } from './widget-data';
import {
	COUNTERS,
	HOUR_WIDGETS,
	WIDGET_VALUE_RECORD_KINDS,
	type Counter,
	type CounterId,
	type HourWidget
} from './widgets';

export type EraWidgetValueData = Pick<
	CalendarData,
	'counters' | 'sleep' | 'time' | 'automated' | 'githubActivity'
>;
type EraWidgetSource = {
	id: CounterId | HourWidget['id'] | 'github-commits';
	name: string;
	unit: string;
	interpolatedCounter?: CounterId;
	recordKeys: (date: DateKey) => string[][];
	read: (data: EraWidgetValueData, date: DateKey) => number | undefined;
	format: (value: number, estimated?: true) => string;
};

const numberFormat = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 8 });
const estimateFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });

function fromWidget(widget: Counter | HourWidget): EraWidgetSource {
	const { id, name, storage } = widget;
	const kind = WIDGET_VALUE_RECORD_KINDS[storage.section];
	return {
		id,
		name,
		unit: widget.kind === 'counter' ? widget.unit : 'min',
		interpolatedCounter: 'interpolate' in widget ? widget.id : undefined,
		recordKeys: (date) => [
			'key' in storage ? [kind, date, storage.key] : [kind, date],
			[WIDGET_VALUE_RECORD_KINDS.automated, date, id]
		],
		read: (data, date) =>
			widget.kind === 'sleep'
				? sleepWidgetDuration(data, date)
				: (widgetValue(data, date, widget.id) ?? undefined),
		format:
			widget.kind === 'counter'
				? (value, estimated) =>
						(estimated ? estimateFormat : numberFormat).format(value) +
						(widget.unit ? ` ${widget.unit}` : '')
				: formatDuration
	};
}

export const ERA_WIDGET_SOURCES: readonly EraWidgetSource[] = [
	...COUNTERS.map(fromWidget),
	...HOUR_WIDGETS.map(fromWidget),
	{
		id: 'github-commits',
		name: 'GitHub commits',
		unit: 'commits',
		recordKeys: (date) => [[GITHUB_ACTIVITY_RECORD_KIND, date]],
		read: (data, date) => data.githubActivity[date]?.commits,
		format: (value) => numberFormat.format(value)
	}
];

export const ERA_WIDGET_SOURCE_IDS = ERA_WIDGET_SOURCES.map(({ id }) => id);
export type EraWidgetSourceId = EraWidgetSource['id'];

const sourcesById = new Map<string, EraWidgetSource>(
	ERA_WIDGET_SOURCES.map((source) => [source.id, source])
);

export const eraWidgetSourceFor = (id: string) => sourcesById.get(id);

export type EraWidgetReading = { value: number; interpolated?: true };

export function eraWidgetValues(source: EraWidgetSource, data: EraWidgetValueData) {
	const samples: { date: DateKey; value: number }[] = [];
	if (source.interpolatedCounter) {
		const dates = [...new Set([...Object.keys(data.counters), ...Object.keys(data.automated)])];
		for (const date of dates.sort()) {
			const value = source.read(data, date);
			if (value !== undefined) samples.push({ date, value });
		}
	}
	return (date: DateKey): EraWidgetReading | undefined => {
		const value = source.read(data, date);
		if (value !== undefined) return { value };

		let left = 0;
		let right = samples.length;
		while (left < right) {
			const middle = (left + right) >> 1;
			if (samples[middle].date < date) left = middle + 1;
			else right = middle;
		}
		const before = samples[left - 1];
		const after = samples[left];
		if (!before || !after) return undefined;
		const fraction = daysBetween(before.date, date) / daysBetween(before.date, after.date);
		return { value: before.value + (after.value - before.value) * fraction, interpolated: true };
	};
}

export function eraWidgetValueLabel(source: EraWidgetSource, reading: EraWidgetReading) {
	const value = source.format(reading.value, reading.interpolated);
	return `${source.name} ${value}${reading.interpolated ? ', estimated' : ''}`;
}
