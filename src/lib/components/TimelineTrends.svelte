<script lang="ts">
	import { onMount } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { fade } from 'svelte/transition';
	import type { DateKey } from '../calendar';
	import type { Era, EraDays } from '../eras';
	import type { MeasuresState } from '../measures';
	import { readStorage, writeStorage } from '../storage';
	import { periodStart, type TimelinePeriod } from '../timeline-period';
	import {
		DEFAULT_TREND_IDS,
		formatTrendTick,
		trendSeriesPlot,
		trendSources,
		timelineTrends,
		WEEKLY_TRENDS_KEY,
		type TrendDataInput
	} from '../timeline-trends';
	import VisibilityDropdown from './VisibilityDropdown.svelte';
	import TimelineTrendsTooltip, { type TrendTooltipItem } from './TimelineTrendsTooltip.svelte';

	let {
		eras = [],
		eraDays,
		trendData,
		measures,
		firstDay,
		lastDay,
		period,
		today,
		hoveredDay,
		firstColumn,
		lastColumn,
		visibleFirstColumn = firstColumn,
		visibleLastColumn = lastColumn,
		cell,
		pitch
	}: {
		eras?: Era[];
		eraDays: EraDays;
		trendData: Omit<TrendDataInput, 'eraDays' | 'measures'>;
		measures: MeasuresState;
		firstDay: DateKey;
		lastDay: DateKey;
		period: TimelinePeriod;
		today: DateKey;
		hoveredDay?: DateKey;
		firstColumn: number;
		lastColumn: number;
		visibleFirstColumn?: number;
		visibleLastColumn?: number;
		cell: number;
		pitch: number;
	} = $props();

	const sources = $derived(trendSources(eras, measures));
	const sourceGroups = $derived.by(() => {
		const metric = sources.filter((s) => s.group === 'metric');
		const measure = sources.filter((s) => s.group === 'measure');
		const era = sources.filter((s) => s.group === 'era');
		const toOptions = (list: typeof sources) =>
			list.map(({ id, name, color }) => ({ id, name, color }));
		return [
			{ options: toOptions(metric) },
			...(measure.length ? [{ label: 'Measures', options: toOptions(measure) }] : []),
			...(era.length ? [{ label: 'Eras', options: toOptions(era) }] : [])
		];
	});

	let selectedIds = $state(new Set<string>());

	const validSelectedIds = $derived(
		new Set(sources.filter((s) => selectedIds.has(s.id)).map((s) => s.id))
	);
	const activeSources = $derived(sources.filter((s) => validSelectedIds.has(s.id)));

	const trends = $derived(
		activeSources.length
			? timelineTrends(activeSources, { ...trendData, measures, eraDays }, firstDay, lastDay, period)
			: undefined
	);

	function setSelectedTrends(ids: Iterable<string>) {
		selectedIds = new Set(ids);
		writeStorage(WEEKLY_TRENDS_KEY, [...selectedIds].join(','));
		clearHover();
	}

	function toggleTrend(id: string) {
		const next = new Set(selectedIds);
		if (!next.delete(id)) next.add(id);
		setSelectedTrends(next);
	}

	const id = $props.id();
	const height = 200;
	const firstTop = 36;
	const top = 22;
	const bottom = height - 9;
	const motion = new MediaQuery('prefers-reduced-motion: no-preference');
	const hoverDuration = $derived(motion.current ? 120 : 0);
	const currentPeriod = $derived(periodStart(today, period));
	const columnsPerChunk = 16;
	const start = $derived(Math.floor(firstColumn / columnsPerChunk) * columnsPerChunk);
	const end = $derived(
		Math.min(Math.ceil(lastColumn / columnsPerChunk) * columnsPerChunk, trends?.dates.length ?? 0)
	);

	const scaleStart = $derived(
		visibleLastColumn > visibleFirstColumn ? visibleFirstColumn : start
	);
	const scaleEnd = $derived(
		visibleLastColumn > visibleFirstColumn
			? Math.min(visibleLastColumn, trends?.dates.length ?? visibleLastColumn)
			: end
	);

	const plots = $derived(
		trends
			? trends.series.map((series, index) =>
					trendSeriesPlot(
						series,
						trends.dates,
						start,
						end,
						index === 0 ? firstTop : top,
						bottom,
						cell,
						pitch,
						currentPeriod,
						scaleStart,
						scaleEnd
					)
				)
			: []
	);
	const dotRadius = $derived(Math.max(2, Math.min(3, cell * 0.125)));

	let pointer = $state<{ index: number; trackId: string; x: number; y: number; barY?: number }>();

	const hoveredPeriodIndex = $derived(
		trends
			? (pointer?.index ??
					(hoveredDay ? trends.dates.indexOf(periodStart(hoveredDay, period)) : -1))
			: -1
	);

	const hoveredPartKey = $derived.by(() => {
		if (!pointer || pointer.barY === undefined) return undefined;
		const plot = plots.find((p) => p.id === pointer!.trackId);
		const point = plot?.byColumn.get(pointer.index);
		const y = pointer.barY;
		return point?.barParts?.find((part) => y >= part.y && y < part.y + part.height)?.key;
	});

	const tooltipItems = $derived.by<TrendTooltipItem[]>(() => {
		if (!pointer) return [];
		const items: TrendTooltipItem[] = [];
		for (const plot of plots) {
			const point = plot.pointAt(pointer.index);
			if (point) {
				items.push({
					id: plot.id,
					name: plot.name,
					color: plot.color,
					unit: plot.unit,
					decimals: plot.decimals,
					point
				});
			}
		}
		return items;
	});

	function clearHover() {
		pointer = undefined;
	}
	$effect(() => {
		period;
		clearHover();
	});

	function watchScroll(node: HTMLElement) {
		const viewport = node.closest('.timeline-scroll');
		viewport?.addEventListener('scroll', clearHover, { passive: true });
		return {
			destroy: () => viewport?.removeEventListener('scroll', clearHover)
		};
	}

	onMount(() => {
		const stored = readStorage(WEEKLY_TRENDS_KEY);
		selectedIds = new Set(
			stored === null ? DEFAULT_TREND_IDS : stored.split(',').filter(Boolean)
		);
	});

	function hoverTrack(event: PointerEvent & { currentTarget: HTMLDivElement }, trackId: string) {
		if (event.pointerType !== 'mouse') return;
		const { left, top: rectTop } = event.currentTarget.getBoundingClientRect();
		const x = event.clientX - left;
		const index = Math.floor((x + (pitch - cell) / 2) / pitch);
		const barX = x - index * pitch;
		pointer = {
			index,
			trackId,
			x: event.clientX,
			y: event.clientY,
			barY: barX >= 0 && barX < cell ? event.clientY - rectTop : undefined
		};
	}
</script>

{#snippet trendFilter()}
	<VisibilityDropdown
		label={validSelectedIds.size ? `Trends (${validSelectedIds.size})` : 'Trends'}
		accessibleLabel="Chart trend sources"
		panelLabel="Visible trend sources"
		portal
		groups={sourceGroups}
		visibleIds={validSelectedIds}
		onreset={() => setSelectedTrends(sources.map(({ id }) => id))}
		onclear={() => setSelectedTrends([])}
		ontoggle={toggleTrend}
		onisolate={(id) => setSelectedTrends([id])}
	/>
{/snippet}

{#if !plots.length}
	<div class="trends-empty" use:watchScroll>
		<div class="trends-filter">{@render trendFilter()}</div>
	</div>
{/if}

{#each plots as plot, trackIndex (plot.id)}
	{@const row = 5 + trackIndex}
	{@const trackTop = plot.scale.top}
	{@const stripeId = `${id}-stripe-${plot.id}`}
	{@const areaId = `${id}-area-${plot.id}`}
	{@const hoveredPoint = hoveredPeriodIndex >= 0 ? plot.pointAt(hoveredPeriodIndex) : undefined}
	<div
		class="timeline-axis trends-scale"
		style:grid-row={row}
		style:--top={trackTop + 'px'}
		style:--bottom-inset={height - bottom + 'px'}
		aria-hidden="true"
	>
		{#each plot.scale.ticks as tick (tick)}
			<span>{formatTrendTick(tick)}</span>
		{/each}
	</div>
	<div
		class="trends-track"
		data-trend-id={plot.id}
		style:grid-row={row}
		style:--top={trackTop + 'px'}
		style:--bottom-inset={height - bottom + 'px'}
		use:watchScroll
	>
		<div class="trends-track-overlay">
			{#if trackIndex === 0}
				<div class="trends-filter">{@render trendFilter()}</div>
			{/if}
			<div class="track-label">
				{#if plot.parts}
					<span>{plot.name}{plot.unit ? ` · ${plot.unit}` : ''}</span>
					<span class="part-legend" aria-hidden="true">
						{#each plot.parts as part (part.key)}
							<span class="part-legend-item">
								<span class="era-swatch" style:background={part.fill ?? part.color}></span>
								<span>{part.label}</span>
							</span>
						{/each}
					</span>
				{:else}
					<span class="era-swatch" style:background={plot.color} aria-hidden="true"></span>
					<span>{plot.name}{plot.unit ? ` · ${plot.unit}` : ''}</span>
				{/if}
			</div>
		</div>
		{#each hoveredPeriodIndex >= 0 ? [hoveredPeriodIndex] : [] as index (index)}
			<div
				class="trends-week-hover"
				style:--week-index={index}
				aria-hidden="true"
				transition:fade={{ duration: hoverDuration }}
			></div>
		{/each}
		<div
			class="trends-plot"
			role="img"
			aria-label={plot.name + (period === 'day' ? ' daily trend' : ' weekly trend')}
			style:height={height + 'px'}
			onpointermove={(event) => hoverTrack(event, plot.id)}
			onpointerleave={clearHover}
		>
			<svg width="100%" {height} aria-hidden="true">
				<defs>
					{#if plot.visual === 'bar'}
						<pattern
							id={stripeId}
							width="7"
							height="7"
							patternUnits="userSpaceOnUse"
							patternTransform="rotate(-45)"
						>
							<rect width="2" height="7" fill="white" opacity="0.16" />
						</pattern>
					{:else}
						<linearGradient id={areaId} x1="0" x2="0" y1="0" y2="1">
							<stop offset="0%" stop-color={plot.color} stop-opacity="0.16" />
							<stop offset="100%" stop-color={plot.color} stop-opacity="0.01" />
						</linearGradient>
					{/if}
				</defs>
				{#each plot.scale.ticks as tick (tick)}
					{@const y =
						Math.floor(plot.scale.bottom - (tick - plot.scale.min) * plot.scale.pixelsPerUnit) + 0.5}
					<line x1="0" x2="100%" y1={y} y2={y} stroke="var(--line)" />
				{/each}
				{#if plot.visual === 'bar'}
					{@const barFill = `color-mix(in srgb, ${plot.color} 72%, var(--paper))`}
					{#each plot.points as point (point.index)}
						{@const x = point.index * pitch}
						{#if point.barParts}
							{#each point.barParts as part (part.key)}
								<rect {x} y={part.y} width={cell} height={part.height} fill={part.fill} />
							{/each}
							{#if point.current}
								{@const barHeight = Math.max(2, bottom - point.y)}
								<rect {x} y={point.y} width={cell} height={barHeight} fill={`url(#${stripeId})`} />
							{/if}
							{#if cell >= 18}
								{#each point.barParts as part (part.key)}
									{#if part.grams !== undefined && part.height >= 13}
										<text
											class="bar-part-label"
											x={x + cell / 2}
											y={part.y + part.height / 2}
										>{Math.round(part.grams)}{cell >= 36 ? 'g' : ''}</text>
									{/if}
								{/each}
							{/if}
						{:else}
							{@const barHeight = Math.max(2, bottom - point.y)}
							<rect {x} y={point.y} width={cell} height={barHeight} rx="1" fill={barFill} />
							{#if point.current}
								<rect
									{x}
									y={point.y}
									width={cell}
									height={barHeight}
									rx="1"
									fill={`url(#${stripeId})`}
								/>
							{/if}
						{/if}
					{/each}
					{#if hoveredPoint}
						{@const hoveredPart =
							pointer?.trackId === plot.id && hoveredPartKey
								? hoveredPoint.barParts?.find((part) => part.key === hoveredPartKey)
								: undefined}
						{#if hoveredPart}
							{@const stroke = Math.min(1, hoveredPart.height / 2)}
							<rect
								class="bar-hover"
								x={hoveredPoint.index * pitch + stroke / 2}
								y={hoveredPart.y + stroke / 2}
								width={cell - stroke}
								height={hoveredPart.height - stroke}
								stroke-width={stroke}
							/>
						{:else}
							{@const barHeight = Math.max(2, bottom - hoveredPoint.y)}
							<rect
								class="bar-hover"
								x={hoveredPoint.index * pitch + 0.5}
								y={hoveredPoint.y + 0.5}
								width={cell - 1}
								height={barHeight - 1}
								rx="1"
							/>
						{/if}
					{/if}
				{:else}
					{#each plot.segments as segment}
						{#if segment.areaD}
							<path d={segment.areaD} fill={`url(#${areaId})`} />
						{/if}
						<path
							d={segment.d}
							fill="none"
							stroke={plot.color}
							stroke-width="1.75"
							stroke-linecap="round"
							stroke-linejoin="round"
							stroke-dasharray={segment.dashed ? '3 3' : undefined}
							opacity={segment.dashed ? 0.65 : 0.95}
						/>
					{/each}
					{#each plot.points as point (point.index)}
						{#if point.stat.min !== point.stat.max}
							<line
								x1={point.cx}
								x2={point.cx}
								y1={point.yMax}
								y2={point.yMin}
								stroke={plot.color}
								stroke-width="1.25"
								opacity="0.32"
							/>
						{/if}
					{/each}
					{#each plot.points as point (point.index)}
						{@const hovered = !hoveredPoint?.interpolated && hoveredPoint?.index === point.index}
						<circle
							cx={point.cx}
							cy={point.y}
							r={hovered ? dotRadius + 1.1 : dotRadius}
							fill={point.current ? 'var(--paper)' : plot.color}
							stroke={point.current ? plot.color : 'var(--paper)'}
							stroke-width={point.current ? 1.6 : 1}
						/>
					{/each}
					{#if hoveredPoint?.interpolated}
						<circle
							cx={hoveredPoint.cx}
							cy={hoveredPoint.y}
							r={dotRadius + 0.8}
							fill="var(--paper)"
							stroke={plot.color}
							stroke-width="1.5"
						/>
					{/if}
				{/if}
			</svg>
		</div>
	</div>
{/each}

{#if pointer && trends && tooltipItems.length}
	<TimelineTrendsTooltip
		{pointer}
		date={trends.dates[pointer.index]}
		{period}
		current={trends.dates[pointer.index] === currentPeriod}
		items={tooltipItems}
		highlightedId={pointer.trackId}
		highlightedPartKey={hoveredPartKey}
		duration={hoverDuration}
	/>
{/if}

<style>
	.trends-empty,
	.trends-scale,
	.trends-track {
		margin-top: 6px;
	}
	.trends-empty {
		grid-column: 2;
		grid-row: 5;
		min-width: 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
	}
	.trends-scale {
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		padding-top: calc(var(--top) - 6px);
		padding-bottom: calc(var(--bottom-inset) - 6px);
		line-height: 12px;
		font-variant-numeric: tabular-nums;
	}
	.trends-track {
		grid-column: 2;
		min-width: 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		position: relative;
	}
	.trends-track-overlay,
	.trends-plot {
		grid-area: 1 / 1;
	}
	.trends-track-overlay,
	.trends-empty > .trends-filter {
		position: sticky;
		inset-inline-start: calc(var(--weekday-gutter) + 4px);
		z-index: 5;
		place-self: start;
		margin-block-start: 4px;
		margin-inline-start: 4px;
	}
	.trends-track-overlay {
		display: flex;
		align-items: center;
		gap: 6px;
		pointer-events: none;
	}
	.trends-filter {
		pointer-events: auto;
	}
	.track-label {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		height: 20px;
		padding-inline: 5px;
		border-radius: 3px;
		background: color-mix(in srgb, var(--paper) 88%, transparent);
		font-size: 10px;
		font-weight: 500;
		color: var(--muted);
		white-space: nowrap;
	}
	.part-legend,
	.part-legend-item {
		display: inline-flex;
		align-items: center;
		gap: 4px;
	}
	.part-legend {
		gap: 7px;
		margin-inline-start: 4px;
	}
	.trends-plot {
		position: relative;
	}
	.trends-plot svg {
		display: block;
	}
	.bar-part-label {
		fill: var(--paper);
		fill-opacity: 0.72;
		font-size: clamp(10px, calc(var(--cell) * 0.44), 14px);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		text-anchor: middle;
		dominant-baseline: central;
		pointer-events: none;
	}
	.bar-hover {
		fill: color-mix(in srgb, var(--paper) 16%, transparent);
		stroke: color-mix(in srgb, var(--ink) 65%, transparent);
		pointer-events: none;
	}
	.trends-week-hover {
		position: absolute;
		inset-inline-start: 0;
		inset-block: var(--top) var(--bottom-inset);
		width: var(--cell);
		translate: calc(var(--week-index) * (var(--cell) + var(--gap)));
		background: color-mix(in srgb, var(--ink) 10%, transparent);
		pointer-events: none;
	}
</style>
