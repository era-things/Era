<script lang="ts">
	import { tick } from 'svelte';
	import { APP_VIEWS, type AppViewId } from '../app-views';
	import { ZOOM_LEVELS, type ZoomLevel } from '../view-state';

	let {
		activeView,
		firstYear,
		lastYear,
		zoom,
		onRangeChange,
		onZoom,
		onToday,
		onShowView
	}: {
		activeView: (typeof APP_VIEWS)[number];
		firstYear: number;
		lastYear: number;
		zoom: ZoomLevel;
		onRangeChange: (direction: number) => void;
		onZoom: (next: ZoomLevel) => void;
		onToday: () => void;
		onShowView: (id: AppViewId) => Promise<void> | void;
	} = $props();

	const section = $derived(activeView.section);
	const zoomIndex = $derived(ZOOM_LEVELS.indexOf(zoom));

	function adjustZoom(direction: number) {
		onZoom(ZOOM_LEVELS[Math.max(0, Math.min(ZOOM_LEVELS.length - 1, zoomIndex + direction))]);
	}

	async function navigateTabs(event: KeyboardEvent) {
		const index = APP_VIEWS.findIndex((view) => view.id === activeView.id);
		const positions = {
			Home: 0,
			End: APP_VIEWS.length - 1,
			ArrowLeft: (index + APP_VIEWS.length - 1) % APP_VIEWS.length,
			ArrowRight: (index + 1) % APP_VIEWS.length
		};
		if (!Object.hasOwn(positions, event.key)) return;
		event.preventDefault();
		const next = APP_VIEWS[positions[event.key as keyof typeof positions]];
		await onShowView(next.id);
		await tick();
		document.getElementById('tab-' + next.id)?.focus();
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
			onclick={() => onRangeChange(-1)}>←</button
		>
		<span class="range-label" aria-live="polite">{firstYear}–{lastYear}</span>
		<button
			type="button"
			aria-label="Next ten years"
			title="Next ten years"
			disabled={firstYear >= 2090}
			onclick={() => onRangeChange(1)}>→</button
		>
	</nav>
	<div class="view-tabs" role="tablist" aria-label="View" data-sveltekit-reset="false">
		{#each APP_VIEWS as view (view.id)}
			<a
				href={view.path}
				role="tab"
				id={'tab-' + view.id}
				onkeydown={navigateTabs}
				aria-selected={activeView.id === view.id}
				aria-controls={view.section === 'calendar' ? 'calendar-panel' : view.id + '-panel'}
				tabindex={activeView.id === view.id ? 0 : -1}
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
		{/each}
	</div>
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
			onclick={() => adjustZoom(-1)}>−</button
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
			onclick={() => adjustZoom(1)}>+</button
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
	.toolbar button,
	.toolbar .view-tabs a {
		background: transparent;
		border: 1px solid transparent;
		border-radius: 3px;
		min-width: 32px;
		height: 32px;
		padding: 0 8px;
	}
	.toolbar button:hover:not(:disabled),
	.toolbar .view-tabs a:hover {
		background: var(--hover);
	}
	.view-tabs a:focus-visible {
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
	.view-tabs {
		display: flex;
		align-items: center;
		gap: 2px;
	}
	.toolbar .view-tabs a {
		display: inline-flex;
		align-items: center;
		color: inherit;
		text-decoration: none;
		font-size: 12px;
		border-radius: 0;
		border-bottom: 2px solid transparent;
	}
	.toolbar .view-tabs a[aria-selected='true'] {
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
		.view-tabs {
			order: 4;
			flex-basis: auto;
			flex-wrap: wrap;
		}
		.toolbar .view-tabs a {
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
