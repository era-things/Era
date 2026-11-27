<script lang="ts">
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import { validTime } from '../duration';
	import { screenAppShares, type ScreenApp } from '../screen-apps';
	import DurationInputs from './DurationInputs.svelte';
	import ScreenTimeBreakdown from './ScreenTimeBreakdown.svelte';
	import WidgetDrawerRow from './WidgetDrawerRow.svelte';
	import WidgetIcon from './WidgetIcon.svelte';
	import { widgetFor, type TimeId } from '../widgets';
	import { eraPalette, type Era } from '../eras';

	let {
		id,
		era,
		value,
		screenApps = [],
		readonly = false,
		onchange
	}: {
		value: number | null;
		screenApps?: readonly ScreenApp[];
		readonly?: boolean;
		onchange: (value: number | null) => boolean | void;
	} & (
		| { id: TimeId; era?: never }
		| { id?: never; era: Pick<Era, 'name' | 'palette'> & { remove: () => void } }
	) = $props();

	const definition = $derived(id ? widgetFor(id) : undefined);
	const color = $derived(era ? eraPalette(era) : undefined);
	const theme = $derived(
		definition?.theme ?? {
			ink: 'var(--ink)',
			muted: 'var(--muted)',
			accent: color?.bright ?? 'var(--accent)',
			surface: color?.faint ?? 'var(--paper)'
		}
	);
	const name = $derived(era ? era.name : definition!.name);
	const apps = $derived(screenAppShares(screenApps, value));
	const top = $derived(apps[0]);
	const hasBreakdown = $derived(!era && apps.length > 1);
</script>

{#snippet bar(editable: boolean)}
	<WidgetIcon icon={definition?.icon ?? 'clock'} />
	<DurationInputs
		labelPrefix={name}
		{value}
		{readonly}
		{editable}
		validateDuration={(next) =>
			next !== null && !validTime(next) ? 'Enter a duration of at most 24 hours.' : undefined}
		{onchange}
	/>
	{#if era}
		<span class="era-name" title={name}>{name}</span>
		<button
			type="button"
			class="remove-time"
			aria-label={'Remove ' + name + ' timer'}
			onclick={era.remove}>×</button
		>
	{/if}
	{#if top}
		<span class="app-summary">
			<span class="summary-name" title={top.name}>{top.name}</span>
			{#if hasBreakdown}<span>{Math.round(top.share)}%</span>{/if}
		</span>
	{/if}
	{#if hasBreakdown}
		<span class="drawer-chevron"><ChevronDown size={12} aria-hidden="true" /></span>
	{/if}
{/snippet}

<section
	class={id ?? 'era-time'}
	aria-label={era ? name + ' timer' : name}
	title={name}
	style:--time-ink={theme.ink}
	style:--time-muted={theme.muted}
	style:--time-accent={theme.accent}
	style:--time-surface={theme.surface}
	style:--duration-ink="var(--time-ink)"
	style:--duration-muted="var(--time-muted)"
	style:--duration-accent="var(--time-accent)"
	style:--duration-invalid="#db6868"
>
	<WidgetDrawerRow expandable={hasBreakdown} rowClass="time-widget">
		{#snippet row()}
			{@render bar(!hasBreakdown)}
		{/snippet}
		{#snippet drawer()}
			<ScreenTimeBreakdown {apps} />
		{/snippet}
	</WidgetDrawerRow>
</section>

<style>
	section {
		display: grid;
	}
	section :global(.time-widget) {
		color: var(--time-ink);
		background: var(--time-surface);
	}
	section :global(.time-widget > svg) {
		flex: 0 0 16px;
		color: var(--time-accent);
	}
	section :global(.time-widget:focus-within) {
		border-color: var(--time-accent);
	}
	section :global(summary.time-widget:hover) {
		background: color-mix(in srgb, var(--time-surface) 88%, var(--time-accent));
	}
	.app-summary {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		min-width: 0;
		margin-inline-start: auto;
		color: var(--time-muted);
		font-size: 11px;
		white-space: nowrap;
	}
	.summary-name {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.era-name {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 11px;
	}
	.remove-time {
		flex-shrink: 0;
		margin-inline-start: auto;
		border: 0;
		border-radius: 2px;
		padding: 0 4px;
		line-height: 18px;
		color: var(--time-muted);
		background: transparent;
	}
	.remove-time:hover {
		background: var(--line);
		color: var(--ink);
	}
</style>
