<script lang="ts">
	import { tick } from 'svelte';
	import { masonry } from '../masonry';
	import {
		WIDGETS,
		type LayoutState,
		type Widget,
		type WidgetId,
		type WidgetSettings,
		type WidgetVisibility
	} from '../widgets';
	import WidgetPreview from './WidgetPreview.svelte';

	const visibilityOptions = {
		pinned: { label: 'Pinned', description: 'Show every day', next: 'available' },
		available: { label: 'Available', description: 'Offer in Add widget', next: 'with-data' },
		'with-data': { label: 'With data', description: 'Show on days with nonempty entries', next: 'pinned' }
	} as const satisfies Record<
		Exclude<WidgetVisibility, 'hidden'>,
		{ label: string; description: string; next: Exclude<WidgetVisibility, 'hidden'> }
	>;

	let {
		layout,
		onsettings
	}: {
		layout: LayoutState;
		onsettings: (id: WidgetId, patch: Partial<WidgetSettings>) => void;
	} = $props();

	let masonryReady = $state(false);
	let hiddenOpen = $state(false);
	let root: HTMLElement;

	const visibleWidgets = $derived(
		WIDGETS.filter(({ id }) => layout.widgets[id].visibility !== 'hidden')
	);
	const hiddenWidgets = $derived(
		WIDGETS.filter(({ id }) => layout.widgets[id].visibility === 'hidden')
	);

	async function setHidden(id: WidgetId, hidden: boolean) {
		if (!hidden && hiddenWidgets.length === 1) hiddenOpen = false;
		onsettings(id, { visibility: hidden ? 'hidden' : 'available' });
		await tick();
		const target = hidden
			? hiddenOpen
				? `[data-widget-id="${id}"] .restore-widget`
				: '.hidden-widgets summary'
			: `[data-widget-id="${id}"] .visibility-button`;
		root.querySelector<HTMLElement>(target)?.focus();
	}
</script>

{#snippet widgetCard(definition: Widget)}
	{@const settings = layout.widgets[definition.id]}
	{@const visibility = settings.visibility}
	{#if visibility !== 'hidden'}
		{@const option = visibilityOptions[visibility]}
		<div
			class="built-in-row"
			data-widget-id={definition.id}
			class:pinned={visibility === 'pinned'}
			class:has-skins={definition.skins.length > 1}
		>
			<div class="built-in-controls">
				<span>{definition.name}</span>
				<div class="widget-actions">
					<button
						type="button"
						class="era-btn widget-action visibility-button"
						data-visibility={visibility}
						aria-label={`${definition.name} visibility: ${option.label}. Change to ${visibilityOptions[option.next].label}`}
						title={`${option.description}. Click to change to ${visibilityOptions[option.next].label}.`}
						onclick={() => onsettings(definition.id, { visibility: option.next })}
					>{option.label}</button>
					<button
						type="button"
						class="era-btn widget-action hide-widget"
						aria-label={'Hide ' + definition.name}
						title={'Hide ' + definition.name}
						onclick={() => setHidden(definition.id, true)}
					>
						<svg
							aria-hidden="true"
							viewBox="0 0 24 24"
							width="14"
							height="14"
							fill="none"
							stroke="currentColor"
							stroke-width="1.5"
							stroke-linecap="round"
							stroke-linejoin="round"
						>
							<path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.2A10.6 10.6 0 0 1 12 5c6 0 10 7 10 7a16 16 0 0 1-2.2 2.8M6.4 6.4C3.6 8.5 2 12 2 12s4 7 10 7a10 10 0 0 0 5-1.4" />
						</svg>
					</button>
				</div>
			</div>
			<WidgetPreview
				{definition}
				{settings}
				onchange={(skin) => onsettings(definition.id, { skin })}
			/>
		</div>
	{/if}
{/snippet}

<div class="widgets-layout" bind:this={root}>
	<section class="built-in-measures" aria-label="Widgets">
		<h2>Widgets</h2>
		<div class="built-in-cards" data-masonry={masonryReady} use:masonry={() => (masonryReady = true)}>
			{#each visibleWidgets as definition (definition.id)}{@render widgetCard(definition)}{/each}
		</div>
	</section>
	{#if hiddenWidgets.length}
		<details class="hidden-widgets" bind:open={hiddenOpen}>
			<summary>Hidden widgets <span class="hidden-count">{hiddenWidgets.length}</span></summary>
			{#each hiddenWidgets as definition (definition.id)}
				<div class="hidden-widget" data-widget-id={definition.id}>
					<span>{definition.name}</span>
					<button
						type="button"
						class="era-btn restore-widget"
						aria-label={'Restore ' + definition.name}
						onclick={() => setHidden(definition.id, false)}
					>Restore</button>
				</div>
			{/each}
		</details>
	{/if}
</div>

<style>
	.built-in-measures,
	.hidden-widgets {
		max-width: 680px;
		margin-inline: auto;
		margin-bottom: 20px;
	}
	h2 {
		margin: 0 0 12px;
		font-size: 17px;
		font-weight: 600;
	}
	.built-in-cards {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		grid-auto-flow: dense;
		column-gap: 12px;
		row-gap: 12px;
		align-items: start;
	}
	.built-in-cards[data-masonry='true'] {
		grid-auto-rows: 1px;
		row-gap: 0;
	}
	.built-in-row {
		display: grid;
		width: 100%;
		grid-row-end: span var(--card-rows, 1);
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		gap: 6px;
		min-width: 0;
		padding: 6px 12px 8px;
		border: 1px solid var(--line);
		border-radius: 8px;
		background: var(--paper);
		font-size: 14px;
	}
	.built-in-row.pinned {
		border-color: color-mix(in srgb, var(--accent) 30%, var(--line));
	}
	.built-in-row.has-skins {
		padding-bottom: 4px;
	}
	.built-in-controls {
		width: 100%;
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: 8px;
	}
	.built-in-controls > span {
		font-weight: 600;
		line-height: 24px;
	}
	.widget-actions {
		display: flex;
		align-items: center;
		gap: 4px;
	}
	.widget-action {
		display: grid;
		place-items: center;
		height: 24px;
		padding: 0 6px;
		color: var(--muted);
		white-space: nowrap;
	}
	.hide-widget {
		width: 24px;
		padding: 0;
	}
	.visibility-button {
		min-width: 68px;
	}
	.visibility-button[data-visibility='pinned'] {
		color: var(--accent);
		background: var(--hover-soft);
		border-color: var(--accent);
	}
	.hidden-widgets {
		padding: 0 12px 10px;
		border: 1px solid var(--line);
		border-radius: 8px;
	}
	.hidden-widgets:not([open]) {
		padding-bottom: 0;
	}
	.hidden-widgets summary {
		padding: 10px 0;
		cursor: pointer;
		font-size: 14px;
		font-weight: 600;
	}
	.hidden-widgets summary:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}
	.hidden-count {
		margin-left: 6px;
		font-size: 12px;
		font-weight: 400;
		color: var(--muted);
	}
	.hidden-widget {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 6px 0;
		border-top: 1px solid var(--line);
		font-size: 14px;
	}
	@media (max-width: 700px) {
		.built-in-cards {
			grid-template-columns: minmax(0, 1fr);
		}
		.built-in-cards[data-masonry='true'] {
			grid-auto-rows: auto;
			row-gap: 12px;
		}
		.built-in-row {
			grid-row-end: auto;
		}
	}
</style>
