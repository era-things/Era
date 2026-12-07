<script module lang="ts">
	export type HistoryCellMode = 'day' | 'value';
</script>

<script lang="ts">
	import { getAppState } from '../app-state.svelte';
	import { asDate, formatDate, monthYearFormat, type DateKey } from '../calendar';
	import type { EraHistory, EraHistoryRow } from '../calendar-view';
	import { eraIconLabel, eraIconName } from '../era-icons';
	import { eraWidgetSourceFor, eraWidgetValueLabel } from '../era-widget-values';
	import {
		eraValueLabel,
		formatEraCellValue,
		formatEraMonthSum,
		isEraValueKind,
		type Era
	} from '../eras';
	import type { Palette } from '../measures';
	import EraIcon from './EraIcon.svelte';

	type HistoryQuery = {
		readonly data: EraHistory;
		readonly loading: boolean;
		readonly error: boolean;
		retry: () => void;
	};

	let {
		era,
		palette,
		cellMode = 'day',
		selectedDay,
		onselectday,
		history,
		id
	}: {
		era: Era;
		palette: Palette;
		cellMode?: HistoryCellMode;
		selectedDay?: DateKey;
		onselectday?: (day: DateKey) => void;
		history: HistoryQuery;
		id: string;
	} = $props();
	const app = getAppState();
	let scroller = $state<HTMLUListElement>();
	let positioned = false;
	let scrollable = $state(false);
	let scrollProgress = $state(0);
	const showingValue = $derived(cellMode === 'value' && era.linkedValue !== 'none');

	function updateScrollIndicator() {
		if (!scroller) return;
		const maxScroll = scroller.scrollHeight - scroller.clientHeight;
		if (maxScroll <= 1) {
			scrollable = false;
			scrollProgress = 0;
			return;
		}
		scrollable = true;
		scrollProgress = Math.max(0, Math.min(1, scroller.scrollTop / maxScroll));
	}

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
		const element = scroller;
		history.data.rows;
		if (!element) return;
		if (!positioned && history.data.rows.length) {
			element.scrollTop = element.scrollHeight;
			positioned = true;
		}
		updateScrollIndicator();
		if (typeof ResizeObserver === 'undefined') return;
		const observer = new ResizeObserver(updateScrollIndicator);
		observer.observe(element);
		return () => observer.disconnect();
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

<div class="history-scroll-frame">
	<ul
		{id}
		class="history-list"
		aria-label="Linked days"
		aria-busy={history.loading}
		bind:this={scroller}
		onscroll={updateScrollIndicator}
	>
		{#each months as [month, dates] (month)}
			{@const monthSum = formatEraMonthSum(era.linkedValue, dates.map(linkedValue))}
			<li class="history-month">
				<h3>
					<span>{monthYearFormat.format(asDate(dates[0].date))}</span>{#if monthSum}<span class="month-sum">{' - '}{monthSum}</span>{/if}
				</h3>
				<ul class="history-grid">
					{#each dates as row (row.date)}
						{@const { date, entry, icon, preview } = row}
						{@const value = linkedValue(row)}
						{@const valueLabel =
							source && typeof value === 'number'
								? eraWidgetValueLabel(source, { value, interpolated: row.widgetValueInterpolated })
								: eraValueLabel(era.linkedValue, entry)}
						{@const label = [formatDate(date), icon && eraIconLabel(eraIconName(icon)), valueLabel]
							.filter(Boolean)
							.join(' · ')}
						{@const cellText = showingValue ? formatEraCellValue(era.linkedValue, value) : ''}
						<li>
							<button
								type="button"
								class={['day-tile', 'history-tile', date === selectedDay && 'selected']}
								data-date={date}
								style:--day-shade={tileColor(value)}
								aria-label={label}
								aria-pressed={date === selectedDay}
								aria-describedby={preview ? `${id}-${date}` : undefined}
								aria-current={date === app.today ? 'date' : undefined}
								title={preview ? `${label}\n${preview}` : label}
								onclick={() => onselectday?.(date)}
							>
								{#if showingValue}
									<span
										class={[
											'history-cell-value',
											cellText.length === 4 && 'compact',
											cellText.length >= 5 && 'tight'
										]}
										aria-hidden="true">{cellText}</span
									>
								{:else}
									<time aria-hidden="true" datetime={date}>
										{#if icon}<EraIcon {icon} size={14} />{:else}{Number(date.slice(-2))}{/if}
									</time>
								{/if}
							</button>
							{#if preview}<span id={`${id}-${date}`} hidden>{preview}</span>{/if}
						</li>
					{/each}
				</ul>
			</li>
		{/each}
	</ul>
	{#if scrollable}
		<div class="history-scroll-track" aria-hidden="true">
			<span class="history-scroll-dot" style:--scroll-progress={scrollProgress}></span>
		</div>
	{/if}
</div>
{#if history.error}
	<p role="alert">
		Could not load linked days.
		<button type="button" class="era-btn" onclick={history.retry}>Retry</button>
	</p>
{/if}

<style>
	.history-scroll-frame {
		position: relative;
		margin-top: 8px;
	}
	.history-list {
		max-block-size: min(26rem, 54dvh);
		padding-bottom: min(9rem, 22dvh);
		overflow-y: auto;
		overscroll-behavior-y: contain;
		scrollbar-width: none;
		scroll-padding-top: 24px;
	}
	.history-list::-webkit-scrollbar {
		display: none;
	}
	.history-scroll-track {
		position: absolute;
		inset-block: 4px;
		inset-inline-end: -8.5px;
		width: 5px;
		pointer-events: none;
	}
	.history-scroll-dot {
		position: absolute;
		inset-inline-start: 0;
		top: calc(var(--scroll-progress, 0) * (100% - 5px));
		width: 5px;
		height: 5px;
		border-radius: 50%;
		background: color-mix(in srgb, var(--ink) 40%, transparent);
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
	.month-sum {
		font-weight: 500;
		font-variant-numeric: tabular-nums;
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
	.history-tile.selected {
		border-color: var(--ink);
		box-shadow: inset 0 0 0 1px var(--ink);
	}
	.history-cell-value {
		line-height: 1;
		white-space: nowrap;
	}
	.history-cell-value.compact {
		font-size: 9.5px;
		letter-spacing: -0.02em;
	}
	.history-cell-value.tight {
		font-size: 8px;
		letter-spacing: -0.04em;
	}
</style>
