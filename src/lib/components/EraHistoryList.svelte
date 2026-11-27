<script lang="ts">
	import {
		asDate,
		monthYearFormat,
		weekdayDateFormat,
		type DateKey
	} from '../calendar';
	import type { DayEmojis } from '../day-emojis';
	import type { DayNotes } from '../day-notes';
	import { eraValueLabel, type Era, type EraDay } from '../eras';
	import { notePreview } from '../note-preview';

	const dateColumns = ['weekday', 'month', 'day', 'year'];

	let {
		era,
		history,
		emojis,
		notes,
		idPrefix,
		onunmark
	}: {
		era: Era;
		history: [DateKey, EraDay][];
		emojis: DayEmojis;
		notes: DayNotes;
		idPrefix: string;
		onunmark: (date: DateKey) => void;
	} = $props();

	const historyMonths = $derived.by(() => {
		const months = new Map<string, [DateKey, EraDay][]>();
		for (const entry of history) {
			const month = entry[0].slice(0, 7);
			if (!months.has(month)) months.set(month, []);
			months.get(month)!.push(entry);
		}
		return months;
	});
</script>

<ul class="history-list" aria-label="Linked days">
	{#each historyMonths as [month, entries] (month)}
		<li class="history-month">
			<h3>{monthYearFormat.format(asDate(entries[0][0]))}</h3>
			<ul>
				{#each entries as [date, entry] (date)}
					{@const day = asDate(date)}
					{@const parts = weekdayDateFormat.formatToParts(day)}
					{@const emoji = emojis[date]}
					{@const preview = notes[date] ? notePreview(notes[date]) : ''}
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
</style>
