<script lang="ts">
	import { Popover } from 'bits-ui';
	import { getAppState } from '../app-state.svelte';
	import type { DateKey } from '../calendar';
	import { eraPalette } from '../eras';

	let { day }: { day: DateKey } = $props();

	const app = getAppState();
	const eras = $derived(app.data.eras);
	const entries = $derived(app.data.eraDays[day] ?? {});
	let choosing = $state(false);
	const choices = $derived(eras.filter((era) => !era.archived && !entries[era.id]?.marked));
	const linked = $derived(eras.filter(({ id }) => entries[id]));

	function mark(id: string, marked: boolean) {
		return app.changeEraMarks(id, marked ? [day] : [], marked ? [] : [day]);
	}
</script>

{#if linked.length || eras.some(({ archived }) => !archived)}
	<div class="day-eras" role="group" aria-label="Day eras">
		<Popover.Root open={choosing && choices.length > 0} onOpenChange={(next) => (choosing = next)}>
			<div class="tags">
				{#each linked as era (era.id)}
					<span class="tag" style:--era-fill={eraPalette(era).faint}>
						<a href={'/eras?era=' + era.id} title={era.name}>{era.name}</a>
						{#if entries[era.id]?.marked}
							<button
								type="button"
								aria-label={'Unmark ' + era.name}
								onclick={() => mark(era.id, false)}>×</button
							>
						{/if}
					</span>
				{/each}
				<Popover.Trigger class="add-era" hidden={!choices.length}>+ Era</Popover.Trigger>
			</div>
			<Popover.Content
				class="choices"
				role="group"
				aria-label="Choose era"
				side="bottom"
				sideOffset={4}
				align="start"
				trapFocus={false}
			>
				{#each choices as era (era.id)}
					<button
						type="button"
						onclick={() => {
							if (mark(era.id, true)) choosing = false;
						}}
					>
						<span class="era-swatch" style:background={eraPalette(era).bright} aria-hidden="true"
						></span>
						{era.name}
					</button>
				{/each}
			</Popover.Content>
		</Popover.Root>
	</div>
{/if}

<style>
	.day-eras {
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
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--ink);
		text-decoration: none;
	}
	a:hover {
		text-decoration: underline;
	}
	a:focus-visible {
		outline: 2px solid var(--accent);
	}
	.day-eras :global(button),
	button {
		border: 0;
		border-radius: 3px;
		padding: 3px 5px;
		background: transparent;
		color: var(--muted);
	}
	.day-eras :global(button:hover),
	button:hover {
		background: var(--hover-soft);
	}
	.tag button {
		flex-shrink: 0;
	}
	.day-eras :global(.add-era) {
		border: 1px solid var(--line);
	}
	.day-eras :global(.choices) {
		z-index: 20;
		display: grid;
		min-width: 160px;
		padding: 4px;
		border: 1px solid var(--line);
		border-radius: 4px;
		background: var(--paper);
		box-shadow: 0 4px 12px rgb(0 0 0 / 10%);
	}
	.day-eras :global(.choices button) {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 6px;
		text-align: left;
		overflow-wrap: anywhere;
	}
</style>
