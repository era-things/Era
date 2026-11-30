<script lang="ts">
	let {
		id,
		mode,
		value,
		ariaLabel,
		class: className = '',
		placeholder = '—',
		readonly = false,
		validate,
		onchange
	}: {
		id?: string;
		mode: 'uint' | 'nonneg' | 'number';
		value: number | null | undefined;
		ariaLabel?: string;
		class?: string;
		placeholder?: string;
		readonly?: boolean;
		validate?: (value: number) => boolean;
		onchange: (value: number | null) => void;
	} = $props();

	const nonNegative = $derived(mode !== 'number');
	const integer = $derived(mode === 'uint');

	function isValid(next: number) {
		if (validate) return validate(next);
		if (integer) return Number.isSafeInteger(next) && next >= 0;
		if (nonNegative) return Number.isFinite(next) && next >= 0 && next <= Number.MAX_SAFE_INTEGER;
		return Number.isFinite(next);
	}

	function handleInput(event: Event) {
		if (mode === 'number') return;
		const input = event.currentTarget as HTMLInputElement;
		input.setCustomValidity('');
		if (input.validity.badInput) return;
		if (input.value === '') {
			onchange(null);
			return;
		}
		if (!isValid(input.valueAsNumber)) {
			input.setCustomValidity(
				integer ? 'Enter a non-negative whole number.' : 'Enter a non-negative number.'
			);
			return;
		}
		onchange(input.valueAsNumber);
	}

	function handleChange(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		if (mode !== 'number') {
			input.reportValidity();
			return;
		}
		if (!input.reportValidity()) return;
		const next = input.value === '' ? null : input.valueAsNumber;
		if (next === null || isValid(next)) onchange(next);
	}
</script>

<input
	{id}
	type="number"
	class={['era-num', className]}
	aria-label={ariaLabel}
	min={nonNegative ? 0 : undefined}
	max={nonNegative ? Number.MAX_SAFE_INTEGER : undefined}
	step={integer ? '1' : 'any'}
	inputmode={integer ? 'numeric' : nonNegative ? 'decimal' : undefined}
	{placeholder}
	{readonly}
	value={value ?? ''}
	oninput={handleInput}
	onchange={handleChange}
/>
