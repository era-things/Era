<script lang="ts">
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import { asDate, shortDateFormat, type DateKey } from '../calendar';
	import type { LocationSummary } from '../calendar-view';
	import { datesToMark } from '../eras';
	import {
		locationPalette,
		locationStays,
		type Location,
		type LocationDays,
		type LocationStay
	} from '../locations';
	import { createRemoteQuery } from '../remote-query.svelte';
	import DatePicker from './DatePicker.svelte';
	import LocationEditor from './LocationEditor.svelte';
	import MarkdownPreview from './MarkdownPreview.svelte';

	let {
		location,
		summary,
		locationDays,
		today,
		revision,
		onsave,
		onmark,
		ondelete,
		onpickrange
	}: {
		location: Location;
		summary?: LocationSummary;
		locationDays: LocationDays;
		today: DateKey;
		revision: string | null;
		onsave: (location: Location) => boolean;
		onmark: (locationId: string | null, dates: readonly DateKey[]) => boolean;
		ondelete?: (id: string) => boolean;
		onpickrange?: (id: string) => void;
	} = $props();

	const titleId = $props.id();
	let editing = $state(false);
	let rangeOpen = $state(false);
	let from = $state('');
	let through = $state('');
	let rangeError = $state('');
	let staysOpen = $state(false);

	const palette = $derived(locationPalette(location));
	const active = $derived(!location.archived && location.autoMarkedThrough !== undefined);
	const localStays = $derived(locationStays(locationDays, location.id));
	const dayCount = $derived(summary?.count ?? localStays.reduce((sum, s) => sum + s.days, 0));

	const remoteStays = createRemoteQuery<{ stays: LocationStay[] }>({ stays: [] }, (signal) => {
		revision;
		if (!staysOpen) return Promise.resolve({ stays: [] });
		return fetch(`/api/locations/${location.id}`, { signal }).then((response) => {
			if (!response.ok) throw new Error('Stays unavailable');
			return response.json() as Promise<{ stays: LocationStay[] }>;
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
		if (onsave({ ...location, archived: !location.archived, autoMarkedThrough: undefined }))
			rangeOpen = false;
	}

	function toggleRange() {
		rangeOpen = !rangeOpen;
		from = through = today;
		rangeError = '';
	}

	function submitRange(assign: boolean) {
		const dates = datesToMark(from, through);
		if (!dates) {
			rangeError = 'Enter a start and end date in order.';
			return;
		}
		if (onmark(assign ? location.id : null, dates)) rangeOpen = false;
	}
</script>

<article
	class="era-card"
	aria-labelledby={titleId}
	style:--loc-color={palette.bright}
	style:--loc-medium={palette.medium}
	style:--loc-faint={palette.faint}
>
	<div class="era-heading">
		<h2 id={titleId} class="era-title">
			<span class="loc-band-swatch" aria-hidden="true"></span>{location.name}
		</h2>
		<div class="era-actions">
			{#if !location.archived}
				<label class={['active', active && 'checked']}>
					<input
						type="checkbox"
						checked={active}
						onchange={(event) =>
							onsave({
								...location,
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
				>{location.archived ? 'Restore' : 'Archive'}</button
			>
		</div>
	</div>
	{#if active}
		<div class="active-note">Auto-marks today & new days automatically</div>
	{/if}
	{#if editing}
		<LocationEditor
			{location}
			onsave={(next) => {
				if (onsave(next)) editing = false;
			}}
			oncancel={() => (editing = false)}
			ondelete={ondelete
				? () => {
						if (!ondelete(location.id)) return false;
						editing = false;
						return true;
					}
				: undefined}
		/>
	{:else if location.description}
		<MarkdownPreview value={location.description} compact regionLabel="Backdrop description" />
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
			{#if !location.archived}
				<button type="button" class="era-btn" aria-expanded={rangeOpen} onclick={toggleRange}
					>Mark date range</button
				>
			{/if}
		</div>
		{#if rangeOpen}
			<form
				class="range-form"
				onsubmit={(event) => {
					event.preventDefault();
					submitRange(true);
				}}
			>
				<DatePicker label="From" bind:value={from} {today} />
				<DatePicker label="Through" bind:value={through} {today} />
				<button class="era-btn era-btn-primary" type="submit">Set days</button>
				<button class="era-btn" type="button" onclick={() => submitRange(false)}>Clear days</button>
				{#if onpickrange}
					<button
						class="era-btn"
						type="button"
						onclick={() => {
							rangeOpen = false;
							onpickrange(location.id);
						}}>Pick on grid</button
					>
				{/if}
				{#if rangeError}<p role="alert" class="era-error">{rangeError}</p>{/if}
			</form>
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
	.loc-band-swatch {
		display: inline-block;
		flex: none;
		width: 11px;
		height: 11px;
		border: 1.5px solid color-mix(in srgb, var(--loc-color) 48%, var(--paper));
		border-radius: 3px;
		background: color-mix(in srgb, var(--loc-medium) 32%, var(--paper));
	}
	.active {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 12px;
	}
	.active.checked {
		padding: 2px 7px;
		border: 1px solid color-mix(in srgb, var(--loc-color) 42%, var(--line));
		border-radius: 4px;
		background: var(--loc-faint);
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
