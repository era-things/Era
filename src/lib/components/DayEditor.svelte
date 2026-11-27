<script lang="ts">
	import type { DateKey } from '../calendar';
	import type { CalendarData } from '../data-export';
	import type { EraValueKind, EraValues } from '../eras';
	import { reminderOccursOn } from '../reminders';
	import type { WidgetData } from '../widgets';
	import DayEras from './DayEras.svelte';
	import DayPanel from './DayPanel.svelte';
	import DayWidgets from './DayWidgets.svelte';

	let {
		day,
		today,
		firstYear,
		lastYear,
		label,
		navigation = false,
		calendarData,
		remoteRevision = 0,
		onNavigate,
		onEmojiChange,
		onManageReminders,
		onCompleteReminder,
		onAddReminder,
		onEraMark,
		onEraValue,
		onManageLayout,
		onDataChange
	}: {
		day: DateKey;
		today: DateKey;
		firstYear: number;
		lastYear: number;
		label: string;
		navigation?: boolean;
		calendarData: CalendarData;
		remoteRevision?: number;
		onNavigate?: (key: DateKey, offset: number) => void;
		onEmojiChange: (value: string) => void;
		onManageReminders: () => void;
		onCompleteReminder: (id: string, completed: boolean) => void;
		onAddReminder: (text: string) => boolean;
		onEraMark: (id: string, marked: boolean) => boolean;
		onEraValue: <K extends EraValueKind>(
			id: string,
			kind: K,
			value: EraValues[K] | null
		) => boolean;
		onManageLayout: () => void;
		onDataChange: (data: WidgetData) => boolean;
	} = $props();

	const eraEntries = $derived(calendarData.eraDays[day] ?? {});
	const dayReminders = $derived(
		calendarData.reminders.filter((reminder) => reminderOccursOn(reminder, day))
	);
</script>

<DayPanel
	selected={day}
	{today}
	{firstYear}
	{lastYear}
	{label}
	onNavigate={navigation ? onNavigate : undefined}
	emoji={calendarData.emojis[day] ?? ''}
	{onEmojiChange}
	reminders={dayReminders}
	{onManageReminders}
	{onCompleteReminder}
	{onAddReminder}
>
	<DayEras eras={calendarData.eras} entries={eraEntries} onmark={onEraMark} />
	<DayWidgets
		data={calendarData}
		{day}
		eras={calendarData.eras}
		{eraEntries}
		{onEraValue}
		{remoteRevision}
		onmanage={onManageLayout}
		onchange={onDataChange}
	/>
</DayPanel>
