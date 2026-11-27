<script lang="ts">
	import { addDays, daysInRange, weekdayOffset, yearOf, type DateKey } from '../calendar';
	import type { DayEmojis } from '../day-emojis';
	import type { Era, EraDays } from '../eras';
	import { timelineEraColors } from '../timeline-eras';
	import {
		nearestGridDay,
		timelineMonths,
		timelineYears,
		visibleTimelineDays
	} from '../timeline-grid';
	import { weeklyHours } from '../weekly-hours';
	import type { ViewMode } from '../view-state';
	import type { HourWidget, HourWidgetData } from '../widgets';
	import DaySquare from './DaySquare.svelte';
	import WeeklyHours from './WeeklyHours.svelte';

	const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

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

	let grid = $state<HTMLDivElement>();
	let verticalColumns = $state(28);
	const horizontal = $derived(mode === 'horizontal');
	const range = $derived(daysInRange(firstYear, lastYear));
	const days = $derived(visibleTimelineDays(range, dayLimit, selected, today));

	const years = $derived(timelineYears(days));
	let chartWeek = $state<DateKey>();
	const padding = $derived(weekdayOffset(days[0].key));
	const weekCount = $derived(Math.ceil((padding + days.length) / 7));
	const months = $derived(timelineMonths(days, padding));
	const eraColors = $derived(eras?.length ? timelineEraColors(eras, eraDays) : undefined);
	const widgetSleep = $derived(widgetData.sleep);
	const widgetTime = $derived(widgetData.time);
	const automatedWidgets = $derived(widgetData.automated);
	const hours = $derived(
		horizontal && (hourWidgets.length || eras?.some((era) => era.linkedValue === 'hours'))
			? weeklyHours(
					eras ?? [],
					eraDays,
					hourWidgets.length
						? { sleep: widgetSleep, time: widgetTime, automated: automatedWidgets }
						: undefined,
					hourWidgets,
					days[0].key,
					days[days.length - 1].key
				)
			: undefined
	);
	const hoveredWeek = $derived(
		chartWeek ?? (hoveredDay && addDays(hoveredDay, -weekdayOffset(hoveredDay)))
	);
	const hoveredWeekIndex = $derived(hoveredWeek ? (hours?.weeks.indexOf(hoveredWeek) ?? -1) : -1);

	function dayButton(target: EventTarget | null) {
		return target instanceof Element ? target.closest<HTMLButtonElement>('.day') : null;
	}

	function gapDay(event: MouseEvent, padding: number) {
		return nearestGridDay({
			clientX: event.clientX,
			clientY: event.clientY,
			grid: event.currentTarget as HTMLDivElement,
			cellSize,
			horizontal,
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
		if (!horizontal || event.pointerType !== 'mouse') return;
		onhoverday(dayButton(event.target)?.id.slice(4) ?? gapDay(event, padding));
	}

	$effect(() => {
		cellSize;
		if (horizontal || !grid) return;
		const verticalGrid = grid;
		const updateColumns = () => {
			verticalColumns = getComputedStyle(verticalGrid).gridTemplateColumns.split(' ').length;
		};
		updateColumns();
		const observer = new ResizeObserver(updateColumns);
		observer.observe(verticalGrid);
		return () => observer.disconnect();
	});
</script>

<div class={horizontal ? 'horizontal-timeline' : 'vertical-timeline'}>
	{#if horizontal}
		<div
			class="horizontal-years"
			style:grid-template-columns={'repeat(' + weekCount + ', var(--cell))'}
		>
			{#each months as entry (entry.date)}
				<div class="horizontal-month-marker" style:grid-column={entry.column}>
					{#if entry.year !== undefined}
						<h2 class:current-year={entry.year === yearOf(today)}>{entry.year}</h2>
					{/if}
					{#if entry.label}<time datetime={entry.date.slice(0, 7)}>{entry.label}</time>{/if}
				</div>
			{/each}
		</div>
		<div class="weekday-labels" aria-hidden="true">
			{#each weekdays as weekday}<span>{weekday}</span>{/each}
		</div>
	{:else}
		<div class="vertical-years">
			{#each years as entry (entry.year)}
				<h2
					class:current-year={entry.year === yearOf(today)}
					style:top={'calc(' +
						Math.floor(entry.offset / verticalColumns) +
						' * (var(--cell) + var(--gap)))'}
				>
					{entry.year}
				</h2>
			{/each}
		</div>
	{/if}
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions (Day buttons already handle keyboard selection.) -->
	<div
		class={horizontal ? 'horizontal-days' : 'vertical-days'}
		bind:this={grid}
		role="group"
		aria-label={horizontal ? 'Days aligned by weekday' : 'Days in date order'}
		style:grid-template-columns={horizontal ? 'repeat(' + weekCount + ', var(--cell))' : undefined}
		onclick={(event) => selectGap(event, horizontal ? padding : 0)}
		onpointermove={(event) => hoverGrid(event, padding)}
		onpointerleave={() => {
			if (horizontal) onhoverday();
		}}
	>
		{#if horizontal}
			{#each Array(padding) as _, index (index)}<span aria-hidden="true"></span>{/each}
		{/if}
		{#each days as day (day.key)}
			<DaySquare
				{day}
				{today}
				{selected}
				emoji={emojis[day.key] ?? ''}
				eraColors={horizontal ? eraColors?.[day.key] : undefined}
				inRange={horizontal && markRange && day.key >= markRange[0] && day.key <= markRange[1]}
				{onSelect}
				{onNavigate}
				horizontalStep={horizontal ? 7 : 1}
				verticalStep={horizontal ? 1 : verticalColumns}
			/>
		{/each}
	</div>
	{#if hours}
		<WeeklyHours
			data={hours}
			{today}
			{hoveredWeekIndex}
			onweekhover={(week) => (chartWeek = week)}
		/>
	{/if}
</div>

<style>
	.vertical-timeline {
		display: grid;
		grid-template-columns: 48px minmax(0, 1fr);
		padding: 12px;
	}
	.vertical-years {
		position: relative;
	}
	.vertical-years h2 {
		position: absolute;
		left: 0;
		margin: 0;
		font-size: 13px;
		font-weight: 500;
		font-variant-numeric: tabular-nums;
		line-height: var(--cell);
	}
	.vertical-years .current-year {
		color: var(--accent);
		font-weight: 750;
	}
	.vertical-days {
		display: grid;
		grid-template-columns: repeat(auto-fill, var(--cell));
		grid-auto-rows: var(--cell);
		gap: var(--gap);
	}
	@media (max-width: 560px) {
		.vertical-timeline {
			padding-inline: 8px;
		}
	}
	.horizontal-timeline {
		--month-row-height: 14px;
		--weekday-gutter: 30px;
		display: grid;
		grid-template-columns: var(--weekday-gutter) max-content;
		grid-template-rows: var(--month-row-height) auto;
		width: max-content;
		min-width: 100%;
		padding: 2px 12px 12px;
	}
	.horizontal-years {
		--tick-start: calc((var(--cell) - 1px) / 2);
		--tick-end: calc((var(--cell) + 1px) / 2);
		grid-column: 2;
		grid-row: 1;
		display: grid;
		column-gap: var(--gap);
		overflow: clip;
		background: repeating-linear-gradient(
				to right,
				transparent 0 var(--tick-start),
				color-mix(in srgb, var(--muted) 48%, transparent) var(--tick-start) var(--tick-end),
				transparent var(--tick-end) calc(var(--cell) + var(--gap))
			)
			left center / 100% 5px no-repeat;
	}
	.horizontal-month-marker {
		grid-row: 1;
		align-self: start;
		width: max-content;
		line-height: 12px;
	}
	.horizontal-month-marker :is(time, h2) {
		background: var(--paper);
	}
	.horizontal-month-marker:has(time) {
		position: relative;
		justify-self: center;
	}
	.horizontal-month-marker:has(time) h2 {
		position: absolute;
		inset-block-start: 0;
		inset-inline-end: calc(100% + 4px);
	}
	.horizontal-month-marker:first-child:has(time) h2 {
		inset-inline: calc(100% + 4px) auto;
	}
	.horizontal-years h2 {
		margin: 0;
		font-size: 9px;
		font-weight: 500;
		font-variant-numeric: tabular-nums;
		line-height: inherit;
		opacity: 0.63;
	}
	.horizontal-month-marker time {
		display: block;
		color: var(--muted);
		font-size: 8px;
		white-space: nowrap;
	}
	.horizontal-years .current-year {
		color: var(--accent);
		font-weight: 750;
	}
	.weekday-labels {
		grid-column: 1;
		grid-row: 2;
		display: grid;
		grid-template-rows: repeat(7, var(--cell));
		gap: var(--gap);
		position: sticky;
		left: 0;
		background: var(--paper);
		z-index: 4;
		font-size: 9px;
		line-height: var(--cell);
		color: var(--muted);
	}
	.weekday-labels::before {
		content: '';
		position: absolute;
		inset-inline: 0;
		inset-block-end: 100%;
		block-size: var(--month-row-height);
		background: inherit;
	}
	.horizontal-days {
		grid-column: 2;
		grid-row: 2;
		display: grid;
		grid-template-rows: repeat(7, var(--cell));
		grid-auto-flow: column;
		gap: var(--gap);
	}
	@media (max-width: 560px) {
		.horizontal-timeline {
			padding-inline: 8px;
		}
	}
</style>
