<script lang="ts">
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import { getAppState } from '../app-state.svelte';
	import type { DateKey } from '../calendar';
	import { backdropPalette } from '../backdrops';
	import MenuPopover from './MenuPopover.svelte';

	let { day }: { day: DateKey } = $props();

	const maskId = $props.id();
	const topLayer = 'M12 2.5 22 8 12 13.5 2 8Z';
	const app = getAppState();
	const backdrops = $derived(app.data.backdrops);
	const currentId = $derived(app.data.backdropDays[day]);
	const current = $derived(currentId ? backdrops.find((item) => item.id === currentId) : undefined);
	const palette = $derived(current && backdropPalette(current));
	const label = $derived(current ? `Change backdrop (${current.name})` : 'Backdrop');
	const choiceItems = $derived([
		...(current ? [{ id: '', name: 'Empty' }] : []),
		...backdrops
			.filter((item) => !item.archived && item.id !== currentId)
			.map((item) => ({ id: item.id, name: item.name, color: backdropPalette(item).bright }))
	]);
</script>

<span
	class="day-backdrop"
	class:assigned={current !== undefined}
	role="group"
	aria-label="Day backdrop"
	style:--backdrop-fill={palette?.faint}
>
	<MenuPopover
		items={choiceItems}
		emptyText="No backdrops"
		triggerClass="backdrop-trigger"
		triggerAriaLabel={label}
		triggerTitle={label}
		menuClass="backdrop-choices"
		menuRole="group"
		menuAriaLabel="Choose backdrop"
		onselect={(item) => app.setBackdropDays(item.id || null, [day])}
	>
		{#snippet trigger()}
			{#if current}
				<span class="backdrop-dot" style:background={palette?.bright} aria-hidden="true"></span>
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
	.day-backdrop {
		display: inline-flex;
		max-width: 100%;
		min-width: 0;
	}
	.day-backdrop :global(.backdrop-trigger) {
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
	.assigned :global(.backdrop-trigger) {
		border-color: transparent;
		background: var(--backdrop-fill);
		color: var(--ink);
	}
	.day-backdrop :global(.backdrop-trigger:is(:hover, [aria-expanded='true'])) {
		background: var(--hover-soft);
	}
	.assigned :global(.backdrop-trigger:is(:hover, [aria-expanded='true'])) {
		background: color-mix(in srgb, var(--backdrop-fill), var(--ink) 8%);
	}
	.backdrop-dot,
	.day-backdrop :global(.backdrop-trigger svg) {
		flex: none;
	}
	.backdrop-dot {
		width: 7px;
		height: 7px;
		border-radius: 2px;
	}
	.day-backdrop :global(.backdrop-choices) {
		display: grid;
		min-width: 160px;
		max-height: 55dvh;
		overflow-y: auto;
	}
</style>
