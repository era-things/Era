<script lang="ts">
	import X from '@lucide/svelte/icons/x';
	import { page } from '$app/state';
	import { getAppState } from '../app-state.svelte';
	import { eraHref } from '../app-views';
	import type { DateKey } from '../calendar';
	import { eraPalette } from '../eras';
	import DayBackdrop from './DayBackdrop.svelte';
	import EraIcon from './EraIcon.svelte';
	import MenuPopover from './MenuPopover.svelte';

	let { day }: { day: DateKey } = $props();

	const app = getAppState();
	const eras = $derived(app.data.eras);
	const entries = $derived(app.data.eraDays[day] ?? {});
	const choices = $derived(eras.filter((era) => !era.archived && !entries[era.id]?.marked));
	const choiceItems = $derived(
		choices.map((era) => ({ id: era.id, name: era.name, color: eraPalette(era).bright }))
	);
	const linked = $derived(eras.filter(({ id }) => entries[id]));

	function mark(id: string, marked: boolean) {
		return app.changeEraMarks(id, marked ? [day] : [], marked ? [] : [day]);
	}
</script>

<div class="day-eras" role="group" aria-label="Day eras and backdrop">
	<DayBackdrop {day} />
	{#each linked as era (era.id)}
		<span class="tag" style:--era-fill={eraPalette(era).faint}>
			<a href={eraHref(page.url.pathname, era.id)} title={era.name}>
				<EraIcon icon={era.icon} size={12} />
				<span class="era-truncate">{era.name}</span>
			</a>
			{#if entries[era.id]?.marked}
				<button
					type="button"
					class="era-icon-btn sm"
					aria-label={'Unmark ' + era.name}
					onclick={() => mark(era.id, false)}
				>
					<X size={12} strokeWidth={1.75} aria-hidden="true" />
				</button>
			{/if}
		</span>
	{/each}
	{#if choices.length}
		<MenuPopover
			items={choiceItems}
			triggerClass="add-era"
			triggerLabel="+ Era"
			menuClass="choices"
			menuRole="group"
			menuAriaLabel="Choose era"
			onselect={(item) => mark(item.id, true)}
		/>
	{/if}
</div>

<style>
	.day-eras {
		--menu-hover: var(--hover-soft);
		--icon-btn-hover: var(--hover-soft);
		margin-top: 10px;
		font-size: 12px;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px;
	}
	.tag {
		display: inline-flex;
		align-items: center;
		max-width: 100%;
		border-radius: 3px;
		background: var(--era-fill);
	}
	a {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		min-width: 0;
		padding: 3px 5px;
		color: var(--ink);
	}
	a :global(svg),
	.tag > :global(button) {
		flex: none;
	}
	a:hover {
		text-decoration: underline;
	}
	.day-eras :global(.add-era) {
		border: 1px solid var(--line);
		border-radius: 3px;
		padding: 3px 5px;
		color: var(--muted);
	}
	.day-eras :global(.add-era:hover) {
		background: var(--hover-soft);
	}
	.day-eras :global(.choices) {
		display: grid;
		min-width: 160px;
	}
</style>
