<script lang="ts">
	import { Popover } from 'bits-ui';
	import Check from '@lucide/svelte/icons/check';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ChevronUp from '@lucide/svelte/icons/chevron-up';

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
		<span class="check" aria-hidden="true"><Check size={12} strokeWidth={2.5} /></span>
		<span class="era-swatch swatch" aria-hidden="true"></span>
		<span>{name}</span>
	</button>
{/snippet}

<nav class="relative py-0.5" aria-label={accessibleLabel}>
	<Popover.Root bind:open>
		<Popover.Trigger class="trigger">
			<span>{label}</span>
			{#if open === up}
				<ChevronDown size={13} aria-hidden="true" />
			{:else}
				<ChevronUp size={13} aria-hidden="true" />
			{/if}
		</Popover.Trigger>
		<Popover.Content
			class="selector-panel"
			role="group"
			aria-label={panelLabel}
			side={up ? 'top' : 'bottom'}
			sideOffset={3}
			align="start"
			trapFocus={false}
		>
			<button type="button" class="option" aria-pressed={allSelected} onclick={onreset}>
				<span class="check" aria-hidden="true"><Check size={12} strokeWidth={2.5} /></span>
				All
			</button>
			{#if onclear}
				<button type="button" class="option" aria-pressed={!visibleIds.size} onclick={onclear}>
					<span class="check" aria-hidden="true"><Check size={12} strokeWidth={2.5} /></span>
					None
				</button>
			{/if}
			{#each groups as group}
				{#if group.label}<div class="group-label">{group.label}</div>{/if}
				{#each group.options as option (option.id)}
					{@render optionButton(option)}
				{/each}
			{/each}
		</Popover.Content>
	</Popover.Root>
</nav>

<style>
	nav :global(button),
	button {
		min-height: 28px;
		border: 1px solid var(--line);
		border-radius: 4px;
		background: var(--paper);
		color: var(--ink);
		font: inherit;
		font-size: 12px;
	}
	nav :global(.trigger) {
		display: flex;
		align-items: center;
		gap: 6px;
		max-width: 100%;
		padding: 4px 8px;
	}
	nav :global(.trigger span) {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	nav :global(.trigger svg) {
		flex: none;
	}
	nav :global(button:hover),
	nav :global(button[aria-expanded='true']) {
		background: var(--hover);
	}
	nav :global(button:focus-visible) {
		outline: 2px solid var(--accent);
		outline-offset: -2px;
	}
	nav :global(.selector-panel) {
		z-index: 20;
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
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex: 0 0 14px;
		visibility: hidden;
		color: var(--accent);
	}
	.option[aria-pressed='true'] .check {
		visibility: visible;
	}
	.swatch {
		background: var(--option-color);
	}
	.group-label {
		padding: 4px 6px 0;
		border-top: 1px solid var(--line);
		color: var(--muted);
		font-size: 11px;
	}
</style>
