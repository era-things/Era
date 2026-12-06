<script lang="ts">
	import { tick } from 'svelte';
	import { asDate, formatDate, relativeDay, shortMonthFormat, yearOf, type DateKey } from '../calendar';
	import type { Era, EraDays } from '../eras';
	import { eraIconLabel, eraIconName } from '../era-icons';
	import { backdropPalette, type Backdrop, type BackdropDays } from '../backdrops';
	import { reminderMarksTimeline, type Reminder } from '../reminders';
	import { timelineEraLabelsForDay, timelineEraValueReaders } from '../timeline-eras';
	import { timelineBackdropBands } from '../timeline-backdrops';
	import {
		ensureIconSpriteLoaded,
		resolveTheme,
		substituteThemeVars,
		timelineChunksForWindow
	} from '../timeline-canvas';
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
	import EraGantt from './EraGantt.svelte';
	import TimelineCanvasChunk from './TimelineCanvasChunk.svelte';
	import TimelineHours from './TimelineHours.svelte';
	import TimelineTrends from './TimelineTrends.svelte';

	const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

	let {
		firstYear,
		dayLimit,
		today,
		selected,
		hoveredDay,
		mode,
		period,
		cellSize,
		initialWidth = 0,
		scrolling = false,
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
		hoveredDay?: DateKey;
		mode: ViewMode;
		period: TimelinePeriod;
		cellSize: number;
		initialWidth?: number;
		scrolling?: boolean;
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
	let gridWidth = $state(initialWidth);
	let dpr = $state(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
	let spriteRevision = $state(0);

	$effect(() => {
		if (typeof window === 'undefined') return;
		const updateDpr = () => {
			const next = window.devicePixelRatio || 1;
			if (next !== dpr) dpr = next;
		};
		const mq = window.matchMedia(`(resolution: ${dpr}dppx)`);
		mq.addEventListener('change', updateDpr);
		window.addEventListener('resize', updateDpr);
		return () => {
			mq.removeEventListener('change', updateDpr);
			window.removeEventListener('resize', updateDpr);
		};
	});

	function requestIconSprite() {
		ensureIconSpriteLoaded(() => {
			spriteRevision++;
		});
	}

	const horizontal = $derived(mode === 'horizontal');
	const daily = $derived(horizontal && period === 'day');
	const verticalColumns = $derived(
		gridWidth
			? Math.max(1, Math.floor((gridWidth + TIMELINE_GAP) / (cellSize + TIMELINE_GAP)))
			: 28
	);
	const horizontalStep = $derived(horizontal ? (daily ? 1 : 7) : 1);
	const verticalStep = $derived(horizontal ? (daily ? 0 : 1) : verticalColumns);
	const backdropColorSettings = $derived(widgetData.backdropColor);
	const decade = $derived(timelineRange(firstYear));
	const range = $derived(
		dayLimit === undefined ? decade : limitTimelineRange(decade, dayLimit, selected, today)
	);
	const reminderCache = $derived.by(() => {
		timelineReminders;
		today;
		return new Map<DateKey, boolean>();
	});
	function isReminderMarked(day: DateKey) {
		if (!timelineReminders.length) return false;
		const cached = reminderCache.get(day);
		if (cached !== undefined) return cached;
		const marked = timelineReminders.some((reminder) => reminderMarksTimeline(reminder, day, today));
		reminderCache.set(day, marked);
		return marked;
	}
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
	let lastScrollOffset: number | undefined;

	const theme = $derived(resolveTheme(grid, widgetData.timelineColor));
	const years = $derived(timelineYears(range));
	const months = $derived(horizontal && !daily ? timelineMonths(range, layout) : []);
	const eraReaders = $derived(
		eras.length ? timelineEraValueReaders(eras, eraWidgetData) : undefined
	);
	const backdropStyles = $derived(
		new Map(
			backdrops.map((item) => [item.id, { name: item.name, color: backdropPalette(item).medium }])
		)
	);
	const backdropBands = $derived(
		timelineBackdropBands(layout, backdrops, backdropDays, today, 0, layout.count)
	);
	const backdropPaths = $derived.by(() => {
		if (!backdropBands.length || typeof Path2D === 'undefined') return [];
		return backdropBands.map((band) => ({
			path: new Path2D(band.path),
			fill: substituteThemeVars(band.fill, theme)
		}));
	});

	const chunks = $derived(
		timelineChunksForWindow(layout, Math.min(start, layout.count), Math.min(end, layout.count))
	);
	const dailyIndices = $derived.by(() => {
		if (!daily) return [];
		const clampedStart = Math.min(start, layout.count);
		const clampedEnd = Math.min(end, layout.count);
		const indices: number[] = [];
		for (let i = clampedStart; i < clampedEnd; i++) indices.push(i);
		return indices;
	});
	const markIndices = $derived.by(() => {
		if (!markRange) return undefined;
		const [from, to] = markRange;
		if (to < range.first || from > range.last) return undefined;
		return [
			Math.max(0, layout.indexOf(from)),
			Math.min(layout.count - 1, layout.indexOf(to))
		] as const;
	});
	const activeDay = $derived(
		selected >= range.first && selected <= range.last ? selected : range.first
	);
	const activeTile = $derived.by(() => {
		if (!layout.count) return undefined;
		const index = layout.indexOf(activeDay);
		const pos = layout.cellAt(index);
		const icon = widgetData.dayIcons[activeDay];
		const iconName = icon ? eraIconName(icon) : undefined;
		const backdropId = backdropDays[activeDay];
		const backdrop = backdropId ? backdropStyles.get(backdropId) : undefined;
		const reminderMarked = isReminderMarked(activeDay);
		const labels = eraReaders
			? timelineEraLabelsForDay(eraReaders, eraDays[activeDay], activeDay)
			: undefined;
		return {
			day: activeDay,
			x: pos.column * layout.pitch,
			y: pos.row * layout.pitch,
			future: activeDay > today,
			isToday: activeDay === today,
			inRange:
				markRange !== undefined && activeDay >= markRange[0] && activeDay <= markRange[1],
			label: dayAccessibleLabel(activeDay, iconName, reminderMarked, backdrop?.name, labels)
		};
	});
	const hoverTile = $derived.by(() => {
		if (scrolling || !hoveredDay || hoveredDay < range.first || hoveredDay > range.last)
			return undefined;
		const pos = layout.cellAt(layout.indexOf(hoveredDay));
		return {
			x: pos.column * layout.pitch,
			y: pos.row * layout.pitch,
			inRange:
				markRange !== undefined && hoveredDay >= markRange[0] && hoveredDay <= markRange[1]
		};
	});

	function dayAccessibleLabel(
		day: DateKey,
		iconName: string | undefined,
		reminderMarked: boolean,
		backdropName: string | undefined,
		eraLabels: string[] | undefined
	) {
		let text = `${formatDate(day)} · ${relativeDay(day, today)}`;
		if (iconName) text += ' · ' + eraIconLabel(iconName);
		if (reminderMarked) text += ' · Reminder';
		if (backdropName) text += ' · ' + backdropName;
		if (eraLabels) text += ' · ' + eraLabels.join(' · ');
		return text;
	}

	function dayButton(target: EventTarget | null) {
		return target instanceof Element ? target.closest<HTMLButtonElement>('.day') : null;
	}

	function dayAtOffset(x: number, y: number) {
		const { pitch, cell, cols, rows, padding, count } = layout;
		const col = Math.floor(x / pitch);
		const row = Math.floor(y / pitch);
		if (
			col >= 0 &&
			col < cols &&
			row >= 0 &&
			row < rows &&
			x - col * pitch < cell &&
			y - row * pitch < cell
		) {
			const stride = horizontal ? rows : cols;
			const index = (horizontal ? col * stride + row : row * stride + col) - padding;
			if (index >= 0 && index < count) return layout.dayAt(index);
		}
		return layout.nearest(x, y);
	}

	function handleGridClick(event: MouseEvent) {
		const button = dayButton(event.target);
		if (button) {
			onSelect(button.id.slice(4), event.shiftKey);
			return;
		}
		const day = dayAtOffset(event.offsetX, event.offsetY);
		if (!day) return;
		onSelect(day, event.shiftKey);
		const targetGrid = event.currentTarget as HTMLDivElement;
		void tick().then(() => {
			targetGrid
				.querySelector<HTMLButtonElement>('#day-' + day)
				?.focus({ preventScroll: true });
		});
	}

	function handleGridKeyDown(event: KeyboardEvent) {
		const button = dayButton(event.target);
		if (!button) return;
		const day = button.id.slice(4);
		let offset: number | undefined;
		switch (event.key) {
			case 'ArrowUp':
				offset = -verticalStep;
				break;
			case 'ArrowDown':
				offset = verticalStep;
				break;
			case 'ArrowLeft':
				offset = -horizontalStep;
				break;
			case 'ArrowRight':
				offset = horizontalStep;
				break;
			case 'Home':
				event.preventDefault();
				onNavigate(day.slice(0, 4) + '-01-01', 0);
				return;
			case 'End':
				event.preventDefault();
				onNavigate(day.slice(0, 4) + '-12-31', 0);
				return;
			default:
				return;
		}
		if (offset !== 0) {
			event.preventDefault();
			onNavigate(day, offset);
		}
	}

	function hoverGrid(event: PointerEvent) {
		if (scrolling || event.pointerType !== 'mouse') return;
		onhoverday(dayButton(event.target)?.id.slice(4) ?? dayAtOffset(event.offsetX, event.offsetY));
	}

	export function measure() {
		if (!grid || horizontal) return false;
		const next = grid.getBoundingClientRect().width;
		if (next === gridWidth) return false;
		gridWidth = next;
		return true;
	}

	export function measuredWidth() {
		return gridWidth;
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
		const axisOffset = horizontal ? -offset.x : -offset.y;
		const axisSize = horizontal ? viewport.clientWidth : viewport.clientHeight;
		const delta =
			windowLayout === layout && lastScrollOffset !== undefined ? axisOffset - lastScrollOffset : 0;
		lastScrollOffset = axisOffset;
		const lookahead =
			Math.abs(delta) > layout.pitch * 1.5
				? Math.min(horizontal ? 32 : 16, Math.ceil(Math.abs(delta) / layout.pitch) * 2)
				: 0;
		const extraBefore = delta < 0 ? lookahead : 0;
		const extraAfter = delta > 0 ? lookahead : 0;
		const next = layout.window(
			axisOffset,
			axisSize,
			windowLayout === layout ? currentWindow : undefined,
			extraBefore,
			extraAfter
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
				{#each dailyIndices as index (layout.dayAt(index))}
					{@const date = layout.dayAt(index)}
					{@const day = Number(date.slice(-2))}
					<time
						class="horizontal-day-marker"
						class:current-day={date === today}
						style:transform={`translate3d(${index * layout.pitch}px, 0, 0)`}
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
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions (Active day button and delegated grid clicks handle selection and arrow navigation.) -->
	<div
		class={horizontal ? 'horizontal-days' : 'vertical-days'}
		bind:this={grid}
		role="group"
		aria-label={horizontal && !daily ? 'Days aligned by weekday' : 'Days in date order'}
		data-first={range.first}
		data-last={range.last}
		data-count={layout.count}
		data-cols={layout.cols}
		data-rows={layout.rows}
		data-cell={layout.cell}
		data-pitch={layout.pitch}
		data-padding={layout.padding}
		data-horizontal={horizontal ? 'true' : 'false'}
		style:width={horizontal ? layout.cols * layout.pitch - TIMELINE_GAP + 'px' : undefined}
		style:height={layout.rows * layout.pitch - TIMELINE_GAP + 'px'}
		onclick={handleGridClick}
		onkeydown={handleGridKeyDown}
		onpointermove={hoverGrid}
		onpointerleave={() => onhoverday()}
	>
		{#each chunks as chunk (chunk.key)}
			{@const overlapsMark =
				markIndices !== undefined &&
				markIndices[1] >= chunk.start &&
				markIndices[0] < chunk.end}
			<TimelineCanvasChunk
				{chunk}
				{layout}
				{today}
				{theme}
				{dpr}
				{spriteRevision}
				{backdropPaths}
				{backdropStyles}
				{backdropColorSettings}
				{backdropDays}
				dayIcons={widgetData.dayIcons}
				{timelineReminders}
				{isReminderMarked}
				markStart={overlapsMark ? Math.max(chunk.start, markIndices![0]) : undefined}
				markEnd={overlapsMark ? Math.min(chunk.end - 1, markIndices![1]) : undefined}
				onMissingSprite={requestIconSprite}
			/>
		{/each}
		{#if hoverTile}
			<div
				class={['day-hover-tile', { 'range-day': hoverTile.inRange }]}
				aria-hidden="true"
				style:transform={`translate3d(${hoverTile.x}px, ${hoverTile.y}px, 0)`}
			></div>
		{/if}
		{#if activeTile}
			<button
				type="button"
				id={'day-' + activeTile.day}
				class={[
					'day-tile',
					'day',
					'active-day',
					'selected',
					{
						future: activeTile.future,
						today: activeTile.isToday,
						'range-day': activeTile.inRange
					}
				]}
				style:transform={`translate3d(${activeTile.x}px, ${activeTile.y}px, 0)`}
				aria-label={activeTile.label}
				aria-pressed="true"
				aria-current={activeTile.isToday ? 'date' : undefined}
				tabindex="0"
			></button>
		{/if}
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
			{scrolling}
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
			{scrolling}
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
		cursor: pointer;
	}
	.day {
		position: absolute;
		inset-block-start: 0;
		inset-inline-start: 0;
		z-index: 3;
		contain: size layout style;
		outline: 2px solid var(--ink);
		outline-offset: 1px;
	}
	.active-day {
		background: transparent;
		border-color: transparent;
		box-shadow: none;
	}
	.day-hover-tile {
		--pressed-shadow:
			0 0.5px 1px color-mix(in srgb, var(--ink) 14%, transparent),
			inset 0 0 0 var(--cell) color-mix(in srgb, var(--ink) 7%, transparent);
		position: absolute;
		inset-block-start: 0;
		inset-inline-start: 0;
		z-index: 2;
		width: var(--cell);
		height: var(--cell);
		border-radius: 3px;
		box-shadow: var(--pressed-shadow);
		pointer-events: none;
	}
	.day-hover-tile.range-day {
		box-shadow: inset 0 0 0 2px var(--accent), var(--pressed-shadow);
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
		inset-inline-start: 0;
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
