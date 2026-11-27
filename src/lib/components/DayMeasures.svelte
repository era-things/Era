<script module lang="ts">
	import type { Measure, MeasureValue } from '../measures';

	export type DayMeasure = Omit<Measure, 'type'> & {
		type: Measure['type'] | 'number';
		value: MeasureValue;
		onchange: (value: MeasureValue) => void;
		onremove: () => void;
	};
</script>

<script lang="ts">
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ChevronUp from '@lucide/svelte/icons/chevron-up';
	import { paletteFor } from '../measures';
	import { highlightRemote, pop, reflow } from '../widget-motion';
	let { measures, remoteRevision }: { measures: DayMeasure[]; remoteRevision: number } = $props();
	const inputId = $props.id();
	const labelClass = 'text-[12px] font-semibold wrap-anywhere [@media(max-width:560px)]:text-[11px]';
	function updateCount(input: HTMLInputElement, measure: DayMeasure) {
		input.setCustomValidity('');
		if (input.validity.badInput) return;
		if (!input.value) {
			measure.onchange(null);
			return;
		}
		const value = input.valueAsNumber;
		if (!Number.isSafeInteger(value) || value < 0) {
			input.setCustomValidity('Enter a non-negative whole number.');
			return;
		}
		measure.onchange(value);
	}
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

<section class="grid gap-2.5 not-has-[>article]:hidden" aria-label="Custom measurements" use:reflow>
	{#each measures as measure (measure.id)}
		{@const p = paletteFor(measure.palette)}
		<article
			class="min-w-0 rounded border border-transparent bg-(--measure-faint) px-3 py-2.5 hover:border-(--measure-bright) active:border-(--measure-bright) focus-within:border-(--measure-bright) [@media(max-width:560px)]:p-2"
			style:--measure-faint={p.faint}
			style:--measure-bright={p.bright}
			aria-label={measure.name}
			use:highlightRemote={{ revision: remoteRevision, value: measure.value }}
			transition:pop
		>
			<div class={[
				'flex items-center justify-between gap-2 [@media(max-width:560px)]:gap-1',
				measure.type !== 'boolean' && 'mb-2'
			]}>
				{#if measure.type === 'boolean'}
					<label class={[labelClass, 'flex min-w-0 flex-1 cursor-pointer items-center gap-2']}>
						<input
							class="m-0 size-[18px] shrink-0 accent-(--measure-bright)"
							id={inputId + '-' + measure.id}
							type="checkbox"
							checked={measure.value === true}
							onchange={(event) => measure.onchange(event.currentTarget.checked)}
						/>
						<span>{measure.name}</span>
					</label>
				{:else}
					<label class={labelClass} for={inputId + '-' + measure.id}>{measure.name}</label>
				{/if}
				<button
					type="button"
					class="size-[22px] shrink-0 rounded-[3px] border-0 bg-transparent p-0 text-[18px] text-muted [@media(max-width:560px)]:size-[18px]"
					aria-label={'Remove ' + measure.name + ' from day'}
					title="Remove from day"
					onclick={measure.onremove}>×</button
				>
			</div>
			{#if measure.type !== 'boolean'}
				<div class="number-control relative">
					<input
						id={inputId + '-' + measure.id}
						type="number"
						class={[
							'era-num h-8 w-full min-w-0 rounded-[3px] border border-transparent bg-white/45 py-0.5 pl-2 text-left text-[20px] text-ink tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--measure-bright) invalid:border-danger',
							measure.type === 'uint' ? 'pr-7' : 'pr-2'
						]}
						min={measure.type === 'uint' ? 0 : undefined}
						max={measure.type === 'uint' ? Number.MAX_SAFE_INTEGER : undefined}
						step={measure.type === 'uint' ? '1' : 'any'}
						inputmode={measure.type === 'uint' ? 'numeric' : undefined}
						placeholder="—"
						value={measure.value ?? ''}
						oninput={(event) => {
							if (measure.type === 'uint') updateCount(event.currentTarget, measure);
						}}
						onchange={({ currentTarget: input }) => {
							if (input.reportValidity() && measure.type === 'number') {
								const value = input.value === '' ? null : input.valueAsNumber;
								if (value === null || Number.isFinite(value)) measure.onchange(value);
							}
						}}
					/>
					{#if measure.type === 'uint'}<div class="absolute inset-y-px right-px grid w-6 grid-rows-2">
							{#each [1, -1] as direction}
								<button
									type="button"
									class="grid size-full place-items-center rounded-[2px] border-0 bg-transparent p-0 text-muted enabled:hover:bg-[color-mix(in_srgb,var(--measure-bright)_15%,var(--measure-faint))] enabled:active:bg-[color-mix(in_srgb,var(--measure-bright)_15%,var(--measure-faint))]"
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
