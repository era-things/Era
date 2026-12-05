<script lang="ts">
	import { getAppState } from '../app-state.svelte';
	import { addDays } from '../calendar';
	import type { EraIcon } from '../era-icons';
	import {
		DEFAULT_ERA_STAMP_INTERVAL,
		DEFAULT_ERA_STAMP_STYLE,
		ERA_STAMP_CONTROLS,
		MAX_ERA_STAMP_INTERVAL,
		eraStampAppearance,
		showsEraStamp,
		type EraStampStyle
	} from '../era-stamp-style';
	import Disclosure from './Disclosure.svelte';
	import EraStampIcon from './EraStampIcon.svelte';

	let {
		eraId,
		icon,
		value = $bindable<EraStampStyle | undefined>()
	}: {
		eraId: string;
		icon?: EraIcon;
		value?: EraStampStyle;
	} = $props();
	const app = getAppState();
	const style = $derived(value ?? DEFAULT_ERA_STAMP_STYLE);
	const earliest = $derived(app.eraSummaries[eraId]?.earliest ?? app.today);
	const previewEnd = $derived(
		earliest > app.today ? addDays(earliest, MAX_ERA_STAMP_INTERVAL - 1) : app.today
	);
	const sampleDays = $derived(
		Array.from({ length: MAX_ERA_STAMP_INTERVAL }, (_, index) =>
			addDays(previewEnd, index + 1 - MAX_ERA_STAMP_INTERVAL)
		)
	);

	function update(key: keyof EraStampStyle, input: HTMLInputElement) {
		if (!input.validity.valid) return;
		const next = { ...style, [key]: input.valueAsNumber };
		if (next.intervalDays === DEFAULT_ERA_STAMP_INTERVAL) delete next.intervalDays;
		value =
			next.intervalDays === undefined &&
			ERA_STAMP_CONTROLS.every(
				({ key, variation }) => next[key] === DEFAULT_ERA_STAMP_STYLE[key] && next[variation] === 0
			)
				? undefined
				: next;
	}
</script>

<Disclosure lazy>
	{#snippet summary()}<span class="stamp-summary">Stamp appearance</span>{/snippet}
	<div class="stamp-settings">
		<div class="stamp-preview" aria-hidden="true">
			{#each sampleDays as day (day)}
				<span class="preview-cell era-stamp-ink">
					{#if showsEraStamp(day, earliest, style.intervalDays)}
						<EraStampIcon {icon} appearance={eraStampAppearance(eraId, day, style)} />
					{/if}
				</span>
			{/each}
		</div>
		<div class="stamp-values">
			<span></span><span class="column-label">Base</span><span class="column-label">
				Variation ±
			</span>
			{#each ERA_STAMP_CONTROLS as { key, variation, label, unit, min, max, variationMax } (key)}
				<span>{label}</span>
				<label class="stamp-value">
					<input
						class="era-field"
						type="number"
						aria-label={label}
						{min}
						{max}
						step="1"
						required
						value={style[key]}
						oninput={(event) => update(key, event.currentTarget)}
					/>
					<span aria-hidden="true">{unit}</span>
				</label>
				<label class="stamp-value">
					<input
						class="era-field"
						type="number"
						aria-label={label + ' variation'}
						min="0"
						max={variationMax}
						step="1"
						required
						value={style[variation]}
						oninput={(event) => update(variation, event.currentTarget)}
					/>
					<span aria-hidden="true">{unit}</span>
				</label>
			{/each}
			<span>Show every</span>
			<label class="stamp-value">
				<input
					class="era-field"
					type="number"
					aria-label="Show every"
					min={DEFAULT_ERA_STAMP_INTERVAL}
					max={MAX_ERA_STAMP_INTERVAL}
					step="1"
					required
					value={style.intervalDays ?? DEFAULT_ERA_STAMP_INTERVAL}
					oninput={(event) => update('intervalDays', event.currentTarget)}
				/>
				<span aria-hidden="true">days</span>
			</label>
		</div>
	</div>
</Disclosure>

<style>
	.stamp-summary {
		font-size: 13px;
	}
	.stamp-settings {
		display: grid;
		gap: 8px;
		padding-top: 8px;
	}
	.stamp-preview {
		--cell: 24px;
		display: flex;
		gap: 5px;
	}
	.preview-cell {
		display: grid;
		place-items: center;
		width: var(--cell);
		height: var(--cell);
		border: 1px solid color-mix(in srgb, var(--ink) 22%, var(--grid-day-color));
		border-radius: 3px;
		background: var(--grid-day-color);
	}
	.stamp-values {
		display: grid;
		grid-template-columns: minmax(0, 1fr) repeat(2, minmax(0, 82px));
		align-items: center;
		gap: 4px 8px;
		max-width: 260px;
		font-size: 12px;
	}
	.column-label {
		color: var(--muted);
	}
	.stamp-value {
		display: flex;
		align-items: center;
		gap: 4px;
		color: var(--muted);
	}
	.stamp-value input {
		width: 100%;
		min-width: 0;
		color: var(--ink);
		font-variant-numeric: tabular-nums;
	}
</style>
