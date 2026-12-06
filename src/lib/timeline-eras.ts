import type { DateKey } from './calendar';
import {
	eraWidgetSourceFor,
	eraWidgetValueLabel,
	eraWidgetValues,
	type EraWidgetValueData
} from './era-widget-values';
import { eraValueLabel, type Era, type EraDay, type EraDays } from './eras';

export function timelineEraLabels(
	eras: Era[],
	days: EraDays,
	widgets: EraWidgetValueData
) {
	const byEra = new Map(eras.map(({ id }) => [id, new Map<DateKey, EraDay>()]));
	for (const [date, day] of Object.entries(days)) {
		for (const [id, entry] of Object.entries(day)) {
			byEra.get(id)?.set(date, entry);
		}
	}

	const byDay: Record<DateKey, string[]> = {};
	for (const era of eras) {
		const entries = byEra.get(era.id)!;
		if (!entries.size) continue;
		const source = eraWidgetSourceFor(era.linkedValue);
		const readValue = source && eraWidgetValues(source, widgets);
		for (const [date, entry] of entries) {
			const reading = readValue?.(date);
			const value =
				source && reading
					? eraWidgetValueLabel(source, reading)
					: eraValueLabel(era.linkedValue, entry);
			(byDay[date] ??= []).push(value ? `${era.name} (${value})` : era.name);
		}
	}
	return byDay;
}
