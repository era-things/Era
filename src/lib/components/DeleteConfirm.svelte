<script lang="ts">
	let {
		message,
		confirmLabel,
		onconfirm,
		oncancel
	}: {
		message: string;
		confirmLabel: string;
		onconfirm: () => void;
		oncancel: () => void;
	} = $props();
</script>

<div class="delete-confirm">
	<span>{message}</span>
	<button type="button" class="era-btn" onclick={onconfirm}>{confirmLabel}</button>
	<button type="button" class="era-btn" onclick={oncancel}>Cancel</button>
</div>

<style>
	.delete-confirm {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		padding: 12px;
		background: #f5e5e8;
		font-size: 12px;
	}
</style>
