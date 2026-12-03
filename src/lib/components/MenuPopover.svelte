<script module lang="ts">
	export type MenuPopoverItem = {
		id: string;
		name: string;
		color?: string;
	};
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Popover } from 'bits-ui';

	let {
		open = $bindable(false),
		items,
		emptyText,
		onselect,
		restoreFocusOnSelect = true,
		triggerClass,
		triggerLabel,
		triggerAriaLabel,
		triggerTitle,
		triggerHidden = false,
		menuClass,
		menuRole,
		menuAriaLabel,
		portal = false,
		side = 'bottom',
		sideOffset = 4,
		align = 'start',
		onOpenChange,
		onOpenAutoFocus,
		wrapTrigger,
		trigger,
		children,
		footer
	}: {
		open?: boolean;
		items?: readonly MenuPopoverItem[];
		emptyText?: string;
		onselect?: (item: MenuPopoverItem) => boolean | void;
		restoreFocusOnSelect?: boolean;
		triggerClass?: string;
		triggerLabel?: string;
		triggerAriaLabel?: string;
		triggerTitle?: string;
		triggerHidden?: boolean;
		menuClass?: string;
		menuRole?: string;
		menuAriaLabel?: string;
		portal?: boolean;
		side?: 'top' | 'bottom' | 'left' | 'right';
		sideOffset?: number;
		align?: 'start' | 'center' | 'end';
		onOpenChange?: (open: boolean) => void;
		onOpenAutoFocus?: (event: Event) => void;
		wrapTrigger?: Snippet<[Snippet]>;
		trigger?: Snippet<[boolean]>;
		children?: Snippet;
		footer?: Snippet<[() => void]>;
	} = $props();

	let suppressCloseFocus = false;

	function close(suppressFocus = !restoreFocusOnSelect) {
		if (suppressFocus) suppressCloseFocus = true;
		open = false;
	}

	function select(item: MenuPopoverItem) {
		if (onselect?.(item) === false) return;
		close();
	}
</script>

{#snippet triggerButton()}
	<Popover.Trigger
		class={triggerClass}
		aria-label={triggerAriaLabel}
		title={triggerTitle}
		hidden={triggerHidden}
	>
		{#if trigger}
			{@render trigger(open)}
		{:else}
			{triggerLabel}
		{/if}
	</Popover.Trigger>
{/snippet}

<Popover.Root bind:open {onOpenChange}>
	{#if wrapTrigger}
		{@render wrapTrigger(triggerButton)}
	{:else}
		{@render triggerButton()}
	{/if}
	<Popover.Portal disabled={!portal}>
		<Popover.Content
			class={['era-popover', menuClass]}
			role={menuRole}
			aria-label={menuAriaLabel}
			{side}
			{sideOffset}
			{align}
			trapFocus={false}
			{onOpenAutoFocus}
			onCloseAutoFocus={(event) => {
				if (!suppressCloseFocus) return;
				suppressCloseFocus = false;
				event.preventDefault();
			}}
		>
			{#if children}
				{@render children()}
			{:else if items}
				{#each items as item (item.id)}
					<button type="button" class="era-menu-item" onclick={() => select(item)}>
						{#if item.color}
							<span class="era-swatch" style:background={item.color} aria-hidden="true"></span>
						{/if}
						{item.name}
					</button>
				{/each}
				{#if !items.length && emptyText}
					<p class="menu-empty">{emptyText}</p>
				{/if}
			{/if}
			{@render footer?.(close)}
		</Popover.Content>
	</Popover.Portal>
</Popover.Root>

<style>
	.menu-empty {
		margin: 8px;
		font-size: 12px;
		color: var(--muted);
	}
</style>
