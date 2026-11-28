<script lang="ts">
	import { Popover } from 'bits-ui';
	import History from '@lucide/svelte/icons/history';
	import { NUTRIENTS, type FoodItem } from '../nutrition';

	let { load, onselect }: { load: (signal: AbortSignal) => Promise<FoodItem[]>; onselect: (item: FoodItem) => boolean } = $props();
	let open = $state(false);
	let items = $state.raw<FoodItem[]>([]);
	let loading = $state(false);
	let error = $state(false);
	let retry = $state(0);
	let query = $state('');
	let search = $state<HTMLInputElement>();
	const matches = $derived(
		items.filter((item) => item.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
	);

	$effect(() => {
		if (!open) return;
		retry;
		const controller = new AbortController();
		loading = true;
		error = false;
		void load(controller.signal).then((value) => {
			if (!controller.signal.aborted) items = value;
		}).catch(() => {
			if (!controller.signal.aborted) error = true;
		}).finally(() => {
			if (!controller.signal.aborted) loading = false;
		});
		return () => {
			controller.abort();
			items = [];
		};
	});
</script>

<div class="history-root">
	<Popover.Root
		bind:open
		onOpenChange={(next) => {
			if (next) query = '';
		}}
	>
		<Popover.Trigger class="history-toggle" aria-label="Add previous item" title="Add previous item">
			<History size={16} strokeWidth={1.7} aria-hidden="true" />
		</Popover.Trigger>
		<Popover.Content
			class="history-menu"
			aria-label="Previous nutrition items"
			side="bottom"
			sideOffset={4}
			align="start"
			trapFocus={false}
			onOpenAutoFocus={(event) => {
				event.preventDefault();
				search?.focus();
			}}
		>
			<input
				bind:this={search}
				bind:value={query}
				aria-label="Find previous item"
				placeholder="Find item"
				type="search"
			/>
			<div class="results">
				{#if loading}
					<p role="status">Loading items…</p>
				{:else if error}
					<p role="alert">Could not load previous items. <button type="button" onclick={() => retry++}>Retry</button></p>
				{:else}
				{#each matches as item}
					<button
						class="previous-item"
						type="button"
						onclick={() => {
							if (onselect(item)) open = false;
						}}
					>
						<span class="name">{item.name}</span>
						<span class="nutrients"
							>{#each NUTRIENTS as nutrient}<span>{Math.round(item[nutrient.key])} {nutrient.shortLabel}</span
								>{/each}</span
						>
					</button>
				{:else}<p>{items.length ? 'No matching items' : 'No items from earlier days'}</p>{/each}
				{/if}
			</div>
		</Popover.Content>
	</Popover.Root>
</div>

<style>
	.history-root :global(button),
	button {
		border: 0;
		border-radius: 3px;
		background: transparent;
		color: var(--ink);
		font: inherit;
		cursor: pointer;
	}
	.history-root :global(button:hover),
	button:hover {
		background: var(--nutrition-hover);
	}
	.history-root :global(button:focus-visible),
	input:focus-visible {
		outline: 1px solid var(--accent);
		outline-offset: -1px;
	}
	.history-root :global(.history-toggle) {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 28px;
		height: var(--nutrition-row-height);
		padding: 0;
		color: var(--muted);
	}
	.history-root :global(.history-menu) {
		z-index: 20;
		width: min(320px, calc(100vw - 64px));
		padding: 6px;
		border: 1px solid var(--line);
		border-radius: 4px;
		background: var(--nutrition-surface);
		box-shadow: 0 3px 12px rgb(0 0 0 / 10%);
	}
	input {
		width: 100%;
		min-width: 0;
		height: 28px;
		padding: 4px 6px;
		border: 1px solid var(--line);
		border-radius: 3px;
		background: transparent;
		font: inherit;
		font-size: 12px;
		color: var(--ink);
	}
	.results {
		max-height: 220px;
		overflow: auto;
		margin-top: 4px;
	}
	.previous-item {
		display: grid;
		gap: 3px;
		width: 100%;
		padding: 6px;
		text-align: left;
	}
	.name {
		font-size: 12px;
		overflow-wrap: anywhere;
	}
	.nutrients {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		color: var(--muted);
		font-size: 11px;
		font-variant-numeric: tabular-nums;
	}
	p {
		margin: 8px 6px;
		font-size: 12px;
		color: var(--muted);
	}
</style>
