<script lang="ts">
	import X from '@lucide/svelte/icons/x';
	import { page } from '$app/state';
	import { getAppState } from '../app-state.svelte';
	import { eraHref } from '../app-views';
	import type { EraHistoryPage, EraHistoryRow } from '../calendar-view';
	import {
		asDate,
		monthYearFormat,
		weekdayDateFormat,
		type DateKey
	} from '../calendar';
	import { eraValueLabel, type Era } from '../eras';
	import { createRemoteQuery } from '../remote-query.svelte';

	const dateColumns = ['weekday', 'month', 'day', 'year'];

	let {
		era,
		idPrefix,
		onunmark
	}: {
		era: Era;
		idPrefix: string;
		onunmark: (date: DateKey) => void;
	} = $props();
	const app = getAppState();
	let cursors = $state.raw<DateKey[]>([]);
	let list = $state<HTMLUListElement>();

	const history = createRemoteQuery<EraHistoryPage>({ rows: [] }, (signal) => {
		app.revision;
		const query = new URLSearchParams();
		const cursor = cursors.at(-1);
		if (cursor) query.set('before', cursor);
		return fetch(`/api/eras/${era.id}/history?${query}`, { signal }).then((response) => {
			if (!response.ok) throw new Error('History unavailable');
			return response.json() as Promise<EraHistoryPage>;
		});
	});

	function showPage(next: DateKey[]) {
		cursors = next;
		list?.scrollTo(0, 0);
	}

	const historyMonths = $derived.by(() => {
		const months = new Map<string, EraHistoryRow[]>();
		for (const entry of history.data.rows) {
			const month = entry.date.slice(0, 7);
			if (!months.has(month)) months.set(month, []);
			months.get(month)!.push(entry);
		}
		return months;
	});
</script>

<ul class="history-list" aria-label="Linked days" aria-busy={history.loading} bind:this={list}>
	{#each historyMonths as [month, entries] (month)}
		<li class="history-month">
			<h3>{monthYearFormat.format(asDate(entries[0].date))}</h3>
			<ul>
				{#each entries as { date, entry, emoji, preview } (date)}
					{@const day = asDate(date)}
					{@const parts = weekdayDateFormat.formatToParts(day)}
					<li class="history-day">
						<a
							href={eraHref(page.url.pathname, era.id, date)}
							aria-label={weekdayDateFormat.format(day) + (emoji ? ' ' + emoji : '')}
							aria-describedby={preview ? idPrefix + '-' + date : undefined}
						>
							<span class="history-date">
								<span class="history-emoji" aria-hidden="true">{emoji ?? ''}</span>
								<time datetime={date}>
									{#each dateColumns as column (column)}
										<span class:day-number={column === 'day'}
											>{parts.find(({ type }) => type === column)?.value}</span
										>
									{/each}
								</time>
							</span>
							{#if preview}<span class="note-preview" id={idPrefix + '-' + date}>{preview}</span
								>{/if}
						</a>
						<span class="duration">{eraValueLabel(era.linkedValue, entry)}</span>
						{#if entry.marked}
							<button
								type="button"
								class="era-icon-btn sm unmark"
								aria-label={'Unmark ' + date}
								onclick={() => onunmark(date)}
								><X size={13} strokeWidth={1.75} aria-hidden="true" /></button
							>
						{/if}
					</li>
				{/each}
			</ul>
		</li>
	{/each}
</ul>
{#if history.error}
	<p role="alert">Could not load linked days. <button type="button" class="era-btn" onclick={history.retry}>Retry</button></p>
{/if}
{#if cursors.length || history.data.before}
	<nav class="history-pages" aria-label="Linked day pages">
		<button class="era-btn" type="button" disabled={history.loading || !cursors.length} onclick={() => showPage(cursors.slice(0, -1))}>Newer</button>
		<button class="era-btn" type="button" disabled={history.loading || !history.data.before} onclick={() => { if (history.data.before) showPage([...cursors, history.data.before]); }}>Older</button>
	</nav>
{/if}

<style>
	a {
		display: block;
		overflow-wrap: anywhere;
	}
	a:hover {
		background: var(--hover);
	}
	a:focus-visible {
		outline-offset: -2px;
	}
	.history-list {
		margin-top: 8px;
		max-block-size: min(18rem, 40dvh);
		overflow-y: auto;
		overscroll-behavior-y: contain;
		scrollbar-gutter: stable;
		scroll-padding-top: 24px;
	}
	.history-month h3 {
		position: sticky;
		inset-block-start: 0;
		z-index: 1;
		padding: 4px;
		background: var(--paper);
		color: var(--muted);
		font-size: 12px;
	}
	.history-day {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto 30px;
		align-items: center;
		border-top: 1px solid var(--line);
		font-size: 13px;
	}
	.history-list a {
		min-width: 0;
		padding: 7px 4px;
		color: var(--accent);
	}
	.history-date {
		display: flex;
		align-items: center;
		gap: 4px;
	}
	.history-emoji {
		flex: 0 0 1.4em;
		text-align: center;
	}
	.note-preview {
		display: block;
		overflow: hidden;
		margin-top: 3px;
		color: var(--muted);
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	.history-list time {
		display: grid;
		grid-template-columns: 4ch 4ch 2ch 4ch;
		gap: 0.55em;
		font-variant-numeric: tabular-nums;
	}
	.day-number {
		text-align: right;
	}
	.duration {
		font-size: 12px;
		color: var(--muted);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.history-list .unmark {
		margin-inline-start: 6px;
		color: var(--ink);
	}
	.history-pages {
		display: flex;
		justify-content: space-between;
		margin-top: 4px;
	}
</style>
