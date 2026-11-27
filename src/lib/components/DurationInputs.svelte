<script lang="ts">
	import { changeDurationPart, formatDurationPart } from '../duration';

	const units = ['hours', 'minutes'] as const;

	let {
		labelPrefix,
		value,
		maxHours = 24,
		readonly = false,
		editable = true,
		validateDuration,
		onchange
	}: {
		labelPrefix: string;
		value: number | null;
		maxHours?: number;
		readonly?: boolean;
		editable?: boolean;
		validateDuration?: (next: number | null) => string | undefined;
		onchange: (next: number | null) => boolean | void;
	} = $props();

	const hours = $derived(formatDurationPart(value, 'hours'));
	const minutes = $derived(formatDurationPart(value, 'minutes'));

	function change(event: Event, unit: 'hours' | 'minutes') {
		const input = event.currentTarget as HTMLInputElement;
		input.setCustomValidity('');
		if (!input.validity.valid) {
			input.reportValidity();
			return;
		}
		const next = changeDurationPart(value, unit, input.value === '' ? null : input.valueAsNumber);
		const error = validateDuration?.(next);
		if (error) {
			input.setCustomValidity(error);
			input.reportValidity();
			return;
		}
		const accepted = onchange(next) !== false;
		input.value = formatDurationPart(accepted ? next : value, unit);
	}
</script>

<span class="duration-inputs" role="group" aria-label={labelPrefix + ' duration'}>
	{#each units as unit (unit)}
		{@const partValue = unit === 'hours' ? hours : minutes}
		{#if editable}
			<label
				><input
					class="era-num"
					class:hours={unit === 'hours'}
					type="number"
					aria-label={labelPrefix + ' ' + unit}
					min="0"
					max={unit === 'hours' ? maxHours : 59}
					step="1"
					inputmode="numeric"
					placeholder="—"
					value={partValue}
					{readonly}
					oninput={(event) => event.currentTarget.setCustomValidity('')}
					onfocus={(event) => event.currentTarget.select()}
					onchange={(event) => change(event, unit)}
					onkeydown={(event) => {
						if (event.key === 'Enter') event.currentTarget.blur();
					}}
				/><span>{unit === 'hours' ? 'h' : 'm'}</span></label
			>
		{:else}
			<span class="duration-part">
				{partValue || '—'}<small>{unit === 'hours' ? 'h' : 'm'}</small>
			</span>
		{/if}
	{/each}
</span>

<style>
	.duration-inputs {
		display: flex;
		align-items: baseline;
		flex-shrink: 0;
		gap: 3px;
		height: 20px;
	}
	label,
	.duration-part {
		display: flex;
		align-items: baseline;
		gap: 1px;
	}
	label span,
	.duration-part small {
		font-size: 10px;
		color: var(--duration-muted, var(--muted));
	}
	input {
		width: 2ch;
		min-width: 0;
		height: 20px;
		padding: 0;
		border: 0;
		border-radius: 2px;
		color: var(--duration-ink, var(--ink));
		background: transparent;
		font: inherit;
		font-size: 16px;
		line-height: 20px;
		font-variant-numeric: tabular-nums;
		text-align: left;
	}
	input.hours {
		field-sizing: content;
		width: auto;
		min-width: 1ch;
		max-width: 2ch;
	}
	input:focus-visible {
		outline: 2px solid var(--duration-accent, var(--accent));
		outline-offset: 0;
	}
	input:invalid {
		outline: 2px solid var(--duration-invalid, var(--danger));
	}
	input::placeholder {
		color: var(--duration-muted, var(--muted));
		opacity: 1;
	}
</style>
