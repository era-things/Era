import type { DateKey } from './calendar';
import { eraIconSchema, type EraIcon } from './era-icons';
import { dayRecordSchema } from './validation';

export type DayIcons = Record<DateKey, EraIcon>;
export const DAY_ICON_RECORD_KIND = 'day-icon';
export const dayIconsSchema = dayRecordSchema(eraIconSchema);

export function setDayIcon(icons: DayIcons, day: DateKey, icon: EraIcon | null): DayIcons {
	if ((icons[day] ?? null) === icon) return icons;
	const next = { ...icons };
	if (icon === null) delete next[day];
	else next[day] = icon;
	return next;
}
