<script lang="ts">
	import { goto } from '$app/navigation';
	import { getAppState } from '../app-state.svelte';
	import type { DateKey } from '../calendar';
	import { activeSortedEras, type Era, type EraDay } from '../eras';
	import EraCard from './EraCard.svelte';
	import EraEditor from './EraEditor.svelte';

	let {
		unavailable,
		onshow
	}: {
		unavailable: boolean;
		onshow: (id: string) => void;
	} = $props();

	const app = getAppState();
	const eras = $derived(app.data.eras);
	const eraDays = $derived(app.data.eraDays);
	const emojis = $derived(app.data.emojis);
	const notes = $derived(app.data.notes);
	const today = $derived(app.today);
	let creating = $state(false);
	let archivedOpen = $state(false);
	const orderedEras = $derived(activeSortedEras(eras));
	const archivedEras = $derived(eras.filter(({ archived }) => archived));
	const histories = $derived.by(() => {
		const entries = new Map(eras.map(({ id }) => [id, [] as [DateKey, EraDay][]]));
		if (!entries.size) return entries;
		for (const [date, day] of Object.entries(eraDays)) {
			for (const [id, entry] of Object.entries(day)) entries.get(id)?.push([date, entry]);
		}
		for (const history of entries.values()) history.sort(([a], [b]) => b.localeCompare(a));
		return entries;
	});

	function create(era: Era) {
		if (!app.saveEra(era)) return;
		creating = false;
		void goto('/eras?era=' + era.id, { reset: false });
	}
</script>

{#snippet card(era: Era)}
	<EraCard
		{era}
		history={histories.get(era.id) ?? []}
		{emojis}
		{notes}
		{today}
		onsave={app.saveEra}
		onmark={app.changeEraMarks}
		{onshow}
	/>
{/snippet}

<div class="grid gap-2.5 p-4">
	<button
		class="era-btn justify-self-end"
		type="button"
		disabled={creating}
		onclick={() => (creating = true)}>+ New era</button
	>
	{#if creating}
		<h2 class="m-0 text-[15px] font-semibold">New era</h2>
		<EraEditor onsave={create} oncancel={() => (creating = false)} />
	{/if}
	{#if unavailable}<p class="m-0 py-2 text-[13px] text-[var(--muted)]">Era unavailable.</p>{/if}
	{#each orderedEras as era (era.id)}
		{@render card(era)}
	{/each}
	{#if archivedEras.length}
		<details class="border-t border-[var(--line)]" bind:open={archivedOpen}>
			<summary class="cursor-pointer px-1 py-2 text-[12px] text-[var(--muted)]"
				>Archived ({archivedEras.length})</summary
			>
			{#if archivedOpen}
				<div class="grid gap-2.5">
					{#each archivedEras as era (era.id)}
						{@render card(era)}
					{/each}
				</div>
			{/if}
		</details>
	{/if}
</div>
