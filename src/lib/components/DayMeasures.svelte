<script module lang="ts">
	import type { EraColor, Measure, MeasureValue } from '../measures';

	export type DayMeasure = Omit<Measure, 'type' | 'palette'> & {
		type: Measure['type'] | 'number';
		palette: EraColor;
		value: MeasureValue;
		onchange: (value: MeasureValue) => void;
		onremove: () => void;
	};
</script>

<script lang="ts">
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ChevronUp from '@lucide/svelte/icons/chevron-up';
	import X from '@lucide/svelte/icons/x';
	import { paletteFor } from '../measures';
	import { highlightRemote, pop, reflow } from '../widget-motion';
	import NumericInput from './NumericInput.svelte';
	let { measures, remoteRevision }: { measures: DayMeasure[]; remoteRevision: number } = $props();
	const inputId = $props.id();
	function adjustNumber(event: MouseEvent, measure: DayMeasure, direction: number) {
		const input = (event.currentTarget as HTMLButtonElement)
			.closest('.number-control')!
			.querySelector('input')!;
		if (!input.reportValidity()) return;
		const current = input.value === '' ? 0 : input.valueAsNumber;
		const next = current + direction;
		if (!Number.isSafeInteger(next) || next < 0) return;
		input.value = String(next);
		measure.onchange(next);
	}
</script>

<section class="day-measures" aria-label="Custom measurements" use:reflow>
	{#each measures as measure (measure.id)}
		{@const p = paletteFor(measure.palette)}
		<article
			style:--measure-faint={p.faint}
			style:--measure-bright={p.bright}
			aria-label={measure.name}
			use:highlightRemote={{ revision: remoteRevision, value: measure.value }}
			transition:pop
		>
			<div class={['measure-header', measure.type !== 'boolean' && 'with-input']}>
				{#if measure.type === 'boolean'}
					<label class="boolean-label">
						<input
							id={inputId + '-' + measure.id}
							type="checkbox"
							checked={measure.value === true}
							onchange={(event) => measure.onchange(event.currentTarget.checked)}
						/>
						<span>{measure.name}</span>
					</label>
				{:else}
					<label for={inputId + '-' + measure.id}>{measure.name}</label>
				{/if}
				<button
					type="button"
					class="era-icon-btn sm remove-measure"
					aria-label={'Remove ' + measure.name + ' from day'}
					title="Remove from day"
					onclick={measure.onremove}><X size={14} strokeWidth={1.75} aria-hidden="true" /></button
				>
			</div>
			{#if measure.type !== 'boolean'}
				<div class="number-control">
					<NumericInput
						id={inputId + '-' + measure.id}
						mode={measure.type}
						class={measure.type === 'uint' ? 'uint' : ''}
						value={typeof measure.value === 'number' ? measure.value : null}
						onchange={measure.onchange}
					/>
					{#if measure.type === 'uint'}<div class="steppers">
							{#each [1, -1] as direction}
								<button
									type="button"
									aria-label={(direction > 0 ? 'Increase ' : 'Decrease ') + measure.name}
									aria-controls={inputId + '-' + measure.id}
									disabled={direction > 0
										? measure.value === Number.MAX_SAFE_INTEGER
										: Number(measure.value ?? 0) <= 0}
									onclick={(event) => adjustNumber(event, measure, direction)}
								>
									{#if direction > 0}<ChevronUp size={12} aria-hidden="true" />{:else}<ChevronDown size={12} aria-hidden="true" />{/if}
								</button>
							{/each}
						</div>{/if}
				</div>
			{/if}
		</article>
	{/each}
</section>

<style>
	.day-measures {
		display: grid;
		gap: 10px;
	}
	.day-measures:not(:has(> article)) {
		display: none;
	}
	article {
		min-width: 0;
		padding: 10px 12px;
		border: 1px solid transparent;
		border-radius: 4px;
		background: var(--measure-faint);
	}
	article:is(:hover, :active, :focus-within) {
		border-color: var(--measure-bright);
	}
	.measure-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}
	.measure-header.with-input {
		margin-bottom: 8px;
	}
	label {
		font-size: 12px;
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.boolean-label {
		display: flex;
		flex: 1;
		min-width: 0;
		align-items: center;
		gap: 8px;
	}
	input[type='checkbox'] {
		width: 18px;
		height: 18px;
		flex-shrink: 0;
		accent-color: var(--measure-bright);
	}
	.remove-measure {
		font-size: 18px;
	}
	.number-control {
		position: relative;
	}
	.number-control :global(input) {
		width: 100%;
		height: 32px;
		min-width: 0;
		padding: 2px 8px;
		border: 1px solid transparent;
		border-radius: 3px;
		background: rgb(255 255 255 / 45%);
		color: var(--ink);
		font-size: 20px;
		font-variant-numeric: tabular-nums;
		text-align: left;
	}
	.number-control :global(input.uint) {
		padding-right: 28px;
	}
	.number-control :global(input:focus-visible) {
		outline: 2px solid var(--measure-bright);
		outline-offset: 2px;
	}
	.number-control :global(input:invalid) {
		border-color: var(--danger);
	}
	.steppers {
		position: absolute;
		inset-block: 1px;
		right: 1px;
		display: grid;
		width: 24px;
		grid-template-rows: repeat(2, minmax(0, 1fr));
	}
	.steppers button {
		display: grid;
		place-items: center;
		width: 100%;
		height: 100%;
		border-radius: 3px;
		color: var(--muted);
	}
	.steppers button:enabled:is(:hover, :active) {
		background: color-mix(in srgb, var(--measure-bright) 15%, var(--measure-faint));
	}
	@media (max-width: 560px) {
		article {
			padding: 8px;
		}
		.measure-header {
			gap: 4px;
		}
		label {
			font-size: 11px;
		}
		.remove-measure {
			--icon-btn-size: 18px;
		}
	}
</style>
