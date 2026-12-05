<script lang="ts">
	import { onMount } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { fade } from 'svelte/transition';
	import type { DateKey } from '../calendar';
	import type { Era, EraDays } from '../eras';
	import { readStorage, writeStorage } from '../storage';
	import {
		regularHourColor,
		hoursDotCenters,
		timelineHours,
		hoursColumns,
		hoursScale,
		WEEKLY_HOURS_WIDGETS_KEY
	} from '../timeline-hours';
	import { periodStart, type TimelinePeriod } from '../timeline-period';
	import { HOUR_WIDGETS, type HourWidgetData } from '../widgets';
	import VisibilityDropdown from './VisibilityDropdown.svelte';
	import TimelineHoursTooltip from './TimelineHoursTooltip.svelte';

	let {
		eras = [],
		eraDays,
		widgetData,
		firstDay,
		lastDay,
		period,
		today,
		hoveredDay,
		firstColumn,
		lastColumn,
		cell,
		pitch
	}: {
		eras?: Era[];
		eraDays: EraDays;
		widgetData: HourWidgetData;
		firstDay: DateKey;
		lastDay: DateKey;
		period: TimelinePeriod;
		today: DateKey;
		hoveredDay?: DateKey;
		firstColumn: number;
		lastColumn: number;
		cell: number;
		pitch: number;
	} = $props();

	const hourWidgetGroups = [
		{
			options: HOUR_WIDGETS.map(({ id, name, chartPalette }) => ({
				id,
				name,
				color: regularHourColor(chartPalette)
			}))
		}
	];
	let visibleHourWidgetIds = $state(new Set<string>());
	const hourWidgets = $derived(HOUR_WIDGETS.filter(({ id }) => visibleHourWidgetIds.has(id)));
	const sleep = $derived(widgetData.sleep);
	const time = $derived(widgetData.time);
	const automated = $derived(widgetData.automated);
	const data = $derived(
		hourWidgets.length || eras.some((era) => era.linkedValue === 'hours')
			? timelineHours(
					eras,
					eraDays,
					hourWidgets.length ? { sleep, time, automated } : undefined,
					hourWidgets,
					firstDay,
					lastDay,
					period
				)
			: undefined
	);

	function setVisibleHourWidgets(ids: Iterable<string>) {
		visibleHourWidgetIds = new Set(ids);
		writeStorage(WEEKLY_HOURS_WIDGETS_KEY, [...visibleHourWidgetIds].join(','));
		clearHover();
	}

	function toggleHourWidget(id: string) {
		const next = new Set(visibleHourWidgetIds);
		if (!next.delete(id)) next.add(id);
		setVisibleHourWidgets(next);
	}

	const id = $props.id();
	const dots = `url(#${id}-dots)`;
	const stripes = `url(#${id}-stripes)`;
	const dotSpacing = 6;
	const dotRadius = 1;
	const dotCenters = $derived(hoursDotCenters(cell, dotSpacing));
	const height = 200;
	const inset = 9;
	const motion = new MediaQuery('prefers-reduced-motion: no-preference');
	const hoverDuration = $derived(motion.current ? 120 : 0);
	const scale = $derived(hoursScale(data?.totals ?? [], height, inset));
	const bottom = $derived(scale.bottom);
	const ticks = $derived(scale.ticks);
	const pixelsPerMinute = $derived(scale.pixelsPerMinute);
	const currentPeriod = $derived(periodStart(today, period));
	const columnsPerChunk = 16;
	const start = $derived(Math.floor(firstColumn / columnsPerChunk) * columnsPerChunk);
	const end = $derived(
		Math.min(Math.ceil(lastColumn / columnsPerChunk) * columnsPerChunk, data?.dates.length ?? 0)
	);
	const columns = $derived(
		data ? hoursColumns(data, start, end, bottom, pixelsPerMinute, currentPeriod) : []
	);

	let chart: HTMLDivElement;
	let pointer = $state<{ index: number; x: number; y: number; barY?: number }>();
	const pointerIndex = $derived(pointer?.index);
	const hoveredPeriodIndex = $derived(
		data
			? (pointerIndex ??
					(hoveredDay ? data.dates.indexOf(periodStart(hoveredDay, period)) : -1))
			: -1
	);
	const hoveredColumn = $derived(columns.find(({ index }) => index === pointerIndex));
	const hoveredSegment = $derived.by(() => {
		const y = pointer?.barY;
		return y === undefined
			? undefined
			: hoveredColumn?.bars.find((bar) => y >= bar.y && y < bar.y + bar.height);
	});

	function clearHover() {
		pointer = undefined;
	}
	$effect(() => {
		period;
		clearHover();
	});

	onMount(() => {
		const storedHours = readStorage(WEEKLY_HOURS_WIDGETS_KEY)?.split(',') ?? [];
		visibleHourWidgetIds = new Set(
			HOUR_WIDGETS.filter(({ id }) => storedHours.includes(id)).map(({ id }) => id)
		);
		const viewport = chart.closest('.timeline-scroll');
		viewport?.addEventListener('scroll', clearHover, { passive: true });
		return () => viewport?.removeEventListener('scroll', clearHover);
	});

	function hoverColumn(event: PointerEvent & { currentTarget: HTMLDivElement }) {
		if (event.pointerType !== 'mouse') return;
		const { left, top } = event.currentTarget.getBoundingClientRect();
		const x = event.clientX - left;
		const index = Math.floor((x + (pitch - cell) / 2) / pitch);
		const barX = x - index * pitch;
		pointer = {
			index,
			x: event.clientX,
			y: event.clientY,
			barY: barX >= 0 && barX < cell ? event.clientY - top : undefined
		};
	}
</script>

{#if data}
	<div class="timeline-axis hours-scale" style:--inset={inset + 'px'} aria-hidden="true">
		{#each ticks as hours (hours)}
			<span>{hours}h</span>
		{/each}
	</div>
{/if}
<div class="hours-chart" bind:this={chart} style:--inset={inset + 'px'}>
	<div class="hours-filter">
		<VisibilityDropdown
			label={hourWidgets.length ? `Other hours (${hourWidgets.length})` : 'Other hours'}
			accessibleLabel="Chart time sources"
			panelLabel="Visible time sources"
			portal
			groups={hourWidgetGroups}
			visibleIds={visibleHourWidgetIds}
			onreset={() => setVisibleHourWidgets(HOUR_WIDGETS.map(({ id }) => id))}
			onclear={() => setVisibleHourWidgets([])}
			ontoggle={toggleHourWidget}
			onisolate={(id) => setVisibleHourWidgets([id])}
		/>
	</div>
	{#each hoveredPeriodIndex >= 0 ? [hoveredPeriodIndex] : [] as index (index)}
		<div
			class="hours-week-hover"
			style:--week-index={index}
			aria-hidden="true"
			transition:fade={{ duration: hoverDuration }}
		></div>
	{/each}
	{#if data}
		<div
			class="hours-plot"
			role="img"
			aria-label={period === 'day' ? 'Daily hours' : 'Weekly hours'}
			style:height={height + 'px'}
			onpointermove={hoverColumn}
			onpointerleave={clearHover}
		>
			<svg width="100%" {height} aria-hidden="true">
				<defs>
					<pattern id={id + '-dots'} width={cell} height={dotSpacing} patternUnits="userSpaceOnUse">
						{#each dotCenters as cx (cx)}
							<circle {cx} cy={dotSpacing / 2} r={dotRadius} fill="var(--ink)" opacity="0.34" />
						{/each}
					</pattern>
					<pattern
						id={id + '-stripes'}
						width="7"
						height="7"
						patternUnits="userSpaceOnUse"
						patternTransform="rotate(-45)"
					>
						<rect width="2" height="7" fill="white" opacity="0.16" />
					</pattern>
				</defs>
				{#each ticks as hours (hours)}
					{@const y = Math.floor(bottom - hours * 60 * pixelsPerMinute) + 0.5}
					<line x1="0" x2="100%" y1={y} y2={y} stroke="var(--line)" />
				{/each}
				{#each columns as column (data.dates[column.index])}
					{@const x = column.index * pitch}
					{#each column.bars as bar (bar.id)}
						<rect {x} y={bar.y} width={cell} height={bar.height} fill={bar.color} />
						{#if bar.regular && bar.height >= 4 * dotRadius}
							{@const patternHeight = Math.max(1, Math.floor(bar.height / dotSpacing)) * dotSpacing}
							{@const dottedHeight = Math.min(bar.height, patternHeight)}
							<rect
								x="0"
								y={(patternHeight - dottedHeight) / 2}
								width={cell}
								height={dottedHeight}
								transform={`translate(${x} ${bar.y + (bar.height - patternHeight) / 2})`}
								fill={dots}
							/>
						{:else if !bar.regular && column.current}
							<rect {x} y={bar.y} width={cell} height={bar.height} fill={stripes} />
						{/if}
					{/each}
					{#if column.current && column.regularTop < bottom}
						<rect
							{x}
							y={column.regularTop}
							width={cell}
							height={bottom - column.regularTop}
							fill={stripes}
						/>
					{/if}
				{/each}
				{#if hoveredColumn && hoveredSegment}
					{@const stroke = Math.min(1, hoveredSegment.height / 2)}
					<rect
						class="hours-segment-hover"
						x={hoveredColumn.index * pitch + stroke / 2}
						y={hoveredSegment.y + stroke / 2}
						width={cell - stroke}
						height={hoveredSegment.height - stroke}
						stroke-width={stroke}
					/>
				{/if}
			</svg>
		</div>
	{/if}
	{#if pointer && data && hoveredColumn}
		<TimelineHoursTooltip
			{pointer}
			date={data.dates[hoveredColumn.index]}
			{period}
			current={hoveredColumn.current}
			bars={hoveredColumn.bars}
			totalMinutes={data.totals[hoveredColumn.index]}
			highlightedId={hoveredSegment?.id}
			duration={hoverDuration}
		/>
	{/if}
</div>

<style>
	.hours-scale,
	.hours-chart {
		grid-row: 4;
		margin-top: 6px;
	}
	.hours-scale {
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		padding-block: calc(var(--inset) - 7px);
		line-height: 14px;
		font-variant-numeric: tabular-nums;
	}
	.hours-chart {
		grid-column: 2;
		min-width: 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		position: relative;
	}
	.hours-filter,
	.hours-plot {
		grid-area: 1 / 1;
	}
	.hours-filter {
		position: sticky;
		inset-inline-start: calc(var(--weekday-gutter) + 4px);
		z-index: 5;
		place-self: start;
		margin-block-start: 4px;
		margin-inline-start: 4px;
	}
	.hours-plot {
		position: relative;
	}
	.hours-plot svg {
		display: block;
	}
	.hours-week-hover {
		position: absolute;
		inset-inline-start: 0;
		inset-block: var(--inset);
		width: var(--cell);
		translate: calc(var(--week-index) * (var(--cell) + var(--gap)));
		background: color-mix(in srgb, var(--ink) 10%, transparent);
		pointer-events: none;
	}
	.hours-segment-hover {
		fill: color-mix(in srgb, var(--paper) 16%, transparent);
		stroke: color-mix(in srgb, var(--ink) 65%, transparent);
		pointer-events: none;
	}
</style>
