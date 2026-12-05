<script lang="ts" generics="T extends { id: string; name: string; color?: string }">
	import type { Snippet } from 'svelte';
	import Check from '@lucide/svelte/icons/check';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ChevronUp from '@lucide/svelte/icons/chevron-up';
	import MenuPopover from './MenuPopover.svelte';

	let {
		label,
		accessibleLabel,
		panelLabel,
		portal = false,
		groups,
		visibleIds,
		onreset,
		onclear,
		clearLabel = 'None',
		clearSelected,
		optionMark,
		ontoggle,
		onisolate
	}: {
		label: string;
		accessibleLabel: string;
		panelLabel: string;
		portal?: boolean;
		groups: { label?: string; options: T[] }[];
		visibleIds: ReadonlySet<string>;
		onreset: () => void;
		onclear?: () => void;
		clearLabel?: string;
		clearSelected?: boolean;
		optionMark?: Snippet<[T]>;
		ontoggle: (id: string) => void;
		onisolate?: (id: string) => void;
	} = $props();

	const allSelected = $derived(
		!clearSelected && groups.every(({ options }) => options.every(({ id }) => visibleIds.has(id)))
	);
</script>

{#snippet optionButton(option: T)}
	{@const { id, name, color } = option}
	<button
		type="button"
		class="era-menu-item option"
		style:--option-color={color}
		aria-pressed={visibleIds.has(id)}
		aria-keyshortcuts={onisolate ? 'Shift+Enter' : undefined}
		title={onisolate ? `Double-click or Shift-click to show only ${name}` : undefined}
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
		{#if optionMark}{@render optionMark(option)}{:else}
			<span class="era-swatch swatch" aria-hidden="true"></span>
		{/if}
		<span>{name}</span>
	</button>
{/snippet}

<nav aria-label={accessibleLabel}>
	<MenuPopover
		triggerClass="era-btn-sm trigger"
		menuClass="era-visibility-panel"
		menuRole="group"
		menuAriaLabel={panelLabel}
		{portal}
		sideOffset={3}
	>
		{#snippet trigger(open)}
			<span class="era-truncate">{label}</span>
			{#if open}
				<ChevronUp size={13} aria-hidden="true" />
			{:else}
				<ChevronDown size={13} aria-hidden="true" />
			{/if}
		{/snippet}
		<button type="button" class="era-menu-item option" aria-pressed={allSelected} onclick={onreset}>
			<span class="check" aria-hidden="true"><Check size={12} strokeWidth={2.5} /></span>
			All
		</button>
		{#if onclear}
			<button
				type="button"
				class="era-menu-item option"
				aria-pressed={clearSelected ?? !visibleIds.size}
				onclick={onclear}
			>
				<span class="check" aria-hidden="true"><Check size={12} strokeWidth={2.5} /></span>
				{clearLabel}
			</button>
		{/if}
		{#each groups as group}
			{#if group.label}<div class="group-label">{group.label}</div>{/if}
			{#each group.options as option (option.id)}
				{@render optionButton(option)}
			{/each}
		{/each}
	</MenuPopover>
</nav>

<style>
	nav {
		position: relative;
		padding-block: 2px;
	}
	nav :global(.trigger) {
		display: flex;
		align-items: center;
		gap: 6px;
		max-width: 100%;
		padding: 4px 8px;
	}
	nav :global(.trigger svg) {
		flex: none;
	}
	nav :global(button[aria-expanded='true']) {
		background: var(--hover);
	}
	:global(.era-visibility-panel) {
		display: grid;
		gap: 2px;
		width: min(250px, calc(100vw - 64px));
		max-height: min(320px, 55dvh);
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.option {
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
