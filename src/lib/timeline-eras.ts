import type { DateKey } from './calendar';
import type { EraSummary } from './calendar-view';
import {
	eraIntensity,
	eraNumberRange,
	eraPalette,
	eraValueLabel,
	type Era,
	type EraDay,
	type EraDays
} from './eras';

export type EraDayColor = { color: string; detail: string; intensity: number };

export function timelineEraColors(eras: Era[], days: EraDays, summaries?: Record<string, EraSummary>) {
	const entries = new Map(eras.map((era) => [era.id, { era, days: new Map<DateKey, EraDay>() }]));
	for (const [date, day] of Object.entries(days)) {
		for (const [id, entry] of Object.entries(day)) entries.get(id)?.days.set(date, entry);
	}

	const colors: Record<DateKey, EraDayColor[]> = {};
	for (const { era, days: eraEntries } of entries.values()) {
		const { medium, bright } = eraPalette(era);
		const kind = era.linkedValue;
		const range = kind === 'number'
			? summaries?.[era.id]?.numberRange ?? eraNumberRange(eraEntries.values())
			: undefined;
		for (const [date, entry] of eraEntries) {
			const intensity = eraIntensity(kind, entry, range);
			const color =
				intensity === 0
					? medium
					: intensity === 1
						? bright
						: `color-mix(in srgb, ${bright} ${intensity * 100}%, ${medium})`;
			const label = eraValueLabel(kind, entry);
			const detail = label ? `${era.name} (${label})` : era.name;
			(colors[date] ??= []).push({ color, detail, intensity });
		}
	}
	return colors;
}

export function eraOverlapPaint(colors: EraDayColor[], future: boolean) {
	// A ray sweeping equal lengths along the square's perimeter covers equal areas.
	// Start at the top-right corner so two eras divide the square diagonally.
	const boundary = (index: number) => {
		const position = (4 * index) / colors.length;
		const edge = Math.floor(position);
		return 90 * edge + 45 + (Math.atan(2 * (position - edge) - 1) * 180) / Math.PI;
	};
	const fillStops: string[] = [];
	const borderStops: string[] = [];
	for (const [index, { color }] of colors.entries()) {
		const angles = `${boundary(index)}deg ${boundary(index + 1)}deg`;
		const shade = future ? `color-mix(in srgb, ${color} 22%, var(--paper))` : color;
		fillStops.push(`${shade} ${angles}`);
		borderStops.push(
			`color-mix(in srgb, var(--ink) var(--day-border-strength), ${color}) ${angles}`
		);
	}
	return {
		fill: `conic-gradient(from 45deg, ${fillStops.join(', ')})`,
		border: `conic-gradient(from 45deg, ${borderStops.join(', ')})`
	};
}
