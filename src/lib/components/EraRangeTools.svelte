<script lang="ts">
	import { formatDate } from '../calendar';
	import type { RangePicker } from '../range-picker.svelte';

	let { picker }: { picker: RangePicker } = $props();
</script>

<svelte:window
	onkeydown={(event) => {
		if (event.key === 'Escape' && picker.picking) picker.cancel();
	}}
/>

{#if picker.picking || picker.recentMark}
	<div class="era-grid-feedback">
		{#if picker.picking}
			<div class="era-range-tools" role="group" aria-label="Mark grid date range">
				<span role="status"
					>{picker.markRange && picker.previewEnd
						? `${formatDate(picker.markRange[0])} – ${formatDate(picker.markRange[1])} (${picker.rangeDayCount} ${picker.rangeDayCount === 1 ? 'day' : 'days'})`
						: picker.anchor
							? 'Choose the other end'
							: 'Choose two days'}</span
				>
				<select class="era-btn-sm" aria-label="Target to mark" bind:value={picker.target}>
					{#if picker.markableEras.length}
						{#if picker.markableBackdrops.length}
							<optgroup label="Eras">
								{#each picker.markableEras as era (era.id)}<option value={'era:' + era.id}
										>{era.name}</option
									>{/each}
							</optgroup>
						{:else}
							{#each picker.markableEras as era (era.id)}<option value={'era:' + era.id}
									>{era.name}</option
								>{/each}
						{/if}
					{/if}
					{#if picker.markableBackdrops.length}
						<optgroup label="Backdrops">
							{#each picker.markableBackdrops as backdrop (backdrop.id)}
								<option value={'backdrop:' + backdrop.id}>{backdrop.name}</option>
							{/each}
						</optgroup>
					{/if}
				</select>
				<button
					class="era-btn-sm"
					type="button"
					disabled={!picker.end}
					onclick={() => picker.apply(true)}>Mark days</button
				>
				<button
					class="era-btn-sm"
					type="button"
					disabled={!picker.end}
					onclick={() => picker.apply(false)}>Unmark days</button
				>
				<button class="era-btn-sm" type="button" onclick={picker.cancel}>Cancel</button>
			</div>
		{/if}
		{#if picker.recentMark}
			<div class="era-range-tools">
				<span role="status"
					>{picker.recentMark.marked ? 'Marked' : 'Unmarked'}
					{picker.recentMark.dates.length}
					{picker.recentMark.dates.length === 1 ? 'day' : 'days'}</span
				>
				<button class="era-btn-sm" type="button" onclick={picker.undo}>Undo</button>
			</div>
		{/if}
	</div>
{/if}

<style>
	.era-grid-feedback {
		display: grid;
		gap: 6px;
		margin: 4px var(--era-grid-margin, 12px) 6px;
		font-size: 12px;
	}
	.era-range-tools {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 4px 8px;
		min-width: 0;
	}
</style>
