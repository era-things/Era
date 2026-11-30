<script lang="ts">
	import { PALETTES, type PaletteId } from '../measures';
	import PaletteStrip from './PaletteStrip.svelte';

	let {
		value = $bindable<PaletteId>('green'),
		legend,
		name,
		variant = 'swatch'
	}: {
		value?: PaletteId;
		legend: string;
		name: string;
		variant?: 'swatch' | 'strip';
	} = $props();
</script>

<fieldset>
	<legend>{legend}</legend>
	<div class:colors={variant === 'swatch'} class:palette-options={variant === 'strip'}>
		{#each PALETTES as color (color.id)}
			{#if variant === 'strip'}
				<label class="palette-option">
					<input type="radio" {name} value={color.id} bind:group={value} />
					<PaletteStrip palette={color} />
					<span>{color.name}</span>
				</label>
			{:else}
				<label class="color" title={color.name}>
					<input
						type="radio"
						{name}
						value={color.id}
						bind:group={value}
						aria-label={color.name}
						style:--swatch={color.bright}
						style:--fill={color.medium}
					/>
				</label>
			{/if}
		{/each}
	</div>
</fieldset>

<style>
	fieldset {
		min-width: 0;
	}
	legend {
		margin-bottom: 6px;
		font-size: 12px;
	}
	.colors {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.color input {
		appearance: none;
		display: block;
		width: 26px;
		height: 26px;
		border: 1px solid var(--swatch);
		border-radius: 4px;
		background: var(--fill);
	}
	.color input:checked {
		box-shadow:
			inset 0 0 0 2px var(--paper),
			inset 0 0 0 4px var(--swatch);
	}
	.palette-options {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 10px;
	}
	.palette-option {
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: 12px;
	}
	@media (max-width: 560px) {
		.palette-options {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.palette-option {
			flex-wrap: wrap;
		}
	}
</style>
