<script lang="ts">
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Plus from '@lucide/svelte/icons/plus';
	import { NUTRIENTS, nutritionTotals, type FoodItem, type FoodItemChange } from '../nutrition';
	import { createResourceId } from '../resource-id';
	import { pop, reflow, unfold } from '../widget-motion';
	import NutritionHistory from './NutritionHistory.svelte';
	import NutritionItemRow from './NutritionItemRow.svelte';
	let {
		items,
		getNutritionHistory,
		readonly = false,
		onchange
	}: {
		items: FoodItem[];
		getNutritionHistory?: (signal: AbortSignal) => Promise<FoodItem[]>;
		readonly?: boolean;
		onchange: (change: FoodItemChange) => boolean;
	} = $props();
	let expanded = $state<string | null>(null);
	let focusId = $state<string | null>(null);
	let itemsOpen = $state(false);
	const itemsId = $props.id();
	const totals = $derived(nutritionTotals(items));
	const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
	function add(source?: FoodItem) {
		const item: FoodItem = {
			name: '',
			kcal: 0,
			protein: 0,
			fat: 0,
			carbs: 0,
			...source,
			id: createResourceId(),
			quantity: 1
		};
		if (onchange({ op: 'put', item })) {
			focusId = source ? null : item.id;
			expanded = null;
			return true;
		}
		return false;
	}
</script>

<section class="nutrition" aria-label="Nutrition">
	<div class="header">
		<h3>Nutrition</h3>
		<button
			class="items-toggle"
			type="button"
			aria-expanded={itemsOpen}
			aria-controls={itemsId}
			onclick={() => {
				if (itemsOpen) {
					focusId = null;
					expanded = null;
				}
				itemsOpen = !itemsOpen;
			}}
		>
			{#if itemsOpen}<ChevronDown size={10} aria-hidden="true" />{:else}<ChevronRight size={10} aria-hidden="true" />{/if}
			{items.length}
			{items.length === 1 ? 'item' : 'items'}
		</button>
	</div>
	<dl class="totals" aria-label="Day nutrition totals">
		{#each NUTRIENTS as nutrient (nutrient.key)}
			{@const calories = nutrient.key === 'kcal'}
			<div class={['nutrient', calories && 'calories']} style:--nutrient-color={nutrient.color}>
				<dt aria-label={nutrient.label}>{nutrient.shortLabel}</dt>
				<dd>{number.format(totals[nutrient.key])}</dd>
			</div>
		{/each}
	</dl>
	<div id={itemsId}>
		{#if itemsOpen}
			<div class="items-body" use:reflow transition:unfold>
				{#if items.length}
					<table aria-label="Nutrition items" transition:pop>
						<colgroup>
							<col class="col-qty" />
							<col />
							<col class="col-kcal" />
							{#each NUTRIENTS.slice(1) as nutrient (nutrient.key)}
								<col class="col-macro" />
							{/each}
						</colgroup>
						<thead>
							<tr>
								<th scope="col" aria-label="Quantity">Q</th>
								<th scope="col">Name</th>
								{#each NUTRIENTS as nutrient (nutrient.key)}
									<th scope="col" aria-label={nutrient.label}>{nutrient.shortLabel}</th>
								{/each}
							</tr>
						</thead>
						<tbody use:reflow>
							{#each items as item (item.id)}
								<NutritionItemRow
									{item}
									{readonly}
									bind:expanded
									autofocus={focusId === item.id}
									{onchange}
								/>
							{/each}
						</tbody>
					</table>
				{/if}
				{#if !readonly}<div class="items-actions">
						<button class="era-icon-btn add-item" type="button" aria-label="Add item" onclick={() => add()}
							><Plus size={16} strokeWidth={1.7} aria-hidden="true" /></button
						>
						{#if getNutritionHistory}<NutritionHistory load={getNutritionHistory} onselect={add} />{/if}
					</div>{/if}
			</div>
		{/if}
	</div>
</section>

<style>
	.nutrition {
		--nutrition-hover: #e8dfca;
		--nutrition-row-height: 28px;
		--nutrition-surface: #f5eddb;
		padding: 10px;
		border: 1px solid #d8c8a7;
		border-radius: 4px;
		background: var(--nutrition-surface);
	}
	.header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		margin-bottom: 8px;
	}
	h3 {
		font-size: 12px;
		font-weight: 600;
	}
	.items-toggle {
		display: flex;
		align-items: center;
		gap: 4px;
		min-height: 24px;
		padding: 2px 4px;
		border-radius: 3px;
		font-size: 12px;
		color: var(--muted);
	}
	.items-toggle:hover,
	.add-item:hover {
		background: var(--nutrition-hover);
	}
	.totals {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 8px 10px;
	}
	.nutrient {
		display: flex;
		align-items: baseline;
		gap: 4px;
		padding: 4px 7px;
		border-radius: 3px;
		white-space: nowrap;
		background: color-mix(in srgb, var(--nutrient-color) 15%, transparent);
	}
	.nutrient.calories {
		margin-right: 6px;
		padding-inline: 0;
		background: transparent;
	}
	dt {
		font-size: 11px;
		width: 1ch;
	}
	.calories dt {
		width: auto;
		color: var(--muted);
	}
	dd {
		order: -1;
		min-width: 3ch;
		text-align: center;
		font-size: 14px;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	.calories dd {
		min-width: auto;
		font-size: 22px;
	}
	.items-body {
		margin-top: 12px;
	}
	table {
		margin-top: 10px;
		width: 100%;
		table-layout: fixed;
		font-size: 13px;
	}
	.col-qty {
		width: 46px;
	}
	.col-kcal {
		width: calc(5ch + 4px);
	}
	.col-macro {
		width: calc(3ch + 12px);
	}
	thead th {
		padding-inline: 6px;
		text-align: left;
		font-size: 11px;
		font-weight: 400;
		color: var(--muted);
	}
	.items-actions {
		position: relative;
		display: flex;
		align-items: center;
		gap: 2px;
		margin-top: 2px;
	}
	.add-item {
		height: var(--nutrition-row-height);
		color: var(--ink);
		font-size: 20px;
	}
</style>
