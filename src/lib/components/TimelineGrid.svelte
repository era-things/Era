<script lang="ts">
	import { yearOf, type DateKey } from '../calendar';
	import type { EraSummary } from '../calendar-view';
	import type { Era, EraDays } from '../eras';
	import type { Location, LocationDays } from '../locations';
	import { timelineEraColors } from '../timeline-eras';
	import { timelineLocationBands } from '../timeline-locations';
	import {
		TIMELINE_GAP,
		limitTimelineRange,
		timelineLayout,
		timelineMonths,
		timelineRange,
		timelineYears,
		type TimelineLayout,
		type TimelineWindow
	} from '../timeline-grid';
	import { timelineOffset } from '../timeline-position';
	import type { ViewMode } from '../view-state';
	import type { CalendarData } from '../data-export';
	import DaySquare from './DaySquare.svelte';
	import WeeklyHours from './WeeklyHours.svelte';
	import WeeklyTrends from './WeeklyTrends.svelte';

	const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

	let {
		firstYear,
		dayLimit,
		today,
		selected,
		focusedDay,
		hoveredDay,
		mode,
		cellSize,
		displayedEmoji,
		eras,
		eraDays,
		eraSummaries,
		locations = [],
		locationDays = {},
		widgetData,
		markRange,
		onSelect,
		onhoverday,
		onNavigate
	}: {
		firstYear: number;
		dayLimit?: number;
		today: DateKey;
		selected: DateKey;
		focusedDay?: DateKey;
		hoveredDay?: DateKey;
		mode: ViewMode;
		cellSize: number;
		displayedEmoji: (day: DateKey) => string;
		eras: Era[];
		eraDays: EraDays;
		eraSummaries: Record<string, EraSummary>;
		locations?: Location[];
		locationDays?: LocationDays;
		widgetData: CalendarData;
		markRange?: readonly [DateKey, DateKey];
		onSelect: (key: DateKey, extend?: boolean) => void;
		onhoverday: (key?: DateKey) => void;
		onNavigate: (key: DateKey, offset: number) => void;
	} = $props();

	let grid = $state<HTMLDivElement>();
	let verticalColumns = $state(28);
	const horizontal = $derived(mode === 'horizontal');
	const decade = $derived(timelineRange(firstYear));
	const range = $derived(dayLimit === undefined ? decade : limitTimelineRange(decade, dayLimit, selected, today));
	const layout = $derived(timelineLayout(range, horizontal, cellSize, verticalColumns));
	let start = $state(0);
	let end = $state(0);
	let visibleFirstColumn = $state(0);
	let visibleLastColumn = $state(0);
	let windowLayout: TimelineLayout | undefined;
	let currentWindow: TimelineWindow | undefined;
	function pinnedIndex(day: DateKey | undefined) {
		if (!day || day < range.first || day > range.last) return;
		const index = layout.indexOf(day);
		if (index < start || index >= end) return index;
	}
	const selectedIndex = $derived(pinnedIndex(selected));
	const todayIndex = $derived(pinnedIndex(today));
	const focusedIndex = $derived(pinnedIndex(focusedDay));
	const dayIndices = $derived.by(() => {
		const indices: number[] = [];
		const clampedStart = Math.min(start, layout.count);
		const clampedEnd = Math.min(end, layout.count);
		const pinned: number[] = [];
		for (const index of [selectedIndex, todayIndex, focusedIndex]) {
			if (index !== undefined && !pinned.includes(index)) pinned.push(index);
		}
		pinned.sort((a, b) => a - b);
		let p = 0;
		while (p < pinned.length && pinned[p] < clampedStart) indices.push(pinned[p++]);
		for (let i = clampedStart; i < clampedEnd; i++) indices.push(i);
		while (p < pinned.length) indices.push(pinned[p++]);
		return indices;
	});
	const years = $derived(timelineYears(range));
	const months = $derived(timelineMonths(range, layout.padding));
	const eraColors = $derived(eras.length ? timelineEraColors(eras, eraDays, eraSummaries) : undefined);
	const locationNames = $derived(new Map(locations.map((item) => [item.id, item.name])));
	const locationBands = $derived(
		timelineLocationBands(
			layout,
			locations,
			locationDays,
			today,
			Math.min(start, layout.count),
			Math.min(end, layout.count)
		)
	);

	function dayButton(target: EventTarget | null) {
		return target instanceof Element ? target.closest<HTMLButtonElement>('.day') : null;
	}

	function gapDay(event: MouseEvent) {
		return layout.nearest(event.offsetX, event.offsetY);
	}

	function selectGap(event: MouseEvent) {
		if (dayButton(event.target)) return;
		const day = gapDay(event);
		if (!day) return;
		(event.currentTarget as HTMLDivElement)
			.querySelector<HTMLButtonElement>('#day-' + day)
			?.focus({ preventScroll: true });
		onSelect(day, event.shiftKey);
	}

	function hoverGrid(event: PointerEvent) {
		if (event.pointerType !== 'mouse') return;
		onhoverday(dayButton(event.target)?.id.slice(4) ?? gapDay(event));
	}

	export function measure() {
		if (!grid || horizontal) return;
		verticalColumns = Math.max(1, Math.floor((grid.getBoundingClientRect().width + TIMELINE_GAP) / layout.pitch));
	}

	export function geometry() {
		return grid && { grid, layout };
	}

	export function updateWindow(viewport: HTMLElement, offset = timelineOffset(viewport, grid!)) {
		if (!grid) return;
		if (horizontal) {
			visibleFirstColumn = Math.max(0, Math.floor((-offset.x + 30) / layout.pitch));
			visibleLastColumn = Math.min(
				layout.cols,
				Math.ceil((-offset.x + viewport.clientWidth) / layout.pitch)
			);
		}
		const next = layout.window(
			horizontal ? -offset.x : -offset.y,
			horizontal ? viewport.clientWidth : viewport.clientHeight,
			windowLayout === layout ? currentWindow : undefined
		);
		if (windowLayout === layout && next === currentWindow) return;
		windowLayout = layout;
		currentWindow = next;
		start = next.start;
		end = next.end;
	}
</script>

<div class={horizontal ? 'horizontal-timeline' : 'vertical-timeline'}>
	{#if horizontal}
		<div
			class="horizontal-years"
			style:grid-template-columns={'repeat(' + layout.cols + ', var(--cell))'}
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
		style:width={horizontal ? layout.cols * layout.pitch - TIMELINE_GAP + 'px' : undefined}
		style:height={layout.rows * layout.pitch - TIMELINE_GAP + 'px'}
		onclick={selectGap}
		onpointermove={hoverGrid}
		onpointerleave={() => onhoverday()}
	>
		{#if locationBands.length}
			<svg class="location-layer" aria-hidden="true">
				{#each locationBands as band (band.key)}
					<path
						d={band.path}
						fill={band.fill}
						fill-rule="evenodd"
						stroke={band.stroke}
						stroke-width="1.25"
						stroke-linejoin="round"
					/>
				{/each}
			</svg>
		{/if}
		{#each dayIndices as index (layout.dayAt(index))}
			{@const day = layout.dayAt(index)}
			{@const position = layout.cellAt(index)}
			{@const locId = locationDays[day]}
			<DaySquare
				{day}
				x={position.column * layout.pitch}
				y={position.row * layout.pitch}
				{today}
				{selected}
				emoji={displayedEmoji(day)}
				locationName={locId ? locationNames.get(locId) : undefined}
				eraColors={eraColors?.[day]}
				inRange={markRange && day >= markRange[0] && day <= markRange[1]}
				{onSelect}
				{onNavigate}
				horizontalStep={horizontal ? 7 : 1}
				verticalStep={horizontal ? 1 : verticalColumns}
			/>
		{/each}
	</div>
	{#if horizontal}
		<WeeklyHours
			{eras}
			{eraDays}
			{widgetData}
			firstDay={range.first}
			lastDay={range.last}
			{today}
			{hoveredDay}
			firstColumn={layout.cellAt(start).column}
			lastColumn={end > start ? layout.cellAt(end - 1).column + 1 : 0}
			cell={layout.cell}
			pitch={layout.pitch}
		/>
		<WeeklyTrends
			{eras}
			{eraDays}
			trendData={widgetData}
			measures={widgetData.measures}
			firstDay={range.first}
			lastDay={range.last}
			{today}
			{hoveredDay}
			firstColumn={layout.cellAt(start).column}
			lastColumn={end > start ? layout.cellAt(end - 1).column + 1 : 0}
			{visibleFirstColumn}
			{visibleLastColumn}
			cell={layout.cell}
			pitch={layout.pitch}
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
	.vertical-years h2,
	.horizontal-years h2 {
		font-weight: 500;
		font-variant-numeric: tabular-nums;
	}
	.vertical-years h2 {
		position: absolute;
		left: 0;
		font-size: 13px;
		line-height: var(--cell);
	}
	:is(.vertical-years, .horizontal-years) .current-year {
		color: var(--accent);
		font-weight: 750;
	}
	.vertical-days,
	.horizontal-days {
		position: relative;
		contain: layout style;
	}
	.location-layer {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
		z-index: 0;
		pointer-events: none;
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
		font-size: 9px;
		line-height: inherit;
		opacity: 0.63;
	}
	.horizontal-month-marker time {
		display: block;
		color: var(--muted);
		font-size: 8px;
		white-space: nowrap;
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
	}
	@media (max-width: 560px) {
		.vertical-timeline,
		.horizontal-timeline {
			padding-inline: 8px;
		}
	}
</style>
