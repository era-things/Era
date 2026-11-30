import { addDays, daysBetween, weekdayOffset, type DateKey } from './calendar';
import { eraPalette, type Era, type EraDays } from './eras';
import { paletteFor, type PaletteId } from './measures';
import { type HourWidget, type HourWidgetData } from './widgets';
import { hourWidgetMinutes } from './widget-data';

export const WEEKLY_HOURS_WIDGETS_KEY = 'era.weekly-hours-widgets';

export function regularHourColor(palette: PaletteId) {
	return `color-mix(in srgb, ${paletteFor(palette).medium} 90%, var(--ink))`;
}

export function weeklyHours(
	eras: Era[],
	eraDays: EraDays,
	widgets: HourWidgetData | undefined,
	visibleWidgets: HourWidget[],
	first: DateKey,
	last: DateKey
) {
	const monday = addDays(first, -weekdayOffset(first));
	const weekCount = Math.floor(daysBetween(monday, last) / 7) + 1;
	const weeks = Array.from({ length: weekCount }, (_, index) => addDays(monday, index * 7));
	const emptyMinutes = () => new Array<number>(weekCount).fill(0);
	const byEra = new Map<string, number[]>();
	const eraSeries = eras
		.filter((era) => era.linkedValue === 'hours')
		.map((era) => {
			const minutes = emptyMinutes();
			byEra.set(era.id, minutes);
			return { id: 'era-' + era.id, name: era.name, color: eraPalette(era).medium, minutes };
		});
	const widgetSeries = visibleWidgets.map((widget) => ({
		widget,
		id: 'widget-' + widget.id,
		name: widget.name,
		color: regularHourColor(widget.chartPalette),
		minutes: emptyMinutes()
	}));
	const totals = emptyMinutes();
	for (const [date, entries] of Object.entries(eraDays)) {
		if (date < first || date > last) continue;
		const week = Math.floor(daysBetween(monday, date) / 7);
		for (const [id, entry] of Object.entries(entries)) {
			const minutes = byEra.get(id);
			const duration = entry.values?.hours;
			if (!minutes || duration === undefined) continue;
			minutes[week] += duration;
			totals[week] += duration;
		}
	}
	if (widgets && widgetSeries.length) {
		const loggedDates = new Set([
			...Object.keys(widgets.sleep),
			...Object.keys(widgets.time),
			...Object.keys(widgets.automated)
		]);
		for (const date of loggedDates) {
			if (date < first || date > last) continue;
			const week = Math.floor(daysBetween(monday, date) / 7);
			for (const { widget, minutes } of widgetSeries) {
				const duration = hourWidgetMinutes(widgets, date, widget);
				minutes[week] += duration;
				totals[week] += duration;
			}
		}
	}
	return { weeks, series: [...widgetSeries, ...eraSeries], totals };
}

export type WeeklyHoursData = ReturnType<typeof weeklyHours>;

export type WeeklyBar = {
	id: string;
	name: string;
	color: string;
	minutes: number;
	regular: boolean;
	y: number;
	height: number;
};

export type WeeklyColumn = {
	index: number;
	bars: WeeklyBar[];
	regularTop: number;
	current: boolean;
};

export function weeklyDotCenters(cell: number, dotSpacing = 6): number[] {
	const count = Math.max(1, Math.floor(cell / dotSpacing));
	const first = (cell - (count - 1) * dotSpacing) / 2;
	return Array.from({ length: count }, (_, index) => first + index * dotSpacing);
}

export function weeklyHoursScale(totals: readonly number[], height: number, inset: number) {
	const bottom = height - inset;
	const interval = Math.max(1, Math.ceil(Math.max(0, ...totals) / 180));
	const ticks = [3 * interval, 2 * interval, interval, 0];
	const pixelsPerMinute = (height - 2 * inset) / (60 * ticks[0]);
	return { bottom, ticks, pixelsPerMinute };
}

export function weeklyHoursColumns(
	data: WeeklyHoursData,
	start: number,
	end: number,
	bottom: number,
	pixelsPerMinute: number,
	currentMonday: DateKey
): WeeklyColumn[] {
	const weeks: WeeklyColumn[] = [];
	for (let index = start; index < end; index++) {
		if (!data.totals[index]) continue;
		let y = bottom;
		let regularTop = bottom;
		const bars: WeeklyBar[] = [];
		for (const source of data.series) {
			const minutes = source.minutes[index];
			if (!minutes) continue;
			const barHeight = minutes * pixelsPerMinute;
			y -= barHeight;
			const regular = 'widget' in source;
			if (regular) regularTop = y;
			bars.push({
				id: source.id,
				name: source.name,
				color: source.color,
				minutes,
				regular,
				y,
				height: barHeight
			});
		}
		weeks.push({ index, bars, regularTop, current: data.weeks[index] === currentMonday });
	}
	return weeks;
}
