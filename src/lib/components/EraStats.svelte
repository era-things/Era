<script lang="ts">
	import BarChart2 from '@lucide/svelte/icons/bar-chart-2';
	import Calendar from '@lucide/svelte/icons/calendar';
	import CalendarCheck2 from '@lucide/svelte/icons/calendar-check-2';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import Clock from '@lucide/svelte/icons/clock';
	import MoveHorizontal from '@lucide/svelte/icons/move-horizontal';
	import Sigma from '@lucide/svelte/icons/sigma';
	import { formatDuration } from '../duration';
	import { eraPalette, eraStats, type Era, type EraDay } from '../eras';

	const numberFormat = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 6 });
	const averageDetail = (count: number, kind: 'linked' | 'logged') =>
		`Average across ${count} ${kind} ${count === 1 ? 'day' : 'days'}`;

	let {
		era,
		dayCount,
		entries,
		idPrefix
	}: {
		era: Era;
		dayCount: number;
		entries: EraDay[];
		idPrefix: string;
	} = $props();

	let focusedStat = $state('');
	let pinnedStat = $state('');
	const visibleStat = $derived(focusedStat || pinnedStat);
	const stats = $derived(eraStats(era.linkedValue, entries));
</script>

{#snippet statistic(Icon: typeof Clock, label: string, value: string, detail = label)}
	{@const detailId = idPrefix + '-stat-' + label.replace(/[^a-z]/gi, '-')}
	<div class="statistic" title={label}>
		<dt>{label}</dt>
		<dd>
			<button
				type="button"
				aria-label={label + ', ' + value}
				aria-expanded={visibleStat === label}
				aria-describedby={visibleStat === label ? detailId : undefined}
				onfocus={() => (focusedStat = label)}
				onblur={() => (focusedStat = '')}
				onclick={() => {
					focusedStat = '';
					pinnedStat = pinnedStat === label ? '' : label;
				}}
				onkeydown={(event) => {
					if (event.key === 'Escape') focusedStat = pinnedStat = '';
				}}
			>
				<Icon size={16} strokeWidth={1.5} aria-hidden="true" />{value}
			</button>
			{#if visibleStat === label}<span class="stat-detail" id={detailId}>{detail}</span>{/if}
		</dd>
	</div>
{/snippet}

{#if stats}
	<dl
		class="era-stats"
		aria-label="Era statistics"
		style:--stat-accent={eraPalette(era).bright}
	>
		{#if stats.kind === 'hours'}
			{@render statistic(Clock, 'Total time', formatDuration(stats.total))}
			{@render statistic(
				Calendar,
				'Average per linked day',
				formatDuration(Math.round(stats.total / dayCount)),
				averageDetail(dayCount, 'linked')
			)}
			{@render statistic(
				CalendarCheck2,
				'Average per logged day',
				formatDuration(Math.round(stats.average)),
				averageDetail(stats.count, 'logged')
			)}
		{:else if stats.kind === 'boolean'}
			{@render statistic(
				CircleCheck,
				'Days on / days logged',
				`${stats.on} / ${stats.count}`
			)}
		{:else}
			{@render statistic(Sigma, 'Total', numberFormat.format(stats.total))}
			{@render statistic(
				BarChart2,
				'Average',
				numberFormat.format(stats.average),
				averageDetail(stats.count, 'logged')
			)}
			{@render statistic(
				MoveHorizontal,
				'Minimum–maximum',
				`${numberFormat.format(stats.min)}–${numberFormat.format(stats.max)}`
			)}
		{/if}
	</dl>
{/if}

<style>
	.era-stats {
		position: relative;
		display: flex;
		flex-wrap: wrap;
		gap: 4px 12px;
		margin: 8px 0 0;
		padding: 6px 9px;
		border-radius: 4px;
		background: color-mix(in srgb, var(--stat-accent) 7%, var(--paper));
		font-size: 12px;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	.statistic {
		flex: 1 1 auto;
		min-width: 0;
	}
	.statistic dt {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	.statistic dd {
		margin: 0;
	}
	.statistic dd button {
		display: flex;
		align-items: center;
		gap: 6px;
		min-height: 24px;
		padding: 0 3px;
		border: 0;
		border-radius: 4px;
		background: transparent;
		font-weight: inherit;
		overflow-wrap: anywhere;
	}
	.statistic dd button:hover {
		background: var(--hover);
	}
	.stat-detail {
		position: absolute;
		z-index: 3;
		inset-block-start: calc(100% + 2px);
		inset-inline-start: 0;
		padding: 4px 7px;
		border: 1px solid var(--line);
		border-radius: 3px;
		background: var(--paper);
		color: var(--muted);
		font-weight: 400;
	}
	.statistic dd :global(svg) {
		flex: none;
		color: var(--stat-accent);
	}
</style>
