<script lang="ts">
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Plus from '@lucide/svelte/icons/plus';
	import { NUTRIENTS, nutritionTotals, type FoodItem } from '../nutrition';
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
		getNutritionHistory?: () => FoodItem[];
		readonly?: boolean;
		onchange: (items: FoodItem[]) => boolean;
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
		if (onchange([...items, item])) {
			focusId = source ? null : item.id;
			expanded = null;
			return true;
		}
		return false;
	}
	function update(id: string, next: FoodItem | null) {
		return onchange(
			next
				? items.map((item) => (item.id === id ? next : item))
				: items.filter((item) => item.id !== id)
		);
	}
</script>

<section class="rounded border border-[#d8c8a7] bg-(--nutrition-surface) p-2.5 [--nutrition-hover:#e8dfca] [--nutrition-row-height:28px] [--nutrition-surface:#f5eddb]" aria-label="Nutrition">
	<div class="mb-2 flex items-center justify-between gap-2">
		<h3 class="text-[12px] font-semibold">Nutrition</h3>
		<button
			class="flex min-h-6 items-center gap-1 rounded-[3px] border-0 bg-transparent px-1 py-0.5 text-[12px] text-muted hover:bg-(--nutrition-hover)"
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
	<dl class="flex flex-wrap items-baseline gap-x-2.5 gap-y-2" aria-label="Day nutrition totals">
		{#each NUTRIENTS as nutrient (nutrient.key)}
			{@const calories = nutrient.key === 'kcal'}
			<div
				class={[
					'flex items-baseline gap-1 rounded-[3px] py-1 whitespace-nowrap',
					calories ? 'mr-1.5' : 'bg-[color-mix(in_srgb,var(--nutrient-color)_15%,transparent)] px-[7px]'
				]}
				style:--nutrient-color={nutrient.color}
			>
				<dt class={['text-[11px]', calories ? 'text-muted' : 'w-[1ch]']} aria-label={nutrient.label}>{nutrient.shortLabel}</dt>
				<dd class={['-order-1 font-semibold tabular-nums', calories ? 'text-[22px]' : 'min-w-[3ch] text-center text-[14px]']}>
					{number.format(totals[nutrient.key])}
				</dd>
			</div>
		{/each}
	</dl>
	<div id={itemsId}>
		{#if itemsOpen}
			<div class="mt-3" use:reflow transition:unfold>
				{#if items.length}
					<table class="mt-2.5 w-full table-fixed border-collapse text-[13px]" aria-label="Nutrition items" transition:pop>
						<colgroup>
							<col class="w-[46px]" />
							<col />
							<col class="w-[calc(5ch+4px)]" />
							{#each NUTRIENTS.slice(1) as nutrient (nutrient.key)}
								<col class="w-[calc(3ch+12px)]" />
							{/each}
						</colgroup>
						<thead class="[&_th]:px-1.5 [&_th]:text-left [&_th]:text-[11px] [&_th]:font-normal [&_th]:text-muted">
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
									onchange={(next) => update(item.id, next)}
								/>
							{/each}
						</tbody>
					</table>
				{/if}
				{#if !readonly}<div class="relative mt-0.5 flex items-center gap-0.5">
						<button class="flex h-(--nutrition-row-height) w-7 items-center justify-center rounded-[3px] border-0 bg-transparent p-0 text-[20px] text-ink hover:bg-(--nutrition-hover)" type="button" aria-label="Add item" onclick={() => add()}
							><Plus size={16} strokeWidth={1.7} aria-hidden="true" /></button
						>
						<NutritionHistory items={getNutritionHistory?.() ?? []} onselect={add} />
					</div>{/if}
			</div>
		{/if}
	</div>
</section>
