<script lang="ts">
	import X from '@lucide/svelte/icons/x';
	import { getAppState } from '../app-state.svelte';
	import type { DateKey } from '../calendar';
	import { locationPalette } from '../locations';
	import MenuPopover from './MenuPopover.svelte';

	let { day }: { day: DateKey } = $props();

	const app = getAppState();
	const locations = $derived(app.data.locations);
	const currentId = $derived(app.data.locationDays[day]);
	const current = $derived(currentId ? locations.find((item) => item.id === currentId) : undefined);
	let choosing = $state(false);
	const choices = $derived(locations.filter((item) => !item.archived && item.id !== currentId));
	const choiceItems = $derived(
		choices.map((item) => ({ id: item.id, name: item.name, color: locationPalette(item).bright }))
	);
</script>

{#if current || locations.some(({ archived }) => !archived)}
	<div class="day-location" role="group" aria-label="Day location">
		{#if current}
			<span class="tag" style:--loc-fill={locationPalette(current).faint}>
				<span class="loc-dot" style:background={locationPalette(current).bright} aria-hidden="true"></span>
				<span class="era-truncate" title={current.name}>{current.name}</span>
				<button
					type="button"
					class="era-icon-btn sm"
					aria-label={'Clear ' + current.name}
					title="Clear location"
					onclick={() => app.setLocationDays(null, [day])}
					><X size={12} strokeWidth={1.75} aria-hidden="true" /></button
				>
			</span>
		{/if}
		{#if choices.length}
			<MenuPopover
				open={choosing}
				onOpenChange={(next) => (choosing = next)}
				items={choiceItems}
				triggerClass="add-location"
				triggerLabel={current ? 'Change' : '+ Location'}
				menuClass="choices"
				menuRole="group"
				menuAriaLabel="Choose location"
				onselect={(item) => app.setLocationDays(item.id, [day])}
			/>
		{/if}
	</div>
{/if}

<style>
	.day-location {
		--menu-hover: var(--hover-soft);
		--icon-btn-hover: var(--hover-soft);
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px;
		margin-top: 8px;
		font-size: 12px;
	}
	.tag {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		max-width: 100%;
		padding: 2px 5px;
		border-radius: 3px;
		background: var(--loc-fill);
	}
	.loc-dot {
		flex: none;
		width: 7px;
		height: 7px;
		border-radius: 2px;
	}
	.day-location :global(.add-location) {
		border: 1px solid var(--line);
		border-radius: 3px;
		padding: 3px 5px;
		color: var(--muted);
	}
	.day-location :global(.add-location:hover) {
		background: var(--hover-soft);
	}
	.day-location :global(.choices) {
		display: grid;
		min-width: 160px;
	}
</style>
