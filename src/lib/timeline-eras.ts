import type { DateKey } from './calendar';
import type { EraSummary } from './calendar-view';
import { DEFAULT_ERA_ICON, type EraIcon } from './era-icons';
import { eraStampAppearance, showsEraStamp, type EraStampAppearance } from './era-stamp-style';
import { eraValueLabel, type Era, type EraDay, type EraDays } from './eras';

type EraStamp = { id: string; icon: EraIcon; appearance: EraStampAppearance };
export type TimelineEraDay = { labels: string[]; stamps: EraStamp[] };

export function timelineEraStamps(
	eras: Era[],
	days: EraDays,
	summaries: Record<string, EraSummary>
) {
	const byEra = new Map(
		eras.map((era) => [
			era.id,
			{
				era,
				earliest: summaries[era.id]?.earliest,
				entries: new Map<DateKey, EraDay>()
			}
		])
	);
	for (const [date, day] of Object.entries(days)) {
		for (const [id, entry] of Object.entries(day)) {
			const group = byEra.get(id);
			if (!group) continue;
			group.entries.set(date, entry);
			if (!group.earliest || date < group.earliest) group.earliest = date;
		}
	}

	const byDay: Record<DateKey, TimelineEraDay> = {};
	for (const { era, earliest, entries } of byEra.values()) {
		if (!earliest) continue;
		const icon = era.icon ?? DEFAULT_ERA_ICON;
		for (const [date, entry] of entries) {
			const value = eraValueLabel(era.linkedValue, entry);
			const day = (byDay[date] ??= { labels: [], stamps: [] });
			day.labels.push(value ? `${era.name} (${value})` : era.name);
			if (showsEraStamp(date, earliest, era.stampStyle?.intervalDays)) {
				day.stamps.push({
					id: era.id,
					icon,
					appearance: eraStampAppearance(era.id, date, era.stampStyle)
				});
			}
		}
	}
	return byDay;
}
