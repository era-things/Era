<script lang="ts">
	import { tick } from 'svelte';
	import EyeOff from '@lucide/svelte/icons/eye-off';
	import { getAppState } from '../app-state.svelte';
	import { masonry } from '../masonry';
	import {
		WIDGETS,
		type Widget,
		type WidgetId,
		type WidgetVisibility
	} from '../widgets';
	import Disclosure from './Disclosure.svelte';
	import WidgetPreview from './WidgetPreview.svelte';

	const visibilityOptions = {
		pinned: { label: 'Pinned', description: 'Show every day', next: 'available' },
		available: { label: 'Available', description: 'Offer in Add widget', next: 'with-data' },
		'with-data': { label: 'With data', description: 'Show on days with nonempty entries', next: 'pinned' }
	} as const satisfies Record<
		Exclude<WidgetVisibility, 'hidden'>,
		{ label: string; description: string; next: Exclude<WidgetVisibility, 'hidden'> }
	>;

	const app = getAppState();
	const layout = $derived(app.data.layout);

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
		app.setWidgetSettings(id, { visibility: hidden ? 'hidden' : 'available' });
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
			class={['era-card built-in-row', definition.skins.length > 1 && 'has-skins', visibility === 'pinned' && 'pinned']}
			data-widget-id={definition.id}
		>
			<div class="card-header">
				<span class="card-title">{definition.name}</span>
				<div class="card-actions">
					<button
						type="button"
						class="era-btn action-btn visibility-button"
						data-visibility={visibility}
						aria-label={`${definition.name} visibility: ${option.label}. Change to ${visibilityOptions[option.next].label}`}
						title={`${option.description}. Click to change to ${visibilityOptions[option.next].label}.`}
						onclick={() => app.setWidgetSettings(definition.id, { visibility: option.next })}
					>{option.label}</button>
					<button
						type="button"
						class="era-btn action-btn hide-button"
						aria-label={'Hide ' + definition.name}
						title={'Hide ' + definition.name}
						onclick={() => setHidden(definition.id, true)}
					>
						<EyeOff size={14} strokeWidth={1.5} aria-hidden="true" />
					</button>
				</div>
			</div>
			<WidgetPreview
				{definition}
				{settings}
				onchange={(skin) => app.setWidgetSettings(definition.id, { skin })}
			/>
		</div>
	{/if}
{/snippet}

<div class="widgets-layout" bind:this={root}>
	<section aria-label="Widgets">
		<h2>Widgets</h2>
		<div
			class="widgets-grid"
			data-masonry={masonryReady}
			use:masonry={() => (masonryReady = true)}
		>
			{#each visibleWidgets as definition (definition.id)}{@render widgetCard(definition)}{/each}
		</div>
	</section>
	{#if hiddenWidgets.length}
		<Disclosure card class="hidden-widgets" bind:open={hiddenOpen}>
			{#snippet summary()}
				Hidden widgets <span class="hidden-count">{hiddenWidgets.length}</span>
			{/snippet}
			{#each hiddenWidgets as definition (definition.id)}
				<div class="hidden-row" data-widget-id={definition.id}>
					<span>{definition.name}</span>
					<button
						type="button"
						class="era-btn restore-widget"
						aria-label={'Restore ' + definition.name}
						onclick={() => setHidden(definition.id, false)}
					>Restore</button>
				</div>
			{/each}
		</Disclosure>
	{/if}
</div>

<style>
	section,
	.widgets-layout :global(.hidden-widgets) {
		margin-bottom: 20px;
	}
	h2 {
		margin-bottom: 12px;
		font-size: 17px;
		font-weight: 600;
	}
	.widgets-grid {
		display: grid;
		grid-auto-flow: dense;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		align-items: start;
		gap: 12px;
	}
	.widgets-grid[data-masonry='true'] {
		grid-auto-rows: 1px;
		row-gap: 0;
	}
	.built-in-row {
		grid-row-end: span var(--card-rows, 1);
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		gap: 6px;
		width: 100%;
		min-width: 0;
		padding: 6px 12px 8px;
		font-size: 14px;
	}
	.built-in-row.has-skins {
		padding-bottom: 4px;
	}
	.built-in-row.pinned {
		border-color: color-mix(in srgb, var(--accent) 30%, var(--line));
	}
	.card-header {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: 8px;
		width: 100%;
	}
	.card-title {
		font-weight: 600;
		line-height: 24px;
	}
	.card-actions {
		display: flex;
		align-items: center;
		gap: 4px;
	}
	.action-btn {
		display: grid;
		place-items: center;
		height: 24px;
		min-height: 24px;
		padding-block: 0;
		color: var(--muted);
	}
	.visibility-button {
		min-width: 68px;
		padding-inline: 6px;
		white-space: nowrap;
	}
	.visibility-button[data-visibility='pinned'] {
		border-color: var(--accent);
		background: var(--hover-soft);
		color: var(--accent);
	}
	.hide-button {
		width: 24px;
		padding-inline: 0;
	}
	.widgets-layout :global(.hidden-widgets) {
		padding: 0 12px;
	}
	.widgets-layout :global(.hidden-widgets[open]) {
		padding-bottom: 10px;
	}
	.widgets-layout :global(.hidden-widgets > summary) {
		padding-block: 10px;
		font-size: 14px;
		font-weight: 600;
	}
	.hidden-count {
		margin-left: -2px;
		font-size: 12px;
		font-weight: 400;
		color: var(--muted);
	}
	.hidden-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		border-top: 1px solid var(--line);
		padding-block: 6px;
		font-size: 14px;
	}
	@media (max-width: 700px) {
		.widgets-grid {
			grid-template-columns: minmax(0, 1fr);
		}
		.widgets-grid[data-masonry='true'] {
			grid-auto-rows: auto;
			row-gap: 12px;
		}
		.built-in-row {
			grid-row-end: auto;
		}
	}
</style>
