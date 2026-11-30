<script lang="ts">
	import { onMount } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { fade } from 'svelte/transition';
	import { addDays, asDate, monthDayFormat, weekdayOffset, type DateKey } from '../calendar';
	import { formatDuration } from '../duration';
	import type { Era, EraDays } from '../eras';
	import { readStorage, writeStorage } from '../storage';
	import { regularHourColor, weeklyHours, WEEKLY_HOURS_WIDGETS_KEY } from '../weekly-hours';
	import { HOUR_WIDGETS, type HourWidgetData } from '../widgets';
	import VisibilityDropdown from './VisibilityDropdown.svelte';

	let {
		eras = [],
		eraDays,
		widgetData,
		firstDay,
		lastDay,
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
			? weeklyHours(
					eras,
					eraDays,
					hourWidgets.length ? { sleep, time, automated } : undefined,
					hourWidgets,
					firstDay,
					lastDay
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
	const dotCenters = $derived.by(() => {
		const count = Math.max(1, Math.floor(cell / dotSpacing));
		const first = (cell - (count - 1) * dotSpacing) / 2;
		return Array.from({ length: count }, (_, index) => first + index * dotSpacing);
	});
	const height = 200;
	const inset = 9;
	const bottom = height - inset;
	const motion = new MediaQuery('prefers-reduced-motion: no-preference');
	const hoverDuration = $derived(motion.current ? 120 : 0);
	const interval = $derived(data ? Math.max(1, Math.ceil(Math.max(...data.totals) / 180)) : 1);
	const ticks = $derived([3 * interval, 2 * interval, interval, 0]);
	const pixelsPerMinute = $derived((height - 2 * inset) / (60 * ticks[0]));
	const currentMonday = $derived(addDays(today, -weekdayOffset(today)));
	const weeksPerChunk = 16;
	const start = $derived(Math.floor(firstColumn / weeksPerChunk) * weeksPerChunk);
	const end = $derived(
		Math.min(Math.ceil(lastColumn / weeksPerChunk) * weeksPerChunk, data?.weeks.length ?? 0)
	);
	const columns = $derived.by(() => {
		if (!data) return [];
		const weeks = [];
		for (let index = start; index < end; index++) {
			if (!data.totals[index]) continue;
			let y = bottom;
			let regularTop = bottom;
			const bars = [];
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
	});

	let chart: HTMLDivElement;
	let pointer = $state<{ index: number; x: number; y: number; barY?: number }>();
	let tooltipWidth = $state(0);
	let tooltipHeight = $state(0);
	const pointerIndex = $derived(pointer?.index);
	const hoveredWeekIndex = $derived(
		data
			? (pointerIndex ??
					(hoveredDay ? data.weeks.indexOf(addDays(hoveredDay, -weekdayOffset(hoveredDay))) : -1))
			: -1
	);
	const hoveredColumn = $derived(columns.find(({ index }) => index === pointerIndex));
	const hoveredSegment = $derived.by(() => {
		const y = pointer?.barY;
		return y === undefined
			? undefined
			: hoveredColumn?.bars.find((bar) => y >= bar.y && y < bar.y + bar.height);
	});
	const tooltipBars = $derived(hoveredColumn?.bars.toReversed() ?? []);

	function clearHover() {
		pointer = undefined;
	}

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
	<div class="hours-scale" style:--inset={inset + 'px'} aria-hidden="true">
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
			groups={hourWidgetGroups}
			visibleIds={visibleHourWidgetIds}
			onreset={() => setVisibleHourWidgets(HOUR_WIDGETS.map(({ id }) => id))}
			onclear={() => setVisibleHourWidgets([])}
			ontoggle={toggleHourWidget}
			onisolate={(id) => setVisibleHourWidgets([id])}
		/>
	</div>
	{#each hoveredWeekIndex >= 0 ? [hoveredWeekIndex] : [] as index (index)}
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
			aria-label="Weekly hours"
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
						<rect width="3" height="7" fill="white" opacity="0.32" />
					</pattern>
				</defs>
				{#each ticks as hours (hours)}
					{@const y = Math.floor(bottom - hours * 60 * pixelsPerMinute) + 0.5}
					<line x1="0" x2="100%" y1={y} y2={y} stroke="var(--line)" />
				{/each}
				{#each columns as column (data.weeks[column.index])}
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
		{@const week = data.weeks[hoveredColumn.index]}
		<div
			class="weekly-hours-tooltip"
			role="tooltip"
			bind:offsetWidth={tooltipWidth}
			bind:offsetHeight={tooltipHeight}
			style:left={Math.max(
				4,
				pointer.x + tooltipWidth + 12 > window.innerWidth
					? pointer.x - tooltipWidth - 12
					: pointer.x + 12
			) + 'px'}
			style:top={Math.max(4, pointer.y - tooltipHeight - 8) + 'px'}
			transition:fade={{ duration: hoverDuration }}
		>
			<strong>{monthDayFormat.formatRange(asDate(week), asDate(addDays(week, 6)))}</strong>
			{#if hoveredColumn.current}<div class="week-status">Week in progress</div>{/if}
			{#each tooltipBars as bar (bar.id)}
				<div class="tooltip-series" class:highlighted={hoveredSegment?.id === bar.id}>
					<span class="swatch" style:background={bar.color} aria-hidden="true"></span>{bar.name} · {formatDuration(
						bar.minutes
					)}
				</div>
			{/each}
			<div>Total · {formatDuration(data.totals[hoveredColumn.index])}</div>
		</div>
	{/if}
</div>

<style>
	.hours-scale,
	.hours-chart {
		grid-row: 3;
		margin-top: 6px;
	}
	.hours-scale {
		grid-column: 1;
		position: sticky;
		left: 0;
		z-index: 4;
		background: var(--paper);
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		padding-block: calc(var(--inset) - 7px);
		font-size: 9px;
		line-height: 14px;
		font-variant-numeric: tabular-nums;
		color: var(--muted);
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
	.weekly-hours-tooltip {
		position: fixed;
		z-index: 50;
		pointer-events: none;
		max-width: min(260px, 70vw);
		overflow-wrap: anywhere;
		padding: 8px 10px;
		border: 1px solid var(--line);
		border-radius: 4px;
		background: var(--paper);
		color: var(--ink);
		font-size: 12px;
		box-shadow: 0 2px 8px color-mix(in srgb, var(--ink) 12%, transparent);
	}
	.week-status {
		color: var(--muted);
	}
	.tooltip-series {
		margin-inline: -4px;
		padding-inline: 4px;
		border-radius: 3px;
	}
	.tooltip-series.highlighted {
		background: color-mix(in srgb, var(--ink) 8%, transparent);
	}
	.swatch {
		display: inline-block;
		width: 8px;
		height: 8px;
		border-radius: 50%;
		margin-inline-end: 6px;
	}
</style>
