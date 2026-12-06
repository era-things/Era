<script lang="ts">
	import { untrack } from 'svelte';
	import type { DateKey } from '../calendar';
	import { datesToMark } from '../eras';
	import DatePicker from './DatePicker.svelte';

	let {
		today,
		submitLabel,
		clearLabel,
		onsubmit,
		onpickrange
	}: {
		today: DateKey;
		submitLabel: string;
		clearLabel: string;
		onsubmit: (dates: DateKey[], marked: boolean) => boolean;
		onpickrange?: () => void;
	} = $props();

	let from = $state(untrack(() => today));
	let through = $state(untrack(() => today));
	let rangeError = $state('');

	function apply(marked: boolean) {
		const dates = datesToMark(from, through);
		if (!dates) {
			rangeError = 'Enter a start and end date in order.';
			return;
		}
		rangeError = '';
		onsubmit(dates, marked);
	}
</script>

<form
	class="range-form"
	onsubmit={(event) => {
		event.preventDefault();
		apply(true);
	}}
>
	<DatePicker label="From" bind:value={from} {today} />
	<DatePicker label="Through" bind:value={through} {today} />
	<button class="era-btn era-btn-primary" type="submit">{submitLabel}</button>
	<button class="era-btn" type="button" onclick={() => apply(false)}>{clearLabel}</button>
	{#if onpickrange}
		<button class="era-btn" type="button" onclick={onpickrange}>Pick on grid</button>
	{/if}
	{#if rangeError}<p role="alert" class="era-error">{rangeError}</p>{/if}
</form>

<style>
	.range-form {
		display: flex;
		align-items: end;
		gap: 8px;
		flex-wrap: wrap;
		margin-top: 8px;
	}
	.range-form [role='alert'] {
		flex-basis: 100%;
	}
</style>
