<script lang="ts">
	import { backdropCellColor } from '../backdrop-color';
	import { asDate, shortMonthFormat, yearOf, type DateKey } from '../calendar';
	import type { Era, EraDays } from '../eras';
	import { backdropPalette, type Backdrop, type BackdropDays } from '../backdrops';
	import { reminderMarksTimeline, type Reminder } from '../reminders';
	import { timelineEraLabelsForDays, timelineEraValueReaders } from '../timeline-eras';
	import { timelineBackdropBands } from '../timeline-backdrops';
	import {
		TIMELINE_GAP,
		TIMELINE_GUTTER,
		limitTimelineRange,
		timelineLayout,
		timelineMonths,
		timelineRange,
		timelineYears,
		type TimelineLayout,
		type TimelineWindow
	} from '../timeline-grid';
	import { timelineOffset } from '../timeline-position';
	import { timelinePeriods, type TimelinePeriod } from '../timeline-period';
	import type { ViewMode } from '../view-state';
	import type { CalendarData } from '../data-export';
	import DaySquare from './DaySquare.svelte';
	import EraGantt from './EraGantt.svelte';
	import TimelineHours from './TimelineHours.svelte';
	import TimelineTrends from './TimelineTrends.svelte';

	const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

	let {
		firstYear,
		dayLimit,
		today,
		selected,
		focusedDay,
		hoveredDay,
		mode,
		period,
		cellSize,
		timelineReminders = [],
		eras,
		eraDays,
		backdrops = [],
		backdropDays = {},
		widgetData,
		markRange,
		onSelect,
		onSelectEra,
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
		period: TimelinePeriod;
		cellSize: number;
		timelineReminders?: readonly Reminder[];
		eras: Era[];
		eraDays: EraDays;
		backdrops?: Backdrop[];
		backdropDays?: BackdropDays;
		widgetData: CalendarData;
		markRange?: readonly [DateKey, DateKey];
		onSelect: (key: DateKey, extend?: boolean) => void;
		onSelectEra: (id: string) => void;
		onhoverday: (key?: DateKey) => void;
		onNavigate: (key: DateKey, offset: number) => void;
	} = $props();

	let grid = $state<HTMLDivElement>();
	let gridWidth = $state(0);
	const horizontal = $derived(mode === 'horizontal');
	const daily = $derived(horizontal && period === 'day');
	const verticalColumns = $derived(
		gridWidth
			? Math.max(1, Math.floor((gridWidth + TIMELINE_GAP) / (cellSize + TIMELINE_GAP)))
			: 28
	);
	const backdropColorSettings = $derived(widgetData.backdropColor);
	const decade = $derived(timelineRange(firstYear));
	const range = $derived(
		dayLimit === undefined ? decade : limitTimelineRange(decade, dayLimit, selected, today)
	);
	const reminderDays = $derived.by(() => {
		const set = new Set<DateKey>();
		if (!timelineReminders.length) return set;
		for (const day of range.days) {
			if (timelineReminders.some((reminder) => reminderMarksTimeline(reminder, day, today)))
				set.add(day);
		}
		return set;
	});
	const layout = $derived(timelineLayout(range, horizontal, cellSize, verticalColumns, period));
	const periods = $derived(
		horizontal ? timelinePeriods(range.first, range.last, period, range.days) : undefined
	);
	const hourData = $derived({
		sleep: widgetData.sleep,
		time: widgetData.time,
		automated: widgetData.automated
	});
	const trendData = $derived({
		counters: widgetData.counters,
		nutrition: widgetData.nutrition,
		sleep: widgetData.sleep,
		automated: widgetData.automated,
		measures: widgetData.measures
	});
	const eraWidgetData = $derived({
		counters: widgetData.counters,
		sleep: widgetData.sleep,
		time: widgetData.time,
		automated: widgetData.automated,
		githubActivity: widgetData.githubActivity
	});
	let start = $state(0);
	let end = $state(0);
	let visibleLeft = $state(0);
	let visibleRight = $state(0);
	let animateRows = $state(false);
	const visibleFirstColumn = $derived(Math.max(0, Math.floor(visibleLeft / layout.pitch)));
	const visibleLastColumn = $derived(Math.min(layout.cols, Math.ceil(visibleRight / layout.pitch)));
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
	const mountedDates = $derived(dayIndices.map((index) => layout.dayAt(index)));
	const years = $derived(timelineYears(range));
	const months = $derived(horizontal && !daily ? timelineMonths(range, layout) : []);
	const eraReaders = $derived(
		eras.length ? timelineEraValueReaders(eras, eraWidgetData) : undefined
	);
	const eraLabels = $derived(
		eraReaders ? timelineEraLabelsForDays(eraReaders, eraDays, mountedDates) : undefined
	);
	const backdropStyles = $derived(
		new Map(
			backdrops.map((item) => [item.id, { name: item.name, color: backdropPalette(item).medium }])
		)
	);
	const backdropBands = $derived(
		timelineBackdropBands(
			layout,
			backdrops,
			backdropDays,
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
		if (!grid || horizontal) return false;
		const next = grid.getBoundingClientRect().width;
		if (next === gridWidth) return false;
		gridWidth = next;
		return true;
	}

	export function geometry() {
		return grid && { grid, layout };
	}

	export function updateWindow(
		viewport: HTMLElement,
		offset = timelineOffset(viewport, grid!),
		animate = false
	) {
		if (!grid) return;
		if (horizontal) {
			animateRows = animate;
			visibleLeft = TIMELINE_GUTTER - offset.x;
			visibleRight = viewport.clientWidth - offset.x;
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

<div
	class={horizontal ? 'horizontal-timeline' : 'vertical-timeline'}
	class:daily-timeline={daily}
	style:--weekday-gutter={horizontal ? TIMELINE_GUTTER + 'px' : undefined}
>
	{#if horizontal}
		<div
			class="horizontal-years"
			style:width={daily ? layout.cols * layout.pitch - TIMELINE_GAP + 'px' : undefined}
			style:grid-template-columns={daily ? undefined : 'repeat(' + layout.cols + ', var(--cell))'}
		>
			{#if daily}
				{#each dayIndices as index (layout.dayAt(index))}
					{@const date = layout.dayAt(index)}
					{@const day = Number(date.slice(-2))}
					<time
						class="horizontal-day-marker"
						class:current-day={date === today}
						style:left={index * layout.pitch + 'px'}
						datetime={date}
						aria-hidden="true"
					>
						{day === 1 ? shortMonthFormat.format(asDate(date)) : day}
					</time>
				{/each}
			{:else}
				{#each months as entry (entry.date)}
					<div class="horizontal-month-marker" style:grid-column={entry.column}>
						{#if entry.year !== undefined}
							<h2 class:current-year={entry.year === yearOf(today)}>{entry.year}</h2>
						{/if}
						{#if entry.label}<time datetime={entry.date.slice(0, 7)}>{entry.label}</time>{/if}
					</div>
				{/each}
			{/if}
		</div>
		<div class="timeline-axis calendar-gutter" class:weekday-labels={!daily} aria-hidden="true">
			{#if !daily}
				{#each weekdays as weekday}<span>{weekday}</span>{/each}
			{/if}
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
		aria-label={horizontal && !daily ? 'Days aligned by weekday' : 'Days in date order'}
		style:width={horizontal ? layout.cols * layout.pitch - TIMELINE_GAP + 'px' : undefined}
		style:height={layout.rows * layout.pitch - TIMELINE_GAP + 'px'}
		onclick={selectGap}
		onpointermove={hoverGrid}
		onpointerleave={() => onhoverday()}
	>
		{#if backdropBands.length}
			<svg class="backdrop-layer" aria-hidden="true">
				{#each backdropBands as band (band.key)}
					<path d={band.path} fill={band.fill} fill-rule="evenodd" />
				{/each}
			</svg>
		{/if}
		{#each dayIndices as index (layout.dayAt(index))}
			{@const day = layout.dayAt(index)}
			{@const position = layout.cellAt(index)}
			{@const backdropId = backdropDays[day]}
			{@const backdrop = backdropId ? backdropStyles.get(backdropId) : undefined}
			<DaySquare
				{day}
				x={position.column * layout.pitch}
				y={position.row * layout.pitch}
				{today}
				{selected}
				icon={widgetData.dayIcons[day]}
				reminderMarked={reminderDays.has(day)}
				backdropName={backdrop?.name}
				backdropColor={backdrop && backdropCellColor(backdrop.color, day, backdropColorSettings)}
				eraLabels={eraLabels?.[day]}
				inRange={markRange && day >= markRange[0] && day <= markRange[1]}
				{onSelect}
				{onNavigate}
				horizontalStep={horizontal ? layout.rows : 1}
				verticalStep={horizontal ? (daily ? 0 : 1) : verticalColumns}
			/>
		{/each}
	</div>
	{#if horizontal}
		<EraGantt
			row={3}
			{layout}
			{today}
			{visibleLeft}
			{visibleRight}
			{animateRows}
			onselect={onSelectEra}
		/>
		<TimelineHours
			row={4}
			{eras}
			{eraDays}
			widgetData={hourData}
			firstDay={range.first}
			lastDay={range.last}
			{periods}
			{period}
			{today}
			{hoveredDay}
			firstColumn={layout.cellAt(start).column}
			lastColumn={end > start ? layout.cellAt(end - 1).column + 1 : 0}
			cell={layout.cell}
			pitch={layout.pitch}
		/>
		<TimelineTrends
			startRow={5}
			{trendData}
			firstDay={range.first}
			lastDay={range.last}
			{periods}
			{period}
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
	.backdrop-layer {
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
		display: grid;
		grid-template-columns: var(--weekday-gutter) max-content;
		grid-template-rows: var(--month-row-height) auto;
		width: max-content;
		min-width: 100%;
		padding: 2px 12px 12px 0;
	}
	.horizontal-timeline > :global(.timeline-axis) {
		grid-column: 1;
		position: sticky;
		inset-inline-start: 0;
		z-index: 4;
		background: var(--paper);
		font-size: 9px;
		color: var(--muted);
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
	.daily-timeline {
		--month-row-height: calc(13px + var(--gap));
	}
	.daily-timeline .horizontal-years {
		position: relative;
		display: block;
		height: var(--month-row-height);
		background: none;
	}
	.horizontal-day-marker {
		position: absolute;
		inset-block-start: 0;
		width: var(--cell);
		text-align: center;
		white-space: nowrap;
		font-size: 9px;
		line-height: 12px;
		font-variant-numeric: tabular-nums;
		color: var(--muted);
	}
	.horizontal-day-marker.current-day {
		color: var(--ink);
		font-weight: 650;
	}
	.calendar-gutter {
		grid-row: 2;
	}
	.weekday-labels {
		display: grid;
		grid-template-rows: repeat(7, var(--cell));
		gap: var(--gap);
		line-height: var(--cell);
	}
	.calendar-gutter::before {
		content: '';
		position: absolute;
		inset-inline: 0;
		inset-block: calc(-1 * var(--month-row-height)) calc(1px - var(--gap));
		z-index: -1;
		background: inherit;
	}
	.horizontal-days {
		grid-column: 2;
		grid-row: 2;
	}
	@media (max-width: 560px) {
		.vertical-timeline {
			padding-inline: 8px;
		}
		.horizontal-timeline {
			padding-inline-end: 8px;
		}
	}
</style>
