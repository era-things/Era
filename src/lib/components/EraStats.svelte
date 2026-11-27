<script lang="ts">
	import { formatDuration } from '../duration';
	import { eraPalette, eraStats, type Era, type EraDay } from '../eras';
	import { WIDGET_ICONS, type WidgetIcon as Icon } from '../widget-icons';
	import WidgetIcon from './WidgetIcon.svelte';

	const numberFormat = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 6 });
	const calendarOutline = 'M4 6h16v14H4ZM8 3v6m8-6v6M4 10h16';
	const statIcons = {
		day: { paths: [{ d: calendarOutline }] },
		loggedDay: { paths: [{ d: calendarOutline }, { d: 'm8 15 2 2 5-5' }] },
		total: { paths: [{ d: 'M18 4H6l7 8-7 8h12' }] },
		average: { paths: [{ d: 'M5 20v-5m7 5V9m7 11V4M3 12h18' }] },
		range: { paths: [{ d: 'M4 7v10m16-10v10M8 12h8m-5-3-3 3 3 3m2-6 3 3-3 3' }] },
		completed: { paths: [{ d: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM8 12l3 3 5-6' }] }
	} satisfies Record<string, Icon>;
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

{#snippet statistic(icon: Icon, label: string, value: string, detail = label)}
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
				<WidgetIcon {icon} size={16} />{value}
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
			{@render statistic(WIDGET_ICONS.clock, 'Total time', formatDuration(stats.total))}
			{@render statistic(
				statIcons.day,
				'Average per linked day',
				formatDuration(Math.round(stats.total / dayCount)),
				averageDetail(dayCount, 'linked')
			)}
			{@render statistic(
				statIcons.loggedDay,
				'Average per logged day',
				formatDuration(Math.round(stats.average)),
				averageDetail(stats.count, 'logged')
			)}
		{:else if stats.kind === 'boolean'}
			{@render statistic(
				statIcons.completed,
				'Days on / days logged',
				`${stats.on} / ${stats.count}`
			)}
		{:else}
			{@render statistic(statIcons.total, 'Total', numberFormat.format(stats.total))}
			{@render statistic(
				statIcons.average,
				'Average',
				numberFormat.format(stats.average),
				averageDetail(stats.count, 'logged')
			)}
			{@render statistic(
				statIcons.range,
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
