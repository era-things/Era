<script lang="ts">
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import type { DateKey } from '../calendar';
	import type { EraSummary } from '../calendar-view';
	import { datesToMark, eraPalette, type Era } from '../eras';
	import DatePicker from './DatePicker.svelte';
	import EraEditor from './EraEditor.svelte';
	import EraIcon from './EraIcon.svelte';
	import EraHistoryList from './EraHistoryList.svelte';
	import EraStats from './EraStats.svelte';
	import MarkdownPreview from './MarkdownPreview.svelte';

	let {
		era,
		summary,
		today,
		markedToday = false,
		focused,
		onfocuschange,
		onsave,
		onmark,
		onshow,
		ondelete,
		onpickrange
	}: {
		era: Era;
		summary?: EraSummary;
		today: DateKey;
		markedToday?: boolean;
		focused: boolean;
		onfocuschange: (focused: boolean) => boolean;
		onsave: (era: Era) => boolean;
		onmark: (id: string, mark: DateKey[], unmark: DateKey[]) => boolean;
		onshow: (id: string) => void;
		ondelete?: (id: string) => boolean;
		onpickrange?: (id: string) => void;
	} = $props();

	const titleId = $props.id();
	let editing = $state(false);
	let rangeOpen = $state(false);
	let from = $state('');
	let through = $state('');
	let rangeError = $state('');
	let historyOpen = $state(false);
	const dayCount = $derived(summary?.count ?? 0);
	const palette = $derived(eraPalette(era));
	const active = $derived(!era.archived && era.autoMarkedThrough !== undefined);

	function toggleArchive() {
		if (onsave({ ...era, archived: !era.archived, autoMarkedThrough: undefined }))
			rangeOpen = false;
	}

	function toggleRange() {
		rangeOpen = !rangeOpen;
		from = through = today;
		rangeError = '';
	}

	function submitRange(marked: boolean) {
		const dates = datesToMark(from, through);
		if (!dates) {
			rangeError = 'Enter a start and end date in order.';
			return;
		}
		if (onmark(era.id, marked ? dates : [], marked ? [] : dates)) rangeOpen = false;
	}

	function markRange(event: SubmitEvent) {
		event.preventDefault();
		submitRange(true);
	}
</script>

<article
	class="era-card"
	aria-labelledby={titleId}
	style:--era-color={palette.bright}
	style:--era-faint={palette.faint}
>
	<div class="era-heading">
		<h2 id={titleId} class="era-title">
			<EraIcon icon={era.icon} size={16} />{era.name}
		</h2>
		<div class="era-actions">
			<button type="button" class="era-btn" onclick={() => onshow(era.id)}>Show on grid</button>
			{#if !era.archived}
				<label class={['era-toggle', active && 'checked']}>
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
			<label class={['era-toggle', focused && 'checked']}>
				<input
					type="checkbox"
					checked={focused}
					onchange={(event) => {
						if (!onfocuschange(event.currentTarget.checked)) event.currentTarget.checked = focused;
					}}
				/>
				Focus
			</label>
			<button type="button" class="era-btn" disabled={editing} onclick={() => (editing = true)}>Edit</button>
			<button type="button" class="era-btn" onclick={toggleArchive}>{era.archived ? 'Restore' : 'Archive'}</button>
		</div>
	</div>
	{#if active}
		<div class="active-note">
			<span>Auto-marks daily</span>
			{#if !markedToday}
				<button type="button" class="era-btn-sm" onclick={() => onmark(era.id, [today], [])}
					>Mark today</button
				>
			{/if}
		</div>
	{/if}
	{#if editing}
		<EraEditor
			{era}
			onsave={(next) => {
				if (onsave(next)) editing = false;
			}}
			oncancel={() => (editing = false)}
			ondelete={ondelete
				? () => {
						if (!ondelete(era.id)) return false;
						editing = false;
						return true;
					}
				: undefined}
		/>
	{:else if era.description}
		<MarkdownPreview value={era.description} compact regionLabel="Era description" />
	{/if}

	<section class="history" aria-label="Era history">
		<div class="era-heading">
			<div class="history-summary">
				<button
					type="button"
					class="era-btn history-toggle"
					disabled={!dayCount}
					aria-expanded={historyOpen && dayCount > 0}
					onclick={() => (historyOpen = !historyOpen)}
				>
					{#if historyOpen}<ChevronDown size={14} aria-hidden="true" />{:else}<ChevronRight size={14} aria-hidden="true" />{/if}
					Days <span>{dayCount}</span>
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
			{dayCount}
			stats={summary?.stats}
			idPrefix={titleId}
		/>
		{#if rangeOpen}
			<form class="range-form" onsubmit={markRange}>
				<DatePicker label="From" bind:value={from} {today} />
				<DatePicker label="Through" bind:value={through} {today} />
				<button class="era-btn era-btn-primary" type="submit">Mark days</button>
				<button class="era-btn" type="button" onclick={() => submitRange(false)}>Unmark days</button>
				{#if onpickrange}
					<button
						class="era-btn"
						type="button"
						onclick={() => {
							rangeOpen = false;
							onpickrange(era.id);
						}}>Pick on grid</button
					>
				{/if}
				{#if rangeError}<p role="alert" class="era-error">{rangeError}</p>{/if}
			</form>
		{/if}
		{#if historyOpen && dayCount}
			<EraHistoryList
				{era}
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
		font-size: 15px;
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.era-title :global(svg) {
		margin-inline-end: 8px;
		vertical-align: -3px;
	}
	.era-toggle {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 12px;
	}
	.era-toggle.checked {
		padding: 2px 7px;
		border: 1px solid color-mix(in srgb, var(--era-color) 42%, var(--line));
		border-radius: 4px;
		background: var(--era-faint);
	}
	.active-note {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 12px;
		color: var(--muted);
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
