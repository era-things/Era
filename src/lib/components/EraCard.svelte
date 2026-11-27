<script lang="ts">
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import type { DateKey } from '../calendar';
	import type { DayEmojis } from '../day-emojis';
	import type { DayNotes } from '../day-notes';
	import { datesToMark, eraPalette, type Era, type EraDay } from '../eras';
	import DatePicker from './DatePicker.svelte';
	import EraEditor from './EraEditor.svelte';
	import EraHistoryList from './EraHistoryList.svelte';
	import EraStats from './EraStats.svelte';
	import MarkdownNote from './MarkdownNote.svelte';

	let {
		era,
		history,
		emojis,
		notes,
		today,
		onsave,
		onmark,
		onshow
	}: {
		era: Era;
		history: [DateKey, EraDay][];
		emojis: DayEmojis;
		notes: DayNotes;
		today: DateKey;
		onsave: (era: Era) => boolean;
		onmark: (id: string, mark: DateKey[], unmark: DateKey[]) => boolean;
		onshow: (id: string) => void;
	} = $props();

	const titleId = $props.id();
	let editing = $state(false);
	let rangeOpen = $state(false);
	let from = $state('');
	let through = $state('');
	let rangeError = $state('');
	let historyOpen = $state(false);

	function toggleArchive() {
		if (onsave({ ...era, archived: !era.archived, autoMarkedThrough: undefined }))
			rangeOpen = false;
	}

	function toggleRange() {
		rangeOpen = !rangeOpen;
		from = through = today;
		rangeError = '';
	}

	function markRange(event: SubmitEvent) {
		event.preventDefault();
		const dates = datesToMark(from, through);
		if (!dates) {
			rangeError = 'Enter a start and end date in order.';
			return;
		}
		if (onmark(era.id, dates, [])) rangeOpen = false;
	}
</script>

<article class="era-card" aria-labelledby={titleId}>
	<div class="era-heading">
		<h2 id={titleId} class="era-title" style:--era-color={eraPalette(era).bright}>
			<span class="era-swatch" aria-hidden="true"></span>{era.name}
		</h2>
		<div class="era-actions">
			<button type="button" class="era-btn" onclick={() => onshow(era.id)}>Show on grid</button>
			{#if !era.archived}
				<label class="active">
					<input
						type="checkbox"
						checked={era.autoMarkedThrough !== undefined}
						onchange={(event) =>
							onsave({
								...era,
								autoMarkedThrough: event.currentTarget.checked ? today : undefined
							})}
					/>
					Active
				</label>
			{/if}
			<button type="button" class="era-btn" disabled={editing} onclick={() => (editing = true)}>Edit</button>
			<button type="button" class="era-btn" onclick={toggleArchive}>{era.archived ? 'Restore' : 'Archive'}</button>
		</div>
	</div>
	{#if editing}
		<EraEditor
			{era}
			onsave={(next) => {
				if (onsave(next)) editing = false;
			}}
			oncancel={() => (editing = false)}
		/>
	{:else if era.description}
		<MarkdownNote
			value={era.description}
			readonly
			compact
			options={{ label: 'Era description' }}
			regionLabel="Era description"
		/>
	{/if}

	<section class="history" aria-label="Era history">
		<div class="era-heading">
			<div class="history-summary">
				<button
					type="button"
					class="era-btn history-toggle"
					disabled={!history.length}
					aria-expanded={historyOpen && history.length > 0}
					onclick={() => (historyOpen = !historyOpen)}
				>
					{#if historyOpen}<ChevronDown size={14} aria-hidden="true" />{:else}<ChevronRight size={14} aria-hidden="true" />{/if}
					Days <span>{history.length}</span>
				</button>
			</div>
			{#if !era.archived}
				<button type="button" class="era-btn" aria-expanded={rangeOpen} onclick={toggleRange}
					>Mark date range</button
				>
			{/if}
		</div>
		<EraStats
			{era}
			dayCount={history.length}
			entries={history.map(([, entry]) => entry)}
			idPrefix={titleId}
		/>
		{#if rangeOpen}
			<form class="range-form" onsubmit={markRange}>
				<DatePicker label="From" bind:value={from} {today} />
				<DatePicker label="Through" bind:value={through} {today} />
				<button class="era-btn era-btn-primary" type="submit">Mark days</button>
				{#if rangeError}<p role="alert" class="era-error">{rangeError}</p>{/if}
			</form>
		{/if}
		{#if historyOpen && history.length}
			<EraHistoryList
				{era}
				{history}
				{emojis}
				{notes}
				idPrefix={titleId}
				onunmark={(date) => onmark(era.id, [], [date])}
			/>
		{/if}
	</section>
</article>

<style>
	.era-card {
		display: grid;
		gap: 10px;
		min-width: 0;
		padding: 12px;
		border: 1px solid var(--line);
		border-radius: 4px;
		background: var(--paper);
	}
	.era-heading,
	.history-summary,
	.era-actions {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 8px;
	}
	.era-heading {
		justify-content: space-between;
	}
	h2 {
		margin: 0;
		font-size: 15px;
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.era-swatch {
		display: inline-block;
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--era-color);
	}
	.era-title .era-swatch {
		margin-inline-end: 8px;
	}
	.active {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 12px;
		cursor: pointer;
	}
	.active input {
		margin: 0;
		accent-color: var(--accent);
	}
	.history {
		margin-top: 6px;
	}
	.history-summary {
		column-gap: 12px;
	}
	.history-toggle {
		display: inline-flex;
		align-items: center;
		gap: 4px;
	}
	.history-toggle span {
		color: var(--muted);
		font-variant-numeric: tabular-nums;
	}
	.range-form {
		display: flex;
		align-items: end;
		gap: 8px;
		flex-wrap: wrap;
		margin-top: 8px;
	}
	.range-form [role='alert'] {
		flex-basis: 100%;
	}
</style>
