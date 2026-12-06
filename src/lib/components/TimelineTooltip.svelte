<script lang="ts">
	import type { Snippet } from 'svelte';
	import { fade } from 'svelte/transition';
	import type { DateKey } from '../calendar';
	import { formatTimelinePeriod, type TimelinePeriod } from '../timeline-period';

	let {
		pointer,
		date,
		period,
		current,
		duration,
		class: className = '',
		children
	}: {
		pointer: { x: number; y: number };
		date: DateKey;
		period: TimelinePeriod;
		current: boolean;
		duration: number;
		class?: string;
		children: Snippet;
	} = $props();

	let tooltipWidth = $state(0);
	let tooltipHeight = $state(0);
</script>

<div
	class={['timeline-tooltip', className]}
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
	<div class="tooltip-header">
		<strong>{formatTimelinePeriod(date, period)}</strong>
		{#if current}<span class="period-status">{period === 'day' ? 'Day' : 'Week'} in progress</span>{/if}
	</div>
	{@render children()}
</div>

<style>
	.timeline-tooltip {
		position: fixed;
		z-index: 50;
		pointer-events: none;
		padding: 8px 10px;
		border: 1px solid var(--line);
		border-radius: 4px;
		background: var(--paper);
		color: var(--ink);
		font-size: 12px;
		font-variant-numeric: tabular-nums;
		box-shadow: 0 2px 8px color-mix(in srgb, var(--ink) 12%, transparent);
	}
	.tooltip-header {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 12px;
		margin-bottom: 5px;
		padding-bottom: 4px;
		border-bottom: 1px solid var(--line);
	}
	.period-status {
		color: var(--muted);
		font-size: 11px;
		white-space: nowrap;
	}
	:global(.timeline-tooltip .swatch) {
		flex: none;
	}
	:global(.timeline-tooltip .tooltip-series) {
		border-radius: 3px;
	}
	:global(.timeline-tooltip .tooltip-series.highlighted) {
		background: color-mix(in srgb, var(--ink) 8%, transparent);
	}
</style>
