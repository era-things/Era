<script lang="ts">
	import { page } from '$app/state';
	import { getAppState } from '../app-state.svelte';
	import { eraHref } from '../app-views';
	import { asDate, formatDate, monthYearFormat } from '../calendar';
	import type { EraHistory, EraHistoryRow } from '../calendar-view';
	import { eraIconLabel, eraIconName } from '../era-icons';
	import { eraWidgetSourceFor, eraWidgetValueLabel } from '../era-widget-values';
	import { eraValueLabel, isEraValueKind, type Era } from '../eras';
	import type { Palette } from '../measures';
	import { createRemoteQuery } from '../remote-query.svelte';
	import EraIcon from './EraIcon.svelte';

	let { era, palette, id }: { era: Era; palette: Palette; id: string } = $props();
	const app = getAppState();
	let scroller = $state<HTMLUListElement>();
	let positioned = false;
	const history = createRemoteQuery<EraHistory>({ rows: [] }, async (signal) => {
		app.revision;
		const response = await fetch(`/api/eras/${era.id}/history`, { signal });
		if (!response.ok) throw new Error('History unavailable');
		return response.json();
	});

	const months = $derived.by(() => {
		const groups = new Map<string, EraHistoryRow[]>();
		for (const row of history.data.rows.toReversed()) {
			const month = row.date.slice(0, 7);
			const dates = groups.get(month);
			if (dates) dates.push(row);
			else groups.set(month, [row]);
		}
		return groups;
	});
	$effect(() => {
		if (positioned || !scroller || !history.data.rows.length) return;
		scroller.scrollTop = scroller.scrollHeight;
		positioned = true;
	});
	const source = $derived(eraWidgetSourceFor(era.linkedValue));
	const range = $derived.by(() => {
		let min = Infinity;
		let max = -Infinity;
		for (const row of history.data.rows) {
			const value = linkedValue(row);
			if (typeof value !== 'number') continue;
			min = Math.min(min, value);
			max = Math.max(max, value);
		}
		return { min, max };
	});

	function linkedValue(row: EraHistoryRow) {
		const kind = era.linkedValue;
		if (source) return history.data.widgetSource === source.id ? row.widgetValue : undefined;
		return isEraValueKind(kind) ? row.entry.values?.[kind] : undefined;
	}

	function tileColor(value: number | boolean | undefined) {
		if (era.linkedValue === 'none') return palette.medium;
		if (value === undefined) return 'var(--paper)';
		if (typeof value === 'boolean') return value ? palette.medium : palette.faint;
		const { min, max } = range;
		if (min === max) return value === 0 ? palette.faint : palette.medium;
		const span = max - min;
		// Opposite-sign numeric extremes can span more than a finite number can represent.
		const fraction = Number.isFinite(span)
			? (value - min) / span
			: (value / 2 - min / 2) / (max / 2 - min / 2);
		return `color-mix(in srgb, ${palette.medium} ${100 * fraction}%, ${palette.faint})`;
	}
</script>

<ul
	{id}
	class="history-list"
	aria-label="Linked days"
	aria-busy={history.loading}
	bind:this={scroller}
>
	{#each months as [month, dates] (month)}
		<li class="history-month">
			<h3>{monthYearFormat.format(asDate(dates[0].date))}</h3>
			<ul class="history-grid">
				{#each dates as row (row.date)}
					{@const { date, entry, icon, preview } = row}
					{@const value = linkedValue(row)}
					{@const valueLabel =
						source && typeof value === 'number'
							? eraWidgetValueLabel(source, { value, interpolated: row.widgetValueInterpolated })
							: eraValueLabel(era.linkedValue, entry)}
					{@const label = [formatDate(date), icon && eraIconLabel(eraIconName(icon)), valueLabel].filter(Boolean).join(' · ')}
					<li>
						<a
							class="day-tile history-tile"
							href={eraHref(page.url.pathname, era.id, date)}
							style:--day-shade={tileColor(value)}
							aria-label={label}
							aria-describedby={preview ? `${id}-${date}` : undefined}
							aria-current={date === app.today ? 'date' : undefined}
							title={preview ? `${label}\n${preview}` : label}
						>
							<time aria-hidden="true" datetime={date}>
								{#if icon}<EraIcon {icon} size={14} />{:else}{Number(date.slice(-2))}{/if}
							</time>
						</a>
						{#if preview}<span id={`${id}-${date}`} hidden>{preview}</span>{/if}
					</li>
				{/each}
			</ul>
		</li>
	{/each}
</ul>
{#if history.error}
	<p role="alert">
		Could not load linked days.
		<button type="button" class="era-btn" onclick={history.retry}>Retry</button>
	</p>
{/if}

<style>
	.history-list {
		margin-top: 8px;
		max-block-size: min(18rem, 40dvh);
		overflow-y: auto;
		overscroll-behavior-y: contain;
		scrollbar-gutter: stable;
		scroll-padding-top: 24px;
	}
	.history-month + .history-month {
		margin-top: 8px;
	}
	.history-month h3 {
		position: sticky;
		inset-block-start: 0;
		z-index: 1;
		padding: 3px 2px;
		background: var(--paper);
		color: var(--muted);
		font-size: 12px;
	}
	.history-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(24px, 100%), 1fr));
		gap: 4px;
		padding: 2px;
	}
	.history-tile {
		width: 100%;
		height: auto;
		aspect-ratio: 1;
		font-size: 11px;
		font-variant-numeric: tabular-nums;
	}
	.history-tile:focus-visible {
		outline-offset: -2px;
	}
	.history-tile:hover {
		box-shadow: inset 0 0 0 1px var(--ink);
	}
</style>
