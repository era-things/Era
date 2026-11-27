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

<div class="flex flex-wrap items-center gap-2 bg-[#f5e5e8] p-3 text-[12px]">
	<span>{message}</span>
	<button type="button" class="era-btn" onclick={onconfirm}>{confirmLabel}</button>
	<button type="button" class="era-btn" onclick={oncancel}>Cancel</button>
</div>
