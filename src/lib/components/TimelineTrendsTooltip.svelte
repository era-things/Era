<script lang="ts">
	import { fade } from 'svelte/transition';
	import type { DateKey } from '../calendar';
	import { formatTimelinePeriod, type TimelinePeriod } from '../timeline-period';
	import { formatTrendSpan, formatTrendValue, type TrendPoint } from '../timeline-trends';

	export type TrendTooltipItem = {
		id: string;
		name: string;
		color: string;
		unit: string;
		decimals: number;
		point: TrendPoint;
	};

	let {
		pointer,
		date,
		period,
		current,
		items,
		highlightedId,
		highlightedPartKey,
		duration
	}: {
		pointer: { x: number; y: number };
		date: DateKey;
		period: TimelinePeriod;
		current: boolean;
		items: readonly TrendTooltipItem[];
		highlightedId?: string;
		highlightedPartKey?: string;
		duration: number;
	} = $props();

	let tooltipWidth = $state(0);
	let tooltipHeight = $state(0);
</script>

<div
	class="trends-tooltip"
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
	<div class="tooltip-rows">
		{#each items as item (item.id)}
			{@const parts = item.point.stat.parts?.filter((part) => part.avg > 0).toReversed()}
			{@const span = item.point.interpolated
				? undefined
				: formatTrendSpan(item.point.stat, item.decimals)}
			<div
				class="tooltip-series"
				class:highlighted={highlightedId === item.id && !(parts?.length && highlightedPartKey)}
			>
				<span class="tooltip-label">
					<span class="era-swatch swatch" style:background={item.color} aria-hidden="true"></span>
					<span class="label-text">{item.name}</span>
				</span>
				<span class="tooltip-value">
					{item.point.interpolated ? '~' : ''}{formatTrendValue(
						item.point.stat.avg,
						item.decimals,
						item.unit
					)}
				</span>
				{#if item.point.interpolated}
					<span class="tooltip-meta tooltip-interpolated">interpolated</span>
				{:else if period === 'week'}
					<span class="tooltip-meta tooltip-range">{span ?? ''}</span>
					<span class="tooltip-meta tooltip-days">{item.point.stat.count}d</span>
				{/if}
			</div>
			{#if parts?.length}
				{#each parts as part (part.key)}
					{@const share =
						item.point.stat.avg > 0 ? Math.round((part.avg / item.point.stat.avg) * 100) : 0}
					<div
						class="tooltip-part"
						class:highlighted={highlightedId === item.id && highlightedPartKey === part.key}
					>
						<span class="tooltip-label part-label">
							<span class="era-swatch swatch" style:background={part.fill} aria-hidden="true"></span>
							<span class="label-text">{part.label}</span>
						</span>
						<span class="tooltip-value part-grams">
							{part.grams !== undefined ? `${Math.round(part.grams)} g` : ''}
						</span>
						<span class="tooltip-meta part-energy">
							{formatTrendValue(part.avg, item.decimals, item.unit)}
						</span>
						<span class="tooltip-meta part-share">{share}%</span>
					</div>
				{/each}
			{/if}
		{/each}
	</div>
</div>

<style>
	.trends-tooltip {
		position: fixed;
		z-index: 50;
		pointer-events: none;
		max-width: min(360px, 85vw);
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
	.tooltip-rows {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto auto auto;
		align-items: baseline;
		row-gap: 2px;
		column-gap: 10px;
	}
	.tooltip-series,
	.tooltip-part {
		display: grid;
		grid-template-columns: subgrid;
		grid-column: 1 / -1;
		align-items: baseline;
		margin-inline: -4px;
		padding: 2px 4px;
		border-radius: 3px;
	}
	.tooltip-part {
		font-size: 11px;
		color: var(--muted);
	}
	.tooltip-part + .tooltip-series {
		margin-top: 3px;
	}
	.tooltip-series.highlighted,
	.tooltip-part.highlighted {
		background: color-mix(in srgb, var(--ink) 8%, transparent);
		color: var(--ink);
	}
	.tooltip-label {
		display: flex;
		align-items: center;
		gap: 6px;
		min-width: 0;
	}
	.part-label {
		padding-inline-start: 14px;
	}
	.label-text {
		overflow-wrap: anywhere;
	}
	.swatch {
		flex: none;
	}
	.tooltip-value {
		justify-self: end;
		font-weight: 500;
		white-space: nowrap;
	}
	.part-grams {
		font-weight: 400;
	}
	.tooltip-meta {
		justify-self: end;
		color: var(--muted);
		font-size: 11px;
		white-space: nowrap;
	}
	.tooltip-interpolated {
		grid-column: 3 / -1;
	}
	.tooltip-part.highlighted .tooltip-meta {
		color: inherit;
	}
</style>
