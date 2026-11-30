<script lang="ts">
	import { onMount } from 'svelte';
	import {
		NUTRIENTS,
		type FoodItem,
		type FoodItemChange,
		type FoodItemPatch,
		type Nutrients
	} from '../nutrition';
	import { handleInlineKeydown } from '../inline-input';
	import { pop } from '../widget-motion';
	import NutritionQuantityCell from './NutritionQuantityCell.svelte';
	let {
		item,
		onchange,
		autofocus = false,
		readonly = false,
		expanded = $bindable(null)
	}: {
		item: FoodItem;
		onchange: (change: FoodItemChange) => boolean;
		autofocus?: boolean;
		readonly?: boolean;
		expanded?: string | null;
	} = $props();
	let nameInput: HTMLInputElement;
	const label = $derived(item.name || 'new item');
	onMount(() => {
		if (autofocus) nameInput.focus();
	});
	function patch(fields: FoodItemPatch) {
		return onchange({ op: 'patch', id: item.id, fields });
	}
	function commitName(input: HTMLInputElement) {
		const name = input.value.trim();
		if (input.validity.valid && name !== item.name && patch({ name })) return;
		input.value = item.name;
	}
	function commitNutrient(field: keyof Nutrients, input: HTMLInputElement) {
		const previous = item[field];
		const value = input.valueAsNumber;
		const saved =
			!readonly && input.validity.valid && value !== previous && patch({ [field]: value });
		input.value = String(Math.round(saved ? value : previous));
	}
</script>

<tr aria-label={label} transition:pop>
	<NutritionQuantityCell
		itemId={item.id}
		{label}
		quantity={item.quantity}
		{readonly}
		bind:expanded
		onquantity={(quantity) => patch({ quantity })}
		ondelete={() => onchange({ op: 'delete', id: item.id })}
	/>
	<td
		><input
			class="name"
			bind:this={nameInput}
			aria-label={'Name of ' + label}
			title={item.name}
			value={item.name}
			{readonly}
			maxlength="120"
			onblur={(event) => commitName(event.currentTarget)}
			onkeydown={(event) => handleInlineKeydown(event, item.name)}
		/></td
	>
	{#each NUTRIENTS as nutrient (nutrient.key)}
		<td
			><input
				class:kcal={nutrient.key === 'kcal'}
				class="nutrient era-num"
				style:--nutrient-color={nutrient.color}
				aria-label={nutrient.label + ' of ' + label}
				type="number"
				min="0"
				max={Number.MAX_SAFE_INTEGER}
				step="any"
				inputmode="decimal"
				required
				value={Math.round(item[nutrient.key])}
				{readonly}
				onfocus={(event) => {
					if (!readonly) event.currentTarget.value = String(item[nutrient.key]);
				}}
				onblur={(event) => commitNutrient(nutrient.key, event.currentTarget)}
				onkeydown={(event) => handleInlineKeydown(event, item[nutrient.key])}
			/></td
		>
	{/each}
</tr>

<style>
	td {
		padding: 2px;
		border-bottom: 1px solid var(--line);
	}
	input {
		width: 100%;
		min-width: 0;
		height: var(--nutrition-row-height);
		padding: 4px;
		border-radius: 3px;
		color: var(--ink);
		text-align: left;
	}
	.name {
		font-size: 12px;
		text-overflow: ellipsis;
	}
	.nutrient {
		font-variant-numeric: tabular-nums;
		background: color-mix(in srgb, var(--nutrient-color) 15%, transparent);
	}
	.kcal {
		background: transparent;
		font-size: 15px;
	}
	input:hover {
		box-shadow: inset 0 0 0 1px var(--line);
	}
	input:focus-visible {
		outline: 1px solid var(--accent);
		outline-offset: -1px;
	}
</style>
