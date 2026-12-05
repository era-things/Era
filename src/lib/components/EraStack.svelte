<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { getAppState } from '../app-state.svelte';
	import { eraHref } from '../app-views';
	import { activeSortedEras, type Era } from '../eras';
	import Disclosure from './Disclosure.svelte';
	import EraCard from './EraCard.svelte';
	import EraEditor from './EraEditor.svelte';

	let {
		unavailable,
		onshow,
		ondelete,
		onpickrange
	}: {
		unavailable: boolean;
		onshow: (id: string) => void;
		ondelete?: (id: string) => void;
		onpickrange?: (id: string) => void;
	} = $props();

	const app = getAppState();
	const eras = $derived(app.data.eras);
	const today = $derived(app.today);
	let creating = $state(false);
	let archivedOpen = $state(false);
	const orderedEras = $derived(activeSortedEras(eras));
	const archivedEras = $derived(eras.filter(({ archived }) => archived));

	function create(era: Era) {
		if (!app.saveEra(era)) return;
		creating = false;
		void goto(eraHref(page.url.pathname, era.id), { reset: false });
	}

	function remove(id: string) {
		if (!app.deleteEra(id)) return false;
		ondelete?.(id);
		if (page.url.searchParams.get('era') === id)
			void goto(eraHref(page.url.pathname), { reset: false });
		return true;
	}
</script>

{#snippet card(era: Era)}
	<EraCard
		{era}
		summary={app.eraSummaries[era.id]}
		{today}
		markedToday={Boolean(app.data.eraDays[today]?.[era.id]?.marked)}
		focused={app.data.focusedEraId === era.id}
		onfocuschange={(focused) => app.setEraFocus(era.id, focused)}
		onsave={app.saveEra}
		onmark={app.changeEraMarks}
		{onshow}
		ondelete={remove}
		{onpickrange}
	/>
{/snippet}

<div class="era-stack">
	<button
		class="era-btn new-era"
		type="button"
		disabled={creating}
		onclick={() => (creating = true)}>+ New era</button
	>
	{#if creating}
		<h2>New era</h2>
		<EraEditor onsave={create} oncancel={() => (creating = false)} />
	{/if}
	{#if unavailable}<p class="unavailable">Era unavailable.</p>{/if}
	{#each orderedEras as era (era.id)}
		{@render card(era)}
	{/each}
	{#if archivedEras.length}
		<Disclosure class="archived-eras" lazy bind:open={archivedOpen}>
			{#snippet summary()}Archived ({archivedEras.length}){/snippet}
			<div class="archived-list">
				{#each archivedEras as era (era.id)}
					{@render card(era)}
				{/each}
			</div>
		</Disclosure>
	{/if}
</div>

<style>
	.era-stack,
	.archived-list {
		display: grid;
		gap: 10px;
	}
	.era-stack {
		padding: 16px;
	}
	.new-era {
		justify-self: end;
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
	.era-stack :global(.archived-eras) {
		border-top: 1px solid var(--line);
	}
	.era-stack :global(.archived-eras > summary) {
		padding: 8px 4px;
		color: var(--muted);
		font-size: 12px;
	}
</style>
