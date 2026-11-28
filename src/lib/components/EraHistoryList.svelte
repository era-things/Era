<script lang="ts">
	import { getAppState } from '../app-state.svelte';
	import type { EraHistoryPage, EraHistoryRow } from '../calendar-view';
	import {
		asDate,
		monthYearFormat,
		weekdayDateFormat,
		type DateKey
	} from '../calendar';
	import { eraValueLabel, type Era } from '../eras';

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
	let page = $state.raw<EraHistoryPage>({ rows: [] });
	let cursors = $state.raw<DateKey[]>([]);
	let pending = $state(true);
	let error = $state(false);
	let retry = $state(0);
	let list = $state<HTMLUListElement>();

	$effect(() => {
		app.revision;
		retry;
		const query = new URLSearchParams();
		const cursor = cursors.at(-1);
		if (cursor) query.set('before', cursor);
		const controller = new AbortController();
		pending = true;
		error = false;
		void fetch(`/api/eras/${era.id}/history?${query}`, { signal: controller.signal })
			.then((response) => {
				if (!response.ok) throw new Error('History unavailable');
				return response.json() as Promise<EraHistoryPage>;
			})
			.then((result) => {
				if (!controller.signal.aborted) page = result;
			})
			.catch(() => {
				if (!controller.signal.aborted) error = true;
			})
			.finally(() => {
				if (!controller.signal.aborted) pending = false;
			});
		return () => controller.abort();
	});

	function showPage(next: DateKey[]) {
		cursors = next;
		list?.scrollTo(0, 0);
	}

	const historyMonths = $derived.by(() => {
		const months = new Map<string, EraHistoryRow[]>();
		for (const entry of page.rows) {
			const month = entry.date.slice(0, 7);
			if (!months.has(month)) months.set(month, []);
			months.get(month)!.push(entry);
		}
		return months;
	});
</script>

<ul class="history-list" aria-label="Linked days" aria-busy={pending} bind:this={list}>
	{#each historyMonths as [month, entries] (month)}
		<li class="history-month">
			<h3>{monthYearFormat.format(asDate(entries[0].date))}</h3>
			<ul>
				{#each entries as { date, entry, emoji, preview } (date)}
					{@const day = asDate(date)}
					{@const parts = weekdayDateFormat.formatToParts(day)}
					<li class="history-day">
						<a
							href={'/eras?era=' + era.id + '&day=' + date}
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
								aria-label={'Unmark ' + date}
								onclick={() => onunmark(date)}>×</button
							>
						{/if}
					</li>
				{/each}
			</ul>
		</li>
	{/each}
</ul>
{#if error}
	<p role="alert">Could not load linked days. <button type="button" class="era-btn" onclick={() => retry++}>Retry</button></p>
{/if}
{#if cursors.length || page.before}
	<nav class="history-pages" aria-label="Linked day pages">
		<button class="era-btn" type="button" disabled={pending || !cursors.length} onclick={() => showPage(cursors.slice(0, -1))}>Newer</button>
		<button class="era-btn" type="button" disabled={pending || !page.before} onclick={() => { if (page.before) showPage([...cursors, page.before]); }}>Older</button>
	</nav>
{/if}

<style>
	ul {
		margin: 0;
		list-style: none;
		padding: 0;
	}
	a {
		display: block;
		color: inherit;
		text-decoration: none;
		overflow-wrap: anywhere;
	}
	a:hover {
		background: var(--hover);
	}
	a:focus-visible {
		outline: 2px solid var(--accent);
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
		margin: 0;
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
	.history-list button {
		min-height: 24px;
		padding: 0;
		margin-inline-start: 6px;
		border: 1px solid transparent;
		border-radius: 4px;
		background: transparent;
		font-size: 12px;
	}
	.history-list button:hover {
		background: var(--hover);
	}
	.history-pages {
		display: flex;
		justify-content: space-between;
		margin-top: 4px;
	}
</style>
