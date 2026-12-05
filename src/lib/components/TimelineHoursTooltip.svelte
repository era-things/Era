<script lang="ts">
	import { fade } from 'svelte/transition';
	import type { DateKey } from '../calendar';
	import { formatDuration } from '../duration';
	import type { HoursBar } from '../timeline-hours';
	import { formatTimelinePeriod, type TimelinePeriod } from '../timeline-period';

	let {
		pointer,
		date,
		period,
		current,
		bars,
		totalMinutes,
		highlightedId,
		duration
	}: {
		pointer: { x: number; y: number };
		date: DateKey;
		period: TimelinePeriod;
		current: boolean;
		bars: readonly HoursBar[];
		totalMinutes: number;
		highlightedId?: string;
		duration: number;
	} = $props();

	let tooltipWidth = $state(0);
	let tooltipHeight = $state(0);
	const displayBars = $derived(bars.toReversed());
</script>

<div
	class="hours-tooltip"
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
	transition:fade={{ duration }}
>
	<strong>{formatTimelinePeriod(date, period)}</strong>
	{#if current}<div class="period-status">{period === 'day' ? 'Day' : 'Week'} in progress</div>{/if}
	{#each displayBars as bar (bar.id)}
		<div class="tooltip-series" class:highlighted={highlightedId === bar.id}>
			<span class="era-swatch swatch" style:background={bar.color} aria-hidden="true"></span>{bar.name} · {formatDuration(
				bar.minutes
			)}
		</div>
	{/each}
	<div>Total · {formatDuration(totalMinutes)}</div>
</div>

<style>
	.hours-tooltip {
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
	.period-status {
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
		margin-inline-end: 6px;
	}
</style>
