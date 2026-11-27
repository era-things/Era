<script module lang="ts">
	export const SIDEBAR_TABS = [
		{ id: 'day', label: 'Day', accessibleLabel: 'Selected day' },
		{ id: 'eras', label: 'Eras', accessibleLabel: 'Eras stack' }
	] as const;

	export type SidebarTab = (typeof SIDEBAR_TABS)[number]['id'];
</script>

<script lang="ts">
	import { onMount, tick, type Snippet } from 'svelte';
	import type { DateKey } from '../calendar';
	import type { DayEmojis } from '../day-emojis';
	import type { DayNotes } from '../day-notes';
	import type { Era, EraDays } from '../eras';
	import { readStorage, writeStorage } from '../storage';
	import EraStack from './EraStack.svelte';

	const sidebarWidthKey = 'era.sidebar-width';

	let {
		sidebarTab = $bindable<SidebarTab>('day'),
		sidebarWidth = $bindable<number | undefined>(undefined),
		timelineWidth,
		unavailable,
		eras,
		eraDays,
		emojis,
		notes,
		today,
		onSaveEra,
		onChangeEraMarks,
		onShowEra,
		dayEditor
	}: {
		sidebarTab?: SidebarTab;
		sidebarWidth?: number;
		timelineWidth: number;
		unavailable: boolean;
		eras: Era[];
		eraDays: EraDays;
		emojis: DayEmojis;
		notes: DayNotes;
		today: DateKey;
		onSaveEra: (era: Era) => boolean;
		onChangeEraMarks: (id: string, mark: DateKey[], unmark: DateKey[]) => boolean;
		onShowEra: (id: string) => void;
		dayEditor: Snippet;
	} = $props();

	let sidebar = $state<HTMLElement>();
	let eraDayPanel = $state<HTMLDivElement>();
	let measuredSidebarWidth = $state(0);

	const sidebarMax = $derived(
		Math.max(280, Math.min(620, Math.floor((timelineWidth + measuredSidebarWidth) * 0.55)))
	);

	onMount(() => {
		const storedWidth = Number(readStorage(sidebarWidthKey));
		if (storedWidth >= 280 && storedWidth <= 620) sidebarWidth = storedWidth;
	});

	export function scrollDayToTop() {
		void tick().then(() => {
			if (eraDayPanel) eraDayPanel.scrollTop = 0;
		});
	}

	export function scrollDayHeaderIntoView() {
		void tick().then(() => {
			eraDayPanel?.querySelector('.panel-date')?.scrollIntoView({ block: 'nearest' });
		});
	}

	function resizeSidebar(width: number) {
		sidebarWidth = Math.min(sidebarMax, Math.max(280, Math.round(width)));
	}

	function saveSidebarWidth() {
		if (sidebarWidth !== undefined) writeStorage(sidebarWidthKey, String(sidebarWidth));
	}

	function startSidebarResize(event: PointerEvent) {
		if (event.button !== 0) return;
		event.currentTarget instanceof HTMLElement &&
			event.currentTarget.setPointerCapture(event.pointerId);
	}

	function moveSidebarResize(event: PointerEvent) {
		if (
			event.currentTarget instanceof HTMLElement &&
			event.currentTarget.hasPointerCapture(event.pointerId) &&
			sidebar
		)
			resizeSidebar(sidebar.getBoundingClientRect().right - event.clientX);
	}

	function resizeSidebarWithKey(event: KeyboardEvent) {
		if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
		event.preventDefault();
		resizeSidebar((sidebar?.offsetWidth ?? 320) + (event.key === 'ArrowLeft' ? 24 : -24));
		saveSidebarWidth();
	}

	async function openSelectedDay() {
		sidebarTab = 'day';
		scrollDayToTop();
		await tick();
		document.getElementById('sidebar-tab-day')?.focus({ preventScroll: true });
	}

	async function navigateSidebar(event: KeyboardEvent) {
		switch (event.key) {
			case 'ArrowLeft':
			case 'ArrowRight':
				sidebarTab = sidebarTab === 'day' ? 'eras' : 'day';
				break;
			case 'Home':
				sidebarTab = 'day';
				break;
			case 'End':
				sidebarTab = 'eras';
				break;
			default:
				return;
		}
		event.preventDefault();
		await tick();
		document.getElementById('sidebar-tab-' + sidebarTab)?.focus();
	}
</script>

<aside
	class="era-sidebar"
	aria-label="Timeline sidebar"
	bind:this={sidebar}
	bind:clientWidth={measuredSidebarWidth}
>
	<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (A resizable separator is focusable and supports arrow keys.) -->
	<div
		class="era-sidebar-resize"
		role="separator"
		aria-label="Resize timeline sidebar"
		aria-orientation="vertical"
		aria-valuemin={280}
		aria-valuemax={sidebarMax}
		aria-valuenow={Math.max(280, Math.min(sidebarMax, measuredSidebarWidth || 320))}
		tabindex="0"
		onpointerdown={startSidebarResize}
		onpointermove={moveSidebarResize}
		onlostpointercapture={saveSidebarWidth}
		onkeydown={resizeSidebarWithKey}
	></div>
	<div class="era-sidebar-tabs" role="tablist" aria-label="Timeline sidebar views">
		{#each SIDEBAR_TABS as { id, label, accessibleLabel } (id)}
			<button
				type="button"
				role="tab"
				id={'sidebar-tab-' + id}
				aria-label={accessibleLabel}
				aria-controls={'sidebar-panel-' + id}
				aria-selected={sidebarTab === id}
				tabindex={sidebarTab === id ? 0 : -1}
				onkeydown={navigateSidebar}
				onclick={() => (sidebarTab = id)}>{label}</button
			>
		{/each}
		{#if sidebarTab === 'eras'}
			<button class="open-era-day" type="button" onclick={openSelectedDay}>Open day</button>
		{/if}
	</div>
	<div
		class="era-sidebar-panel"
		id="sidebar-panel-day"
		role="tabpanel"
		aria-labelledby="sidebar-tab-day"
		bind:this={eraDayPanel}
		hidden={sidebarTab !== 'day'}
	>
		{@render dayEditor()}
	</div>
	<div
		class="era-sidebar-panel"
		id="sidebar-panel-eras"
		role="tabpanel"
		aria-labelledby="sidebar-tab-eras"
		hidden={sidebarTab !== 'eras'}
	>
		<EraStack
			{eraDays}
			{eras}
			{emojis}
			{notes}
			{unavailable}
			{today}
			onsave={onSaveEra}
			onmark={onChangeEraMarks}
			onshow={onShowEra}
		/>
	</div>
</aside>

<style>
	.era-sidebar {
		position: relative;
		grid-area: 1 / 2;
		display: flex;
		flex-direction: column;
		min-width: 0;
		min-height: 0;
		border-inline-start: 1px solid var(--line);
	}
	.era-sidebar-resize {
		position: absolute;
		inset: 0 auto 0 -4px;
		width: 8px;
		z-index: 6;
		cursor: ew-resize;
		touch-action: none;
	}
	.era-sidebar-resize:is(:hover, :focus-visible, :active) {
		background: color-mix(in srgb, var(--accent) 20%, transparent);
	}
	.era-sidebar-tabs {
		display: flex;
		flex-shrink: 0;
		gap: 4px;
		padding-inline: 12px;
		border-bottom: 1px solid var(--line);
		background: var(--paper);
	}
	.era-sidebar-tabs button {
		min-height: 34px;
		padding-inline: 8px;
		border: 0;
		border-bottom: 2px solid transparent;
		background: transparent;
		font-size: 12px;
	}
	.era-sidebar-tabs button:hover {
		background: var(--hover);
	}
	.era-sidebar-tabs button[aria-selected='true'] {
		border-bottom-color: var(--accent);
		color: var(--accent);
	}
	.era-sidebar-tabs .open-era-day {
		align-self: center;
		margin-inline-start: auto;
		min-height: 28px;
		padding: 2px 7px;
		border: 1px solid var(--line);
		border-radius: 4px;
		background: var(--paper);
		color: var(--ink);
		font: inherit;
		font-size: 12px;
	}
	.era-sidebar-panel {
		min-width: 0;
		min-height: 0;
		overflow-y: auto;
	}
	.era-sidebar-panel > :global(.day-panel) {
		border-inline-start: 0;
		overflow: visible;
	}
	@media (max-width: 640px) {
		.era-sidebar {
			grid-area: 2 / 1;
			border-inline-start: 0;
			border-top: 1px solid var(--line);
		}
		.era-sidebar-panel {
			overflow-y: visible;
		}
		.era-sidebar-resize {
			display: none;
		}
		.era-sidebar-tabs {
			position: sticky;
			inset-block-start: 0;
			z-index: 5;
		}
	}
</style>
