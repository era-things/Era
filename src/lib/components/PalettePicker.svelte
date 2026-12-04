<script lang="ts">
	import Plus from '@lucide/svelte/icons/plus';
	import { isHexColor, PALETTES, paletteFor, type EraColor } from '../measures';
	import PaletteStrip from './PaletteStrip.svelte';

	let {
		value = $bindable<EraColor>('green'),
		legend,
		name,
		variant = 'swatch',
		allowCustom = false
	}: {
		value?: EraColor;
		legend: string;
		name: string;
		variant?: 'swatch' | 'strip';
		allowCustom?: boolean;
	} = $props();

	const activePalette = $derived(paletteFor(value));
	const isCustom = $derived(isHexColor(value));
	const displayHex = $derived(isCustom ? value : activePalette.bright);
	let hexDraft = $state('');

	$effect(() => {
		hexDraft = displayHex;
	});

	function updateHex(raw: string) {
		hexDraft = raw;
		const trimmed = raw.trim();
		const normalized = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
		if (isHexColor(normalized)) value = normalized.toLowerCase() as EraColor;
	}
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
		{#if allowCustom && variant === 'swatch'}
			<label
				class={['color', 'custom-color', isCustom && 'selected']}
				title="Custom color"
				style:--swatch={activePalette.bright}
				style:--fill={activePalette.medium}
			>
				<input
					type="color"
					aria-label="Custom color"
					value={displayHex}
					oninput={(event) => {
						value = event.currentTarget.value.toLowerCase() as EraColor;
					}}
				/>
				{#if !isCustom}<Plus size={12} strokeWidth={2} aria-hidden="true" />{/if}
			</label>
		{/if}
	</div>
	{#if allowCustom && variant === 'swatch'}
		<div class="custom-row">
			<PaletteStrip palette={activePalette} label="Color preview" />
			<input
				type="text"
				class="era-field hex-input"
				aria-label="Custom hex color"
				maxlength="7"
				spellcheck="false"
				placeholder="#397440"
				value={hexDraft}
				oninput={(event) => updateHex(event.currentTarget.value)}
				onblur={() => (hexDraft = displayHex)}
			/>
		</div>
	{/if}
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
	.custom-color {
		position: relative;
		display: grid;
		place-items: center;
		width: 26px;
		height: 26px;
		border: 1px dashed var(--line);
		border-radius: 4px;
		color: var(--muted);
		cursor: pointer;
	}
	.custom-color.selected {
		border-style: solid;
		border-color: var(--swatch);
		background: var(--fill);
		box-shadow:
			inset 0 0 0 2px var(--paper),
			inset 0 0 0 4px var(--swatch);
	}
	.custom-color input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		border: 0;
		opacity: 0;
		cursor: pointer;
	}
	.custom-row {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-top: 8px;
	}
	.hex-input {
		width: 88px;
		min-height: 24px;
		padding: 2px 6px;
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-size: 12px;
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
