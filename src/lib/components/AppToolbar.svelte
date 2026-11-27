<script lang="ts">
	import { Tabs } from 'bits-ui';
	import Minus from '@lucide/svelte/icons/minus';
	import MoveLeft from '@lucide/svelte/icons/move-left';
	import MoveRight from '@lucide/svelte/icons/move-right';
	import Plus from '@lucide/svelte/icons/plus';
	import { getAppState } from '../app-state.svelte';
	import { APP_VIEWS, type AppViewId } from '../app-views';
	import { ZOOM_LEVELS, type ZoomLevel } from '../view-state';

	let {
		activeView,
		firstYear,
		lastYear,
		zoom,
		onRangeChange,
		onZoom,
		onToday
	}: {
		activeView: (typeof APP_VIEWS)[number];
		firstYear: number;
		lastYear: number;
		zoom: ZoomLevel;
		onRangeChange: (direction: number) => void;
		onZoom: (next: ZoomLevel) => void;
		onToday: () => void;
	} = $props();

	const app = getAppState();
	const section = $derived(activeView.section);
	const zoomIndex = $derived(ZOOM_LEVELS.indexOf(zoom));

	function adjustZoom(direction: number) {
		onZoom(ZOOM_LEVELS[Math.max(0, Math.min(ZOOM_LEVELS.length - 1, zoomIndex + direction))]);
	}
</script>

<header class="toolbar">
	<h1>Era</h1>
	<nav class="range-controls" aria-label="Timeline range" hidden={section !== 'calendar'}>
		<button
			type="button"
			aria-label="Previous ten years"
			title="Previous ten years"
			disabled={firstYear <= 1910}
			onclick={() => onRangeChange(-1)}><MoveLeft size={14} aria-hidden="true" /></button
		>
		<span class="range-label" aria-live="polite">{firstYear}–{lastYear}</span>
		<button
			type="button"
			aria-label="Next ten years"
			title="Next ten years"
			disabled={firstYear >= 2090}
			onclick={() => onRangeChange(1)}><MoveRight size={14} aria-hidden="true" /></button
		>
	</nav>
	<Tabs.Root
		class="contents"
		value={activeView.id}
		loop={true}
		activationMode="automatic"
		onValueChange={(value) => {
			if (value && value !== activeView.id) void app.showView(value as AppViewId);
		}}
	>
		<Tabs.List class="view-tabs" aria-label="View" data-sveltekit-reset="false">
			{#each APP_VIEWS as view (view.id)}
				<Tabs.Trigger value={view.id}>
					{#snippet child({ props })}
						{@const { type: _type, onclick: _activateOnClick, onfocus, ...anchorProps } = props}
						<a
							{...anchorProps}
							href={view.path}
							id={'tab-' + view.id}
							aria-controls={view.section === 'calendar' ? 'calendar-panel' : view.id + '-panel'}
							class="era-tab"
							onfocus={(event) => {
								if (event.currentTarget.matches(':focus-visible'))
									(onfocus as (event: FocusEvent) => void)(event);
							}}
							onclick={(event) => {
								if (
									activeView.id === view.id &&
									!event.ctrlKey &&
									!event.metaKey &&
									!event.shiftKey &&
									!event.altKey
								)
									event.preventDefault();
							}}>{view.label}</a
						>
					{/snippet}
				</Tabs.Trigger>
			{/each}
		</Tabs.List>
	</Tabs.Root>
	<div
		class="zoom-controls"
		role="group"
		aria-label="Timeline zoom"
		hidden={section !== 'calendar'}
	>
		<button
			type="button"
			aria-label="Zoom out"
			title="Zoom out"
			disabled={zoomIndex === 0}
			onclick={() => adjustZoom(-1)}><Minus size={14} aria-hidden="true" /></button
		>
		<button
			type="button"
			class="zoom-readout"
			aria-label="Reset zoom to 100%"
			title="Reset zoom to 100%"
			onclick={() => onZoom(100)}>{zoom}%</button
		>
		<button
			type="button"
			aria-label="Zoom in"
			title="Zoom in"
			disabled={zoomIndex === ZOOM_LEVELS.length - 1}
			onclick={() => adjustZoom(1)}><Plus size={14} aria-hidden="true" /></button
		>
	</div>
	<button class="today-button" type="button" onclick={onToday} hidden={section !== 'calendar'}
		>Today</button
	>
</header>

<style>
	.toolbar {
		display: flex;
		align-items: center;
		gap: 1.5rem;
		min-height: 48px;
		padding: 6px var(--app-gutter);
		border-bottom: 1px solid var(--line);
		flex-shrink: 0;
	}
	h1 {
		font-size: 15px;
		font-weight: 650;
		margin: 0;
	}
	.range-controls {
		display: flex;
		align-items: center;
		gap: 10px;
	}
	.range-label {
		font-size: 13px;
		font-variant-numeric: tabular-nums;
	}
	.toolbar :is(button, :global(.view-tabs a)) {
		background: transparent;
		border: 1px solid transparent;
		border-radius: 3px;
		min-width: 32px;
		height: 32px;
		padding: 0 8px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}
	.toolbar :is(button:hover:not(:disabled), :global(.view-tabs a:hover)) {
		background: var(--hover);
	}
	:global(.view-tabs a:focus-visible) {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}
	.toolbar .today-button {
		font-size: 12px;
		border-color: #cad3c8;
		margin-left: 0;
	}
	.zoom-controls {
		display: flex;
		align-items: center;
		gap: 2px;
		margin-left: auto;
		flex-shrink: 0;
	}
	.toolbar .zoom-readout {
		min-width: 52px;
		font-size: 12px;
		font-variant-numeric: tabular-nums;
	}
	:global(.view-tabs) {
		display: flex;
		align-items: center;
		gap: 2px;
	}
	.toolbar :global(.view-tabs a) {
		display: inline-flex;
		align-items: center;
		color: inherit;
		text-decoration: none;
		font-size: 12px;
		border-radius: 0;
		border-bottom: 2px solid transparent;
	}
	.toolbar :global(.view-tabs a[aria-selected='true']) {
		border-bottom-color: var(--accent);
		color: var(--accent);
	}
	@media (max-width: 560px) {
		.toolbar {
			gap: 16px;
			flex-wrap: wrap;
		}
		.range-controls {
			gap: 4px;
		}
		:global(.view-tabs) {
			order: 4;
			flex-basis: auto;
			flex-wrap: wrap;
		}
		.toolbar :global(.view-tabs a) {
			padding-inline: 5px;
		}
		.zoom-controls {
			order: 5;
		}
		.toolbar .today-button {
			margin-left: auto;
		}
	}
</style>
