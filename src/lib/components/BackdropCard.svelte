<script lang="ts">
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import { asDate, shortDateFormat, type DateKey } from '../calendar';
	import type { BackdropSummary } from '../calendar-view';
	import {
		backdropPalette,
		backdropStays,
		type Backdrop,
		type BackdropDays,
		type BackdropStay
	} from '../backdrops';
	import { createRemoteQuery } from '../remote-query.svelte';
	import DateRangeForm from './DateRangeForm.svelte';
	import BackdropEditor from './BackdropEditor.svelte';
	import MarkdownPreview from './MarkdownPreview.svelte';

	let {
		backdrop,
		summary,
		backdropDays,
		today,
		onsave,
		onmark,
		ondelete,
		onpickrange
	}: {
		backdrop: Backdrop;
		summary?: BackdropSummary;
		backdropDays: BackdropDays;
		today: DateKey;
		onsave: (backdrop: Backdrop) => boolean;
		onmark: (backdropId: string | null, dates: readonly DateKey[]) => boolean;
		ondelete?: (id: string) => boolean;
		onpickrange?: (id: string) => void;
	} = $props();

	const titleId = $props.id();
	let editing = $state(false);
	let rangeOpen = $state(false);
	let staysOpen = $state(false);

	const palette = $derived(backdropPalette(backdrop));
	const active = $derived(!backdrop.archived && backdrop.autoMarkedThrough !== undefined);
	const localStays = $derived(backdropStays(backdropDays, backdrop.id));
	const dayCount = $derived(summary?.count ?? localStays.reduce((sum, s) => sum + s.days, 0));

	const remoteStays = createRemoteQuery<{ stays: BackdropStay[] }>({ stays: [] }, (signal) => {
		summary?.count;
		summary?.earliest;
		summary?.latest;
		if (!staysOpen) return Promise.resolve({ stays: [] });
		return fetch(`/api/backdrops/${backdrop.id}`, { signal }).then((response) => {
			if (!response.ok) throw new Error('Stays unavailable');
			return response.json() as Promise<{ stays: BackdropStay[] }>;
		});
	});
	const stays = $derived(
		staysOpen && remoteStays.data.stays.length ? remoteStays.data.stays : localStays
	);

	function formatSpan(start: DateKey, end: DateKey) {
		const a = shortDateFormat.format(asDate(start));
		return start === end ? a : `${a} – ${shortDateFormat.format(asDate(end))}`;
	}

	function toggleArchive() {
		if (onsave({ ...backdrop, archived: !backdrop.archived, autoMarkedThrough: undefined }))
			rangeOpen = false;
	}
</script>

<article
	class="era-card"
	aria-labelledby={titleId}
	style:--backdrop-color={palette.bright}
	style:--backdrop-medium={palette.medium}
	style:--backdrop-faint={palette.faint}
>
	<div class="era-heading">
		<h2 id={titleId} class="era-title">
			<span class="backdrop-band-swatch" aria-hidden="true"></span>{backdrop.name}
		</h2>
		<div class="era-actions">
			{#if !backdrop.archived}
				<label class={['active', active && 'checked']}>
					<input
						type="checkbox"
						checked={active}
						onchange={(event) =>
							onsave({
								...backdrop,
								autoMarkedThrough: event.currentTarget.checked ? today : undefined
							})}
					/>
					Active
				</label>
			{/if}
			<button type="button" class="era-btn" disabled={editing} onclick={() => (editing = true)}
				>Edit</button
			>
			<button type="button" class="era-btn" onclick={toggleArchive}
				>{backdrop.archived ? 'Restore' : 'Archive'}</button
			>
		</div>
	</div>
	{#if active}
		<div class="active-note">Auto-marks today & new days automatically</div>
	{/if}
	{#if editing}
		<BackdropEditor
			{backdrop}
			onsave={(next) => {
				if (onsave(next)) editing = false;
			}}
			oncancel={() => (editing = false)}
			ondelete={ondelete
				? () => {
						if (!ondelete(backdrop.id)) return false;
						editing = false;
						return true;
					}
				: undefined}
		/>
	{:else if backdrop.description}
		<MarkdownPreview value={backdrop.description} compact regionLabel="Backdrop description" />
	{/if}

	<section class="history" aria-label="Backdrop history">
		<div class="era-heading">
			<button
				type="button"
				class="era-btn history-toggle"
				disabled={!dayCount}
				aria-expanded={staysOpen && dayCount > 0}
				onclick={() => (staysOpen = !staysOpen)}
			>
				{#if staysOpen}<ChevronDown size={14} aria-hidden="true" />{:else}<ChevronRight
						size={14}
						aria-hidden="true"
					/>{/if}
				Days <span>{dayCount}</span>
			</button>
			{#if !backdrop.archived}
				<button type="button" class="era-btn" aria-expanded={rangeOpen} onclick={() => (rangeOpen = !rangeOpen)}
					>Mark date range</button
				>
			{/if}
		</div>
		{#if rangeOpen}
			<DateRangeForm
				{today}
				submitLabel="Set days"
				clearLabel="Clear days"
				onsubmit={(dates, assign) => {
					const ok = onmark(assign ? backdrop.id : null, dates);
					if (ok) rangeOpen = false;
					return ok;
				}}
				onpickrange={onpickrange
					? () => {
							rangeOpen = false;
							onpickrange(backdrop.id);
						}
					: undefined}
			/>
		{/if}
		{#if staysOpen && stays.length}
			<ul class="stays-list" aria-label="Backdrop date ranges">
				{#each stays as stay (`${stay.start}:${stay.end}`)}
					<li>
						<span>{formatSpan(stay.start, stay.end)}</span>
						<span class="stay-days">{stay.days}d</span>
					</li>
				{/each}
			</ul>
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
		display: inline-flex;
		align-items: center;
		gap: 8px;
		font-size: 15px;
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.backdrop-band-swatch {
		display: inline-block;
		flex: none;
		width: 11px;
		height: 11px;
		border: 1.5px solid color-mix(in srgb, var(--backdrop-color) 48%, var(--paper));
		border-radius: 3px;
		background: color-mix(in srgb, var(--backdrop-medium) 32%, var(--paper));
	}
	.active {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 12px;
	}
	.active.checked {
		padding: 2px 7px;
		border: 1px solid color-mix(in srgb, var(--backdrop-color) 42%, var(--line));
		border-radius: 4px;
		background: var(--backdrop-faint);
	}
	.active-note {
		font-size: 12px;
		color: var(--muted);
	}
	.history {
		margin-top: 2px;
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
	.stays-list {
		display: grid;
		gap: 4px;
		margin-top: 8px;
		padding: 0;
		list-style: none;
		font-size: 12px;
		font-variant-numeric: tabular-nums;
	}
	.stays-list li {
		display: flex;
		justify-content: space-between;
		gap: 8px;
		padding-block: 2px;
		border-bottom: 1px solid var(--line);
	}
	.stay-days {
		color: var(--muted);
	}
</style>
