<script lang="ts">
	let {
		submitLabel,
		submitDisabled = false,
		class: className = '',
		oncancel,
		onreset,
		ondelete,
		deleteAriaLabel
	}: {
		submitLabel: string;
		submitDisabled?: boolean;
		class?: string;
		oncancel?: () => void;
		onreset?: () => void;
		ondelete?: () => void;
		deleteAriaLabel?: string;
	} = $props();
</script>

<div class={['era-form-actions', className]}>
	<button class="era-btn era-btn-primary" type="submit" disabled={submitDisabled}>{submitLabel}</button>
	{#if onreset}<button type="button" class="era-btn" onclick={onreset}>Reset</button>{/if}
	{#if ondelete}
		<button type="button" class="era-btn" aria-label={deleteAriaLabel} onclick={ondelete}>Delete</button>
	{/if}
	{#if oncancel}<button type="button" class="era-btn" onclick={oncancel}>Cancel</button>{/if}
</div>
