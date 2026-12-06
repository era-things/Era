import type { DateKey } from './calendar';
import {
	eraWidgetSourceFor,
	eraWidgetValueLabel,
	eraWidgetValues,
	type EraWidgetReading,
	type EraWidgetValueData
} from './era-widget-values';
import { eraValueLabel, type Era, type EraDays } from './eras';

export type EraValueReader = {
	era: Era;
	source: ReturnType<typeof eraWidgetSourceFor>;
	readValue?: (date: DateKey) => EraWidgetReading | undefined;
};

export function timelineEraValueReaders(
	eras: readonly Era[],
	widgets: EraWidgetValueData
): EraValueReader[] {
	return eras.map((era) => {
		const source = eraWidgetSourceFor(era.linkedValue);
		return {
			era,
			source,
			readValue: source && eraWidgetValues(source, widgets)
		};
	});
}

export function timelineEraLabelsForDay(
	readers: readonly EraValueReader[],
	dayEntries: EraDays[DateKey] | undefined,
	date: DateKey
): string[] | undefined {
	if (!dayEntries) return undefined;
	const labels: string[] = [];
	for (const { era, source, readValue } of readers) {
		const entry = dayEntries[era.id];
		if (!entry) continue;
		const reading = readValue?.(date);
		const value =
			source && reading
				? eraWidgetValueLabel(source, reading)
				: eraValueLabel(era.linkedValue, entry);
		labels.push(value ? `${era.name} (${value})` : era.name);
	}
	return labels.length ? labels : undefined;
}

export function timelineEraLabelsForDays(
	readers: readonly EraValueReader[],
	days: EraDays,
	dates: Iterable<DateKey>
): Record<DateKey, string[]> {
	const byDay: Record<DateKey, string[]> = {};
	for (const date of dates) {
		const labels = timelineEraLabelsForDay(readers, days[date], date);
		if (labels) byDay[date] = labels;
	}
	return byDay;
}

export function timelineEraLabels(eras: Era[], days: EraDays, widgets: EraWidgetValueData) {
	return timelineEraLabelsForDays(timelineEraValueReaders(eras, widgets), days, Object.keys(days));
}
