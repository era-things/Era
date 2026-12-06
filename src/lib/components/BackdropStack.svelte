<script lang="ts">
	import { getAppState } from '../app-state.svelte';
	import { activeSortedBackdrops, type Backdrop } from '../backdrops';
	import Disclosure from './Disclosure.svelte';
	import BackdropCard from './BackdropCard.svelte';
	import BackdropEditor from './BackdropEditor.svelte';

	let { onpickrange }: { onpickrange?: (id: string) => void } = $props();

	const app = getAppState();
	const backdrops = $derived(app.data.backdrops);
	const today = $derived(app.today);
	let creating = $state(false);
	let archivedOpen = $state(false);
	const orderedBackdrops = $derived(activeSortedBackdrops(backdrops));
	const archivedBackdrops = $derived(backdrops.filter(({ archived }) => archived));

	function create(backdrop: Backdrop) {
		if (!app.saveBackdrop(backdrop)) return;
		creating = false;
	}
</script>

{#snippet card(backdrop: Backdrop)}
	<BackdropCard
		{backdrop}
		summary={app.backdropSummaries[backdrop.id]}
		backdropDays={app.data.backdropDays}
		{today}
		onsave={app.saveBackdrop}
		onmark={app.setBackdropDays}
		ondelete={app.deleteBackdrop}
		{onpickrange}
	/>
{/snippet}

<div class="backdrop-stack">
	<button
		class="era-btn new-backdrop"
		type="button"
		disabled={creating}
		onclick={() => (creating = true)}>+ New backdrop</button
	>
	{#if creating}
		<h2>New backdrop</h2>
		<BackdropEditor onsave={create} oncancel={() => (creating = false)} />
	{/if}
	{#if orderedBackdrops.length}
		{#each orderedBackdrops as backdrop (backdrop.id)}
			{@render card(backdrop)}
		{/each}
	{:else if !creating}
		<p class="empty">No backdrops yet.</p>
	{/if}
	{#if archivedBackdrops.length}
		<Disclosure class="archived-backdrops" lazy bind:open={archivedOpen}>
			{#snippet summary()}Archived ({archivedBackdrops.length}){/snippet}
			<div class="archived-list">
				{#each archivedBackdrops as backdrop (backdrop.id)}
					{@render card(backdrop)}
				{/each}
			</div>
		</Disclosure>
	{/if}
</div>

<style>
	.backdrop-stack,
	.archived-list {
		display: grid;
		gap: 10px;
	}
	.backdrop-stack {
		padding: 16px;
	}
	.new-backdrop {
		justify-self: start;
	}
	h2 {
		font-size: 15px;
		font-weight: 600;
	}
	.backdrop-stack :global(.archived-backdrops summary) {
		padding: 6px 0;
		font-size: 13px;
		color: var(--muted);
	}
	.empty {
		color: var(--muted);
		font-size: 13px;
	}
</style>
