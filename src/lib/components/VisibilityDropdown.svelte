<script lang="ts">
	import Chevron from './Chevron.svelte';

	type Option = { id: string; name: string; color: string };

	let {
		label,
		accessibleLabel,
		panelLabel,
		groups,
		visibleIds,
		up = false,
		onreset,
		onclear,
		ontoggle,
		onisolate
	}: {
		label: string;
		accessibleLabel: string;
		panelLabel: string;
		groups: { label?: string; options: Option[] }[];
		visibleIds: ReadonlySet<string>;
		up?: boolean;
		onreset: () => void;
		onclear?: () => void;
		ontoggle: (id: string) => void;
		onisolate?: (id: string) => void;
	} = $props();

	let open = $state(false);
	let trigger: HTMLButtonElement;
	let panel = $state<HTMLDivElement>();
	const menuId = $props.id();
	const allSelected = $derived(
		groups.every(({ options }) => options.every(({ id }) => visibleIds.has(id)))
	);
</script>

{#snippet optionButton({ id, name, color }: Option)}
	<button
		type="button"
		class="option"
		style:--option-color={color}
		aria-pressed={visibleIds.has(id)}
		aria-keyshortcuts={onisolate ? 'Shift+Enter' : undefined}
		title={onisolate ? 'Double-click or Shift-click to show only this era' : undefined}
		onclick={(event) => {
			if (onisolate && event.shiftKey) onisolate(id);
			else if (!onisolate || event.detail <= 1) ontoggle(id);
		}}
		ondblclick={(event) => {
			if (!event.shiftKey) onisolate?.(id);
		}}
		onkeydown={(event) => {
			if (onisolate && event.shiftKey && event.key === 'Enter') {
				event.preventDefault();
				onisolate(id);
			}
		}}
	>
		<span class="check" aria-hidden="true">✓</span>
		<span class="swatch" aria-hidden="true"></span>
		<span>{name}</span>
	</button>
{/snippet}

<svelte:window
	onkeydown={(event) => {
		if (open && event.key === 'Escape') {
			open = false;
			trigger.focus();
		}
	}}
	onclickcapture={(event) => {
		const target = event.target;
		if (open && target instanceof Node && !trigger.contains(target) && !panel?.contains(target))
			open = false;
	}}
/>

<nav aria-label={accessibleLabel}>
	<button
		class="trigger"
		type="button"
		bind:this={trigger}
		aria-expanded={open}
		aria-controls={open ? menuId : undefined}
		onclick={() => (open = !open)}
	>
		<span>{label}</span>
		<Chevron direction={open === up ? 'down' : 'up'} size={13} />
	</button>
	{#if open}
		<div
			class="selector-panel"
			class:up
			id={menuId}
			role="group"
			aria-label={panelLabel}
			bind:this={panel}
		>
			<button type="button" class="option" aria-pressed={allSelected} onclick={onreset}>
				<span class="check" aria-hidden="true">✓</span>
				All
			</button>
			{#if onclear}
				<button type="button" class="option" aria-pressed={!visibleIds.size} onclick={onclear}>
					<span class="check" aria-hidden="true">✓</span>
					None
				</button>
			{/if}
			{#each groups as group}
				{#if group.label}<div class="group-label">{group.label}</div>{/if}
				{#each group.options as option (option.id)}
					{@render optionButton(option)}
				{/each}
			{/each}
		</div>
	{/if}
</nav>

<style>
	nav {
		position: relative;
		padding-block: 2px;
	}
	button {
		min-height: 28px;
		border: 1px solid var(--line);
		border-radius: 4px;
		background: var(--paper);
		color: var(--ink);
		font: inherit;
		font-size: 12px;
	}
	.trigger {
		display: flex;
		align-items: center;
		gap: 6px;
		max-width: 100%;
		padding: 4px 8px;
	}
	.trigger span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.trigger :global(svg) {
		flex: none;
	}
	button:hover,
	button[aria-expanded='true'] {
		background: #e5eae2;
	}
	button:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: -2px;
	}
	.selector-panel {
		position: absolute;
		inset-block-start: calc(100% + 3px);
		inset-inline-start: 0;
		display: grid;
		gap: 2px;
		width: min(250px, calc(100vw - 64px));
		max-height: min(var(--filter-panel-height, 320px), 55dvh);
		padding: 4px;
		overflow-y: auto;
		overscroll-behavior: contain;
		border: 1px solid var(--line);
		border-radius: 4px;
		background: var(--paper);
		box-shadow: 0 4px 12px rgb(0 0 0 / 10%);
	}
	.selector-panel.up {
		inset-block-start: auto;
		inset-block-end: calc(100% + 3px);
	}
	.option {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 4px 6px;
		border-color: transparent;
		text-align: start;
		overflow-wrap: anywhere;
		touch-action: manipulation;
		user-select: none;
	}
	.check {
		flex: 0 0 14px;
		visibility: hidden;
		color: var(--accent);
		text-align: center;
	}
	.option[aria-pressed='true'] .check {
		visibility: visible;
	}
	.swatch {
		flex: 0 0 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--option-color);
	}
	.group-label {
		padding: 4px 6px 0;
		border-top: 1px solid var(--line);
		color: var(--muted);
		font-size: 11px;
	}
</style>
