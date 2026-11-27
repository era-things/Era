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
	const actionClass = 'era-btn grid h-6 min-h-6 place-items-center py-0 text-muted';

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
			class={[
				'built-in-row row-end-[span_var(--card-rows,1)] grid w-full min-w-0 grid-cols-1 content-start gap-1.5 rounded-lg border bg-paper px-3 pt-1.5 text-[14px] [@media(max-width:700px)]:row-end-auto',
				definition.skins.length > 1 ? 'pb-1' : 'pb-2',
				visibility === 'pinned'
					? 'border-[color-mix(in_srgb,var(--accent)_30%,var(--line))]'
					: 'border-line'
			]}
			data-widget-id={definition.id}
		>
			<div class="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
				<span class="font-semibold leading-6">{definition.name}</span>
				<div class="flex items-center gap-1">
					<button
						type="button"
						class={[
							actionClass,
							'visibility-button min-w-[68px] px-1.5 whitespace-nowrap data-[visibility=pinned]:border-accent data-[visibility=pinned]:bg-hover-soft data-[visibility=pinned]:text-accent'
						]}
						data-visibility={visibility}
						aria-label={`${definition.name} visibility: ${option.label}. Change to ${visibilityOptions[option.next].label}`}
						title={`${option.description}. Click to change to ${visibilityOptions[option.next].label}.`}
						onclick={() => app.setWidgetSettings(definition.id, { visibility: option.next })}
					>{option.label}</button>
					<button
						type="button"
						class={[actionClass, 'w-6 px-0']}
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
	<section class="mx-auto mb-5 max-w-[680px]" aria-label="Widgets">
		<h2 class="mb-3 text-[17px] font-semibold">Widgets</h2>
		<div
			class="grid grid-flow-dense grid-cols-2 items-start gap-3 data-[masonry=true]:auto-rows-[1px] data-[masonry=true]:gap-y-0 [@media(max-width:700px)]:grid-cols-1 [@media(max-width:700px)]:data-[masonry=true]:auto-rows-auto [@media(max-width:700px)]:data-[masonry=true]:gap-y-3"
			data-masonry={masonryReady}
			use:masonry={() => (masonryReady = true)}
		>
			{#each visibleWidgets as definition (definition.id)}{@render widgetCard(definition)}{/each}
		</div>
	</section>
	{#if hiddenWidgets.length}
		<details class="hidden-widgets mx-auto mb-5 max-w-[680px] rounded-lg border border-line px-3 open:pb-2.5" bind:open={hiddenOpen}>
			<summary class="cursor-pointer py-2.5 text-[14px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
				Hidden widgets <span class="ml-1.5 text-[12px] font-normal text-muted">{hiddenWidgets.length}</span>
			</summary>
			{#each hiddenWidgets as definition (definition.id)}
				<div class="flex items-center justify-between gap-3 border-t border-line py-1.5 text-[14px]" data-widget-id={definition.id}>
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
