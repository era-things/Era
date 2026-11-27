<script lang="ts">
	import { daysInRange, type DateKey } from '../calendar';
	import type { DayEmojis } from '../day-emojis';
	import type { Era, EraDays } from '../eras';
	import { nearestGridDay, visibleTimelineDays } from '../timeline-grid';
	import type { ViewMode } from '../view-state';
	import type { HourWidget, HourWidgetData } from '../widgets';
	import HorizontalTimeline from './HorizontalTimeline.svelte';
	import VerticalTimeline from './VerticalTimeline.svelte';

	let {
		firstYear,
		lastYear,
		dayLimit,
		today,
		selected,
		hoveredDay,
		mode,
		cellSize,
		emojis,
		eras,
		eraDays,
		widgetData,
		hourWidgets,
		markRange,
		onSelect,
		onhoverday,
		onNavigate
	}: {
		firstYear: number;
		lastYear: number;
		dayLimit?: number;
		today: DateKey;
		selected: DateKey;
		hoveredDay?: DateKey;
		mode: ViewMode;
		cellSize: number;
		emojis: DayEmojis;
		eras?: Era[];
		eraDays: EraDays;
		widgetData: HourWidgetData;
		hourWidgets: HourWidget[];
		markRange?: readonly [DateKey, DateKey];
		onSelect: (key: DateKey, extend?: boolean) => void;
		onhoverday: (key?: DateKey) => void;
		onNavigate: (key: DateKey, offset: number) => void;
	} = $props();

	let verticalColumns = $state(28);
	const range = $derived(daysInRange(firstYear, lastYear));
	const days = $derived(visibleTimelineDays(range, dayLimit, selected, today));

	function dayButton(target: EventTarget | null) {
		return target instanceof Element ? target.closest<HTMLButtonElement>('.day') : null;
	}

	function gapDay(event: MouseEvent, padding: number) {
		return nearestGridDay({
			clientX: event.clientX,
			clientY: event.clientY,
			grid: event.currentTarget as HTMLDivElement,
			cellSize,
			horizontal: mode === 'horizontal',
			verticalColumns,
			padding,
			days
		});
	}

	function selectGap(event: MouseEvent, padding = 0) {
		if (dayButton(event.target)) return;
		const day = gapDay(event, padding);
		if (!day) return;
		(event.currentTarget as HTMLDivElement)
			.querySelector<HTMLButtonElement>('#day-' + day)
			?.focus({ preventScroll: true });
		onSelect(day, event.shiftKey);
	}

	function hoverGrid(event: PointerEvent, padding: number) {
		if (event.pointerType !== 'mouse') return;
		onhoverday(dayButton(event.target)?.id.slice(4) ?? gapDay(event, padding));
	}
</script>

{#if mode === 'horizontal'}
	<HorizontalTimeline
		{days}
		{today}
		{selected}
		{hoveredDay}
		{emojis}
		{eras}
		{eraDays}
		{widgetData}
		{hourWidgets}
		{markRange}
		{onSelect}
		{onhoverday}
		{onNavigate}
		onGapClick={selectGap}
		onGridHover={hoverGrid}
	/>
{:else}
	<VerticalTimeline
		{days}
		{today}
		{selected}
		{cellSize}
		{emojis}
		bind:verticalColumns
		{onSelect}
		{onNavigate}
		onGapClick={selectGap}
	/>
{/if}
