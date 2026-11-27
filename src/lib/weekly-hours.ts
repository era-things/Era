import { addDays, daysBetween, weekdayOffset, type DateKey } from './calendar';
import { eraPalette, type Era, type EraDays } from './eras';
import { paletteFor, type PaletteId } from './measures';
import { type HourWidget, type HourWidgetData } from './widgets';
import { hourWidgetMinutes } from './widget-data';

export const WEEKLY_HOURS_WIDGETS_KEY = 'era.weekly-hours-widgets';

export function regularHourColor(palette: PaletteId) {
	return `color-mix(in srgb, ${paletteFor(palette).medium} 62%, var(--paper))`;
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
