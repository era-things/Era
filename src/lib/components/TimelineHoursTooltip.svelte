<script lang="ts">
	import type { DateKey } from '../calendar';
	import { formatDuration } from '../duration';
	import type { HoursBar } from '../timeline-hours';
	import type { TimelinePeriod } from '../timeline-period';
	import TimelineTooltip from './TimelineTooltip.svelte';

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

	const displayBars = $derived(bars.toReversed());
</script>

<TimelineTooltip class="hours-tooltip" {pointer} {date} {period} {current} {duration}>
	{#each displayBars as bar (bar.id)}
		<div class="tooltip-series" class:highlighted={highlightedId === bar.id}>
			<span class="era-swatch swatch" style:background={bar.color} aria-hidden="true"></span>{bar.name} · {formatDuration(
				bar.minutes
			)}
		</div>
	{/each}
	<div>Total · {formatDuration(totalMinutes)}</div>
</TimelineTooltip>

<style>
	:global(.hours-tooltip) {
		max-width: min(260px, 70vw);
		overflow-wrap: anywhere;
	}
	.tooltip-series {
		margin-inline: -4px;
		padding-inline: 4px;
	}
	.swatch {
		margin-inline-end: 6px;
	}
</style>
