<script lang="ts">
	import { tick } from 'svelte';
	import { slide } from 'svelte/transition';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import { handleInlineKeydown } from '../inline-input';
	import { validFoodQuantity } from '../nutrition';

	let {
		itemId,
		label,
		quantity,
		readonly = false,
		expanded = $bindable<string | null>(null),
		onquantity,
		ondelete
	}: {
		itemId: string;
		label: string;
		quantity: number;
		readonly?: boolean;
		expanded?: string | null;
		onquantity: (quantity: number) => boolean;
		ondelete: () => boolean;
	} = $props();

	let quantityCell = $state<HTMLTableCellElement>();
	let quantityToggle = $state<HTMLButtonElement>();
	let quantityInput = $state<HTMLInputElement>();
	let editingQuantity = $state(false);
	const decrementRemovesItem = $derived(quantity <= 1);

	function adjust(delta: -1 | 1) {
		if (delta === -1 && decrementRemovesItem) {
			if (ondelete()) expanded = null;
			return;
		}
		const next = Number((quantity + delta).toFixed(2));
		if (validFoodQuantity(next)) onquantity(next);
	}

	async function editQuantity() {
		expanded = null;
		editingQuantity = true;
		await tick();
		quantityInput?.focus();
		quantityInput?.select();
	}

	function commitQuantity(input: HTMLInputElement) {
		const value = Number(input.value.replace(',', '.'));
		if (!readonly && input.validity.valid && validFoodQuantity(value) && value !== quantity)
			onquantity(value);
		editingQuantity = false;
	}

	async function quantityKeydown(event: KeyboardEvent) {
		if (event.key !== 'Enter' && event.key !== 'Escape') return;
		handleInlineKeydown(event, quantity);
		await tick();
		quantityToggle?.focus();
	}

	$effect(() => {
		if (expanded !== itemId) return;
		const onPointerDown = (event: PointerEvent) => {
			if (event.target instanceof Node && !quantityCell?.contains(event.target)) expanded = null;
		};
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === 'Escape') {
				expanded = null;
				quantityToggle?.focus();
			}
		};
		window.addEventListener('pointerdown', onPointerDown, true);
		window.addEventListener('keydown', onKeyDown, true);
		return () => {
			window.removeEventListener('pointerdown', onPointerDown, true);
			window.removeEventListener('keydown', onKeyDown, true);
		};
	});
</script>

<td
	class="quantity-cell"
	bind:this={quantityCell}
	onfocusout={(event) => {
		if (
			expanded === itemId &&
			!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))
		)
			expanded = null;
	}}
>
	{#if readonly}
		<span class="era-truncate quantity-value">×{quantity}</span>
	{:else if editingQuantity}
		<input
			class="quantity-input"
			bind:this={quantityInput}
			aria-label={'Edit quantity of ' + label}
			inputmode="decimal"
			pattern={'[0-9]*(?:[.,][0-9]{1,2})?'}
			required
			value={quantity}
			onblur={(event) => commitQuantity(event.currentTarget)}
			onkeydown={quantityKeydown}
		/>
	{:else}
		<button
			class="quantity-toggle"
			type="button"
			bind:this={quantityToggle}
			aria-label={'Quantity of ' + label + ', currently ' + quantity}
			aria-expanded={expanded === itemId}
			aria-keyshortcuts="F2"
			title="Double-click or press F2 to edit quantity"
			onclick={() => (expanded = expanded === itemId ? null : itemId)}
			ondblclick={editQuantity}
			onkeydown={(event) => {
				if (event.key !== 'F2') return;
				event.preventDefault();
				void editQuantity();
			}}
		>
			<span class="era-truncate quantity-value" aria-live="polite">×{quantity}</span>
		</button>
	{/if}
	{#if !readonly && expanded === itemId}
		<div
			class="quantity-controls"
			role="group"
			aria-label={'Quantity controls for ' + label}
			transition:slide={{ axis: 'x', duration: 140 }}
		>
			<button
				class="era-icon-btn"
				type="button"
				aria-label={(decrementRemovesItem ? 'Remove ' : 'Decrease quantity of ') + label}
				onclick={() => adjust(-1)}
			>
				{#if decrementRemovesItem}<Trash2 size={12} strokeWidth={1.7} aria-hidden="true" />{:else}−{/if}
			</button>
			<button
				class="era-icon-btn"
				type="button"
				aria-label={'Increase quantity of ' + label}
				disabled={quantity === Number.MAX_SAFE_INTEGER}
				onclick={() => adjust(1)}>+</button
			>
		</div>
	{/if}
</td>

<style>
	td {
		padding: 2px;
		border-bottom: 1px solid var(--line);
	}
	.quantity-cell {
		position: relative;
	}
	input {
		width: 100%;
		min-width: 0;
		height: var(--nutrition-row-height);
		padding: 4px;
		border-radius: 3px;
		color: var(--ink);
	}
	input:hover {
		box-shadow: inset 0 0 0 1px var(--line);
	}
	input:focus-visible {
		outline: 1px solid var(--accent);
		outline-offset: -1px;
	}
	button {
		border-radius: 3px;
		color: var(--muted);
	}
	button:hover:not(:disabled) {
		background: var(--nutrition-hover);
		color: var(--ink);
	}
	.quantity-toggle,
	.quantity-input,
	.quantity-value {
		font-size: 12px;
		font-variant-numeric: tabular-nums;
	}
	.quantity-toggle {
		width: 100%;
		height: var(--nutrition-row-height);
		padding: 4px 2px;
		color: var(--ink);
	}
	.quantity-input {
		text-align: center;
	}
	.quantity-value {
		display: block;
	}
	.quantity-controls {
		position: absolute;
		top: 2px;
		left: 100%;
		z-index: 1;
		display: flex;
		align-items: center;
		gap: 4px;
		background: var(--nutrition-surface);
	}
	.quantity-controls button {
		--icon-btn-hover: var(--nutrition-hover);
		font-size: 16px;
	}
</style>
