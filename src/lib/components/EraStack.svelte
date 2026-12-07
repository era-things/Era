<script lang="ts">
	import Plus from '@lucide/svelte/icons/plus';
	import { Tabs } from 'bits-ui';
	import { tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { getAppState } from '../app-state.svelte';
	import { eraHref } from '../app-views';
	import type { DateKey } from '../calendar';
	import { activeSortedEras, eraPalette, type Era } from '../eras';
	import EraCard from './EraCard.svelte';
	import EraEditor from './EraEditor.svelte';
	import EraIcon from './EraIcon.svelte';

	let {
		unavailable,
		selectedDay,
		selectedId,
		onselect,
		onselectday,
		onpickrange
	}: {
		unavailable: boolean;
		selectedDay?: DateKey;
		selectedId: string | null;
		onselect: (id: string | null) => void;
		onselectday?: (day: DateKey) => void;
		onpickrange?: (id: string) => void;
	} = $props();

	const app = getAppState();
	const eras = $derived(app.data.eras);
	const today = $derived(app.today);
	let creating = $state(false);
	let tags = $state<HTMLDivElement | null>(null);
	const orderedEras = $derived([...activeSortedEras(eras), ...eras.filter(({ archived }) => archived)]);
	const selectedEra = $derived(eras.find(({ id }) => id === selectedId) ?? orderedEras[0]);

	$effect(() => {
		if (!tags || !selectedEra || creating) return;
		const button = tags.querySelector('[aria-selected="true"]');
		if (!button) return;
		const strip = tags.getBoundingClientRect();
		const tag = button.getBoundingClientRect();
		if (tag.left < strip.left) tags.scrollLeft += tag.left - strip.left;
		else if (tag.right > strip.right) tags.scrollLeft += tag.right - strip.right;
	});

	function select(id: string) {
		creating = false;
		onselect(id);
	}

	export async function revealSelection() {
		creating = false;
		await tick();
		const tag = tags?.querySelector<HTMLButtonElement>('[aria-selected="true"]');
		tag?.focus({ preventScroll: true });
		tag?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
	}

	function create(era: Era) {
		if (!app.saveEra(era)) return;
		select(era.id);
		void goto(eraHref(page.url.pathname, era.id), { reset: false });
	}

	function remove(id: string) {
		if (!app.deleteEra(id)) return false;
		onselect(orderedEras[0]?.id ?? null);
		if (page.url.searchParams.get('era') === id)
			void goto(eraHref(page.url.pathname), { reset: false });
		return true;
	}
</script>

<div class="era-stack">
	<Tabs.Root class="contents" value={creating ? '' : (selectedEra?.id ?? '')} onValueChange={select}>
		<div class="era-picker">
			{#if orderedEras.length}
				<Tabs.List class="era-tags" aria-label="Select era" bind:ref={tags}>
					{#each orderedEras as era (era.id)}
						{@const palette = eraPalette(era)}
						<Tabs.Trigger
							class={['era-tag', era.archived && 'archived']}
							value={era.id}
							title={era.archived ? `${era.name} (archived)` : era.name}
							style={`--era-color:${palette.bright};--era-faint:${palette.faint}`}
						>
							<EraIcon icon={era.icon} size={13} />
							<span class="era-truncate">{era.name}</span>
						</Tabs.Trigger>
					{/each}
				</Tabs.List>
			{/if}
			<button class="era-btn-sm new-era" type="button" aria-label="New era" title="New era" disabled={creating} onclick={() => (creating = true)}>
				<Plus size={14} aria-hidden="true" />
				{#if !orderedEras.length}New era{/if}
			</button>
		</div>
		{#if unavailable}<p class="unavailable">Era unavailable.</p>{/if}
		{#if creating}
			<h2>New era</h2>
			<EraEditor onsave={create} oncancel={() => (creating = false)} />
		{:else if selectedEra}
			{#key selectedEra.id}
				<Tabs.Content value={selectedEra.id}>
					<EraCard
						era={selectedEra}
						summary={app.eraSummaries[selectedEra.id]}
						{today}
						{selectedDay}
						markedToday={Boolean(app.data.eraDays[today]?.[selectedEra.id]?.marked)}
						onsave={app.saveEra}
						onmark={app.changeEraMarks}
						ondelete={remove}
						{onselectday}
						{onpickrange}
					/>
				</Tabs.Content>
			{/key}
		{/if}
	</Tabs.Root>
</div>

<style>
	.era-stack {
		display: grid;
		gap: 10px;
		padding: 16px;
	}
	.era-picker {
		display: flex;
		align-items: start;
		min-width: 0;
		gap: 6px;
	}
	.era-picker :global(.era-tags) {
		display: flex;
		flex: 1;
		min-width: 0;
		gap: 5px;
		padding: 2px;
		overflow-x: auto;
		scrollbar-width: thin;
	}
	.era-picker :global(.era-tag) {
		display: flex;
		flex: none;
		align-items: center;
		gap: 5px;
		max-width: min(100%, 192px);
		min-height: 28px;
		padding: 3px 7px;
		border: 1px solid var(--line);
		border-radius: 4px;
		font-size: 12px;
	}
	.era-picker :global(.era-tag.archived) {
		color: var(--muted);
	}
	.era-picker :global(.era-tag:hover) {
		background: var(--hover);
	}
	.era-picker :global(.era-tag[aria-selected='true']) {
		border-color: color-mix(in srgb, var(--era-color) 45%, var(--line));
		background: var(--era-faint);
		color: var(--ink);
	}
	.era-picker :global(.era-tag svg) {
		flex: none;
		color: var(--era-color);
	}
	.new-era {
		display: inline-flex;
		flex: none;
		align-items: center;
		gap: 4px;
		margin-block-start: 2px;
		margin-inline-start: auto;
	}
	h2 {
		font-size: 15px;
		font-weight: 600;
	}
	.unavailable {
		padding-block: 8px;
		color: var(--muted);
		font-size: 13px;
	}
</style>
