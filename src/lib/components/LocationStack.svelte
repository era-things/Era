<script lang="ts">
	import { getAppState } from '../app-state.svelte';
	import { activeSortedLocations, type Location } from '../locations';
	import Disclosure from './Disclosure.svelte';
	import LocationCard from './LocationCard.svelte';
	import LocationEditor from './LocationEditor.svelte';

	let { onpickrange }: { onpickrange?: (id: string) => void } = $props();

	const app = getAppState();
	const locations = $derived(app.data.locations);
	const today = $derived(app.today);
	let creating = $state(false);
	let archivedOpen = $state(false);
	const orderedLocations = $derived(activeSortedLocations(locations));
	const archivedLocations = $derived(locations.filter(({ archived }) => archived));

	function create(location: Location) {
		if (!app.saveLocation(location)) return;
		creating = false;
	}
</script>

{#snippet card(location: Location)}
	<LocationCard
		{location}
		summary={app.locationSummaries[location.id]}
		locationDays={app.data.locationDays}
		{today}
		revision={app.revision}
		onsave={app.saveLocation}
		onmark={app.setLocationDays}
		ondelete={app.deleteLocation}
		{onpickrange}
	/>
{/snippet}

<div class="location-stack">
	<button
		class="era-btn new-location"
		type="button"
		disabled={creating}
		onclick={() => (creating = true)}>+ New backdrop</button
	>
	{#if creating}
		<h2>New backdrop</h2>
		<LocationEditor onsave={create} oncancel={() => (creating = false)} />
	{/if}
	{#if orderedLocations.length}
		{#each orderedLocations as location (location.id)}
			{@render card(location)}
		{/each}
	{:else if !creating}
		<p class="empty">No backdrops yet.</p>
	{/if}
	{#if archivedLocations.length}
		<Disclosure class="archived-locations" lazy bind:open={archivedOpen}>
			{#snippet summary()}Archived ({archivedLocations.length}){/snippet}
			<div class="archived-list">
				{#each archivedLocations as location (location.id)}
					{@render card(location)}
				{/each}
			</div>
		</Disclosure>
	{/if}
</div>

<style>
	.location-stack,
	.archived-list {
		display: grid;
		gap: 10px;
	}
	.location-stack {
		padding: 16px;
	}
	.new-location {
		justify-self: start;
	}
	h2 {
		font-size: 15px;
		font-weight: 600;
	}
	.location-stack :global(.archived-locations summary) {
		padding: 6px 0;
		font-size: 13px;
		color: var(--muted);
	}
	.empty {
		color: var(--muted);
		font-size: 13px;
	}
</style>
