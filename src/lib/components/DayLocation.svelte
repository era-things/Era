<script lang="ts">
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import { getAppState } from '../app-state.svelte';
	import type { DateKey } from '../calendar';
	import { locationPalette } from '../locations';
	import MenuPopover from './MenuPopover.svelte';

	let { day }: { day: DateKey } = $props();

	const maskId = $props.id();
	const topLayer = 'M12 2.5 22 8 12 13.5 2 8Z';
	const app = getAppState();
	const locations = $derived(app.data.locations);
	const currentId = $derived(app.data.locationDays[day]);
	const current = $derived(currentId ? locations.find((item) => item.id === currentId) : undefined);
	const palette = $derived(current && locationPalette(current));
	const label = $derived(current ? `Change backdrop (${current.name})` : 'Backdrop');
	const choiceItems = $derived([
		...(current ? [{ id: '', name: 'Empty' }] : []),
		...locations
			.filter((item) => !item.archived && item.id !== currentId)
			.map((item) => ({ id: item.id, name: item.name, color: locationPalette(item).bright }))
	]);
</script>

<span
	class="day-location"
	class:assigned={current !== undefined}
	role="group"
	aria-label="Day backdrop"
	style:--location-fill={palette?.faint}
>
	<MenuPopover
		items={choiceItems}
		emptyText="No backdrops"
		triggerClass="location-trigger"
		triggerAriaLabel={label}
		triggerTitle={label}
		menuClass="location-choices"
		menuRole="group"
		menuAriaLabel="Choose backdrop"
		onselect={(item) => app.setLocationDays(item.id || null, [day])}
	>
		{#snippet trigger()}
			{#if current}
				<span class="loc-dot" style:background={palette?.bright} aria-hidden="true"></span>
				<span class="era-truncate">{current.name}</span>
			{:else}
				<svg
					width="14"
					height="14"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linejoin="round"
					aria-hidden="true"
				>
					<mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
						<rect width="24" height="24" fill="white" stroke="none" />
						<path d={topLayer} fill="black" stroke="black" stroke-width="5.6" />
					</mask>
					<path
						d="M12 10.1 22 15.6 12 21.1 2 15.6Z"
						fill="currentColor"
						mask={'url(#' + maskId + ')'}
					/>
					<path d={topLayer} />
				</svg>
			{/if}
			<ChevronDown size={12} aria-hidden="true" />
		{/snippet}
	</MenuPopover>
</span>

<style>
	.day-location {
		display: inline-flex;
		max-width: 100%;
		min-width: 0;
	}
	.day-location :global(.location-trigger) {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		min-width: 0;
		min-block-size: calc(1lh + 8px);
		padding: 3px 5px;
		border: 1px solid var(--line);
		border-radius: 3px;
		color: var(--muted);
	}
	.assigned :global(.location-trigger) {
		border-color: transparent;
		background: var(--location-fill);
		color: var(--ink);
	}
	.day-location :global(.location-trigger:is(:hover, [aria-expanded='true'])) {
		background: var(--hover-soft);
	}
	.assigned :global(.location-trigger:is(:hover, [aria-expanded='true'])) {
		background: color-mix(in srgb, var(--location-fill), var(--ink) 8%);
	}
	.loc-dot,
	.day-location :global(.location-trigger svg) {
		flex: none;
	}
	.loc-dot {
		width: 7px;
		height: 7px;
		border-radius: 2px;
	}
	.day-location :global(.location-choices) {
		display: grid;
		min-width: 160px;
		max-height: 55dvh;
		overflow-y: auto;
	}
</style>
