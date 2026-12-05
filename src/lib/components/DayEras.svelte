<script lang="ts">
	import X from '@lucide/svelte/icons/x';
	import { page } from '$app/state';
	import { getAppState } from '../app-state.svelte';
	import { eraHref } from '../app-views';
	import type { DateKey } from '../calendar';
	import { eraPalette } from '../eras';
	import EraIcon from './EraIcon.svelte';
	import MenuPopover from './MenuPopover.svelte';

	let { day }: { day: DateKey } = $props();

	const app = getAppState();
	const eras = $derived(app.data.eras);
	const entries = $derived(app.data.eraDays[day] ?? {});
	let choosing = $state(false);
	const choices = $derived(eras.filter((era) => !era.archived && !entries[era.id]?.marked));
	const choiceItems = $derived(
		choices.map((era) => ({ id: era.id, name: era.name, color: eraPalette(era).bright }))
	);
	const linked = $derived(eras.filter(({ id }) => entries[id]));

	function mark(id: string, marked: boolean) {
		return app.changeEraMarks(id, marked ? [day] : [], marked ? [] : [day]);
	}
</script>

{#if linked.length || eras.some(({ archived }) => !archived)}
	<div class="day-eras" role="group" aria-label="Day eras">
		<MenuPopover
			open={choosing && choices.length > 0}
			onOpenChange={(next) => (choosing = next)}
			items={choiceItems}
			triggerClass="add-era"
			triggerLabel="+ Era"
			triggerHidden={!choices.length}
			menuClass="choices"
			menuRole="group"
			menuAriaLabel="Choose era"
			onselect={(item) => mark(item.id, true)}
		>
			{#snippet wrapTrigger(button)}
				<div class="tags">
					{#each linked as era (era.id)}
						<span class="tag" style:--era-fill={eraPalette(era).faint}>
							<a class="era-truncate" href={eraHref(page.url.pathname, era.id)} title={era.name}>
								<EraIcon icon={era.icon} size={12} />{era.name}
							</a>
							{#if entries[era.id]?.marked}
								<button
									type="button"
									class="era-icon-btn sm"
									aria-label={'Unmark ' + era.name}
									onclick={() => mark(era.id, false)}
									><X size={12} strokeWidth={1.75} aria-hidden="true" /></button
								>
							{/if}
						</span>
					{/each}
					{@render button()}
				</div>
			{/snippet}
		</MenuPopover>
	</div>
{/if}

<style>
	.day-eras {
		--menu-hover: var(--hover-soft);
		--icon-btn-hover: var(--hover-soft);
		margin-top: 10px;
		font-size: 12px;
	}
	.tags {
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
		padding: 3px 5px;
		color: var(--ink);
	}
	a :global(svg) {
		margin-inline-end: 4px;
		vertical-align: -2px;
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
