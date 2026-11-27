<script module lang="ts">
	let chartLibrary: Promise<typeof import('echarts/core')> | undefined;

	export function loadWeeklyHoursChart() {
		return (chartLibrary ??= Promise.all([
			import('echarts/core'),
			import('echarts/charts'),
			import('echarts/components'),
			import('echarts/renderers')
		])
			.then(([core, charts, components, renderers]) => {
				core.use([
					charts.BarChart,
					components.GridComponent,
					components.TooltipComponent,
					renderers.SVGRenderer
				]);
				return core;
			})
			.catch((error) => {
				chartLibrary = undefined;
				throw error;
			}));
	}
</script>

<script lang="ts">
	import { onMount } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { fade } from 'svelte/transition';
	import type { ComposeOption, EChartsType } from 'echarts/core';
	import type { BarSeriesOption } from 'echarts/charts';
	import type { GridComponentOption, TooltipComponentOption } from 'echarts/components';
	import { addDays, asDate, monthDayFormat, weekdayOffset, type DateKey } from '../calendar';
	import { formatDuration } from '../duration';
	import type { weeklyHours } from '../weekly-hours';

	type ChartOption = ComposeOption<BarSeriesOption | GridComponentOption | TooltipComponentOption>;

	let {
		data,
		today,
		hoveredWeekIndex,
		onweekhover
	}: {
		data: ReturnType<typeof weeklyHours>;
		today: DateKey;
		hoveredWeekIndex: number;
		onweekhover: (week?: DateKey) => void;
	} = $props();
	let plot: HTMLDivElement;
	let width = $state(0);
	let chart = $state.raw<EChartsType>();
	let painted = $state(false);
	const motion = new MediaQuery('prefers-reduced-motion: no-preference');
	const hoverDuration = $derived(motion.current ? 120 : 0);
	const inset = 9;
	const interval = $derived(Math.max(1, Math.ceil(Math.max(...data.totals) / 180)));
	const ticks = $derived([3 * interval, 2 * interval, interval, 0]);
	const currentMonday = $derived(addDays(today, -weekdayOffset(today)));

	onMount(() => {
		let mounted = true;
		const viewport = plot.closest('.timeline-scroll');
		const hideTooltip = () => {
			chart?.dispatchAction({ type: 'hideTip' });
			onweekhover();
		};
		viewport?.addEventListener('scroll', hideTooltip, { passive: true });
		void loadWeeklyHoursChart()
			.then((core) => {
				if (!mounted) return;
				width = plot.clientWidth;
				chart = core.init(plot, undefined, { renderer: 'svg' });
			})
			.catch((error) => console.error('Could not initialize the weekly hours chart.', error));
		return () => {
			mounted = false;
			viewport?.removeEventListener('scroll', hideTooltip);
			onweekhover();
			chart?.dispose();
		};
	});

	function hoverChartColumn(event: PointerEvent) {
		if (event.pointerType !== 'mouse' || !chart) return;
		const x = event.clientX - plot.getBoundingClientRect().left;
		const index = chart.convertFromPixel({ xAxisIndex: 0 }, x);
		onweekhover(data.weeks[index]);
	}

	function weekTooltip(index: number) {
		const { weeks, series, totals } = data;
		const monday = weeks[index];
		if (!monday || !totals[index]) return '';
		const tooltip = document.createElement('div');
		tooltip.style.cssText = 'max-width:min(260px,70vw);white-space:normal;overflow-wrap:anywhere';
		const heading = document.createElement('strong');
		heading.textContent = monthDayFormat.formatRange(asDate(monday), asDate(addDays(monday, 6)));
		tooltip.append(heading);
		if (monday === currentMonday) {
			const status = document.createElement('div');
			status.style.color = 'var(--muted)';
			status.textContent = 'Week in progress';
			tooltip.append(status);
		}
		for (const { name, color, minutes } of series) {
			if (!minutes[index]) continue;
			const item = document.createElement('div');
			const swatch = document.createElement('span');
			swatch.style.cssText =
				'display:inline-block;width:8px;height:8px;border-radius:50%;margin-inline-end:6px';
			swatch.style.background = color;
			item.append(swatch, `${name} · ${formatDuration(minutes[index])}`);
			tooltip.append(item);
		}
		const total = document.createElement('div');
		total.textContent = `Total · ${formatDuration(totals[index])}`;
		tooltip.append(total);
		return tooltip;
	}

	$effect(() => {
		if (!chart || !width) return;
		const style = getComputedStyle(plot);
		const cellWidth = parseFloat(style.getPropertyValue('--cell'));
		const ink = style.getPropertyValue('--ink').trim();
		// The calendar has gaps between columns, while the chart needs full-width week bands.
		const halfGap = parseFloat(style.getPropertyValue('--gap')) / 2;
		const currentWeek = data.weeks.indexOf(currentMonday);
		const currentWeekStripes = {
			color: 'rgba(255, 255, 255, 0.32)',
			dashArrayX: [1, 0],
			dashArrayY: [3, 4],
			rotation: -Math.PI / 4
		};
		const regularHoursDots = {
			symbol: 'circle',
			color: `color-mix(in srgb, ${ink} 34%, transparent)`,
			dashArrayX: [2, 4],
			dashArrayY: [2, 4]
		};
		let currentRegularMinutes = 0;
		const series: BarSeriesOption[] = data.series.map((source) => {
			const { id, name, color, minutes } = source;
			const regular = 'widget' in source;
			if (regular) currentRegularMinutes += minutes[currentWeek] ?? 0;
			return {
				id,
				name,
				type: 'bar',
				stack: 'hours',
				barWidth: cellWidth,
				emphasis: { disabled: true },
				itemStyle: { color, decal: regular ? regularHoursDots : undefined },
				data: minutes.map((value, index) => {
					if (!value) return null;
					const hours = value / 60;
					return !regular && index === currentWeek
						? { value: hours, itemStyle: { decal: currentWeekStripes } }
						: hours;
				})
			};
		});
		if (currentRegularMinutes) {
			// ECharts supports one decal per segment, so layer this week's stripes over the dots.
			series.push({
				id: 'current-week-regular-stripes',
				type: 'bar',
				barWidth: cellWidth,
				barGap: '-100%',
				z: 3,
				silent: true,
				emphasis: { disabled: true },
				tooltip: { show: false },
				itemStyle: { color: 'transparent', decal: currentWeekStripes },
				data: data.weeks.map((_, index) =>
					index === currentWeek ? currentRegularMinutes / 60 : null
				)
			});
		}
		chart.resize({ width, silent: true });
		chart.setOption<ChartOption>(
			{
				animation: false,
				grid: {
					left: -halfGap,
					right: -halfGap,
					top: inset,
					bottom: inset,
					outerBoundsMode: 'none'
				},
				xAxis: {
					type: 'category',
					data: data.weeks,
					boundaryGap: true,
					axisLabel: { show: false },
					axisTick: { show: false },
					axisLine: { show: false },
					axisPointer: { type: 'none', triggerEmphasis: false }
				},
				yAxis: {
					type: 'value',
					min: 0,
					max: ticks[0],
					interval,
					axisLabel: { show: false },
					splitLine: { lineStyle: { color: style.getPropertyValue('--line').trim() } }
				},
				tooltip: {
					trigger: 'axis',
					hideDelay: 0,
					// ECharts uses half this duration for its tooltip opacity transition.
					transitionDuration: (2 * hoverDuration) / 1000,
					className: 'weekly-hours-tooltip',
					extraCssText: 'opacity:1;',
					appendTo: document.body,
					backgroundColor: style.getPropertyValue('--paper').trim(),
					borderColor: style.getPropertyValue('--line').trim(),
					textStyle: { color: ink, fontSize: 12 },
					position: ([x, y], _params, _element, _rect, { contentSize: [w, h] }) => {
						const { left, top } = plot.getBoundingClientRect();
						return [
							x + left + w + 12 > window.innerWidth ? x - w - 12 : x + 12,
							Math.max(4 - top, y - h - 8)
						];
					},
					formatter: (params) =>
						Array.isArray(params) && params.length ? weekTooltip(params[0].dataIndex) : ''
				},
				series
			},
			{ notMerge: true }
		);
		painted = true;
	});
</script>

<div
	class="hours-scale"
	style:--inset={inset + 'px'}
	style:visibility={painted ? undefined : 'hidden'}
	aria-hidden="true"
>
	{#each ticks as hours (hours)}
		<span>{hours}h</span>
	{/each}
</div>
<div
	class="hours-chart"
	style:--inset={inset + 'px'}
	style:visibility={painted ? undefined : 'hidden'}
>
	{#each hoveredWeekIndex >= 0 ? [hoveredWeekIndex] : [] as index (index)}
		<div
			class="hours-week-hover"
			style:--week-index={index}
			aria-hidden="true"
			transition:fade={{ duration: hoverDuration }}
		></div>
	{/each}
	<div
		class="hours-plot"
		role="img"
		aria-label="Weekly hours"
		bind:this={plot}
		bind:clientWidth={width}
		onpointermove={hoverChartColumn}
		onpointerleave={() => onweekhover()}
	></div>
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
		position: relative;
	}
	.hours-plot {
		position: relative;
		height: 200px;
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
	:global(.weekly-hours-tooltip) {
		opacity: 0;
	}
	@media (prefers-reduced-motion: no-preference) {
		:global(.weekly-hours-tooltip) {
			transition:
				opacity 120ms ease-out,
				visibility 120ms ease-out;
		}
	}
</style>
