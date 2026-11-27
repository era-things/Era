<script lang="ts">
	import { PALETTES, type PaletteId } from '../measures';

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
					<span
						class="palette-strip"
						style:--faint={color.faint}
						style:--medium={color.medium}
						style:--bright={color.bright}
					></span>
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
		margin: 0;
		padding: 0;
		border: 0;
	}
	legend {
		margin-bottom: 6px;
		padding: 0;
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
		margin: 0;
		border: 1px solid var(--swatch);
		border-radius: 4px;
		background: var(--fill);
		cursor: pointer;
	}
	.color input:checked {
		box-shadow:
			inset 0 0 0 2px var(--paper),
			inset 0 0 0 4px var(--swatch);
	}
	.color input:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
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
		cursor: pointer;
	}
	.palette-option input {
		margin: 0;
		accent-color: var(--accent);
	}
	.palette-strip {
		display: block;
		width: 54px;
		height: 20px;
		flex-shrink: 0;
		border-radius: 3px;
		background: linear-gradient(to right, var(--faint), var(--medium), var(--bright));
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
