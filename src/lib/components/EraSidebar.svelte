<script module lang="ts">
	export const SIDEBAR_TABS = [
		{ id: 'day', label: 'Day', accessibleLabel: 'Selected day' },
		{ id: 'eras', label: 'Eras', accessibleLabel: 'Eras stack' },
		{ id: 'backdrops', label: 'Backdrops', accessibleLabel: 'Backdrops' }
	] as const;

	export type SidebarTab = (typeof SIDEBAR_TABS)[number]['id'];
</script>

<script lang="ts">
	import { onMount, tick, untrack, type Snippet } from 'svelte';
	import { Tabs } from 'bits-ui';
	import type { DateKey } from '../calendar';
	import { readStorage, writeStorage } from '../storage';
	import EraStack from './EraStack.svelte';
	import BackdropStack from './BackdropStack.svelte';

	const sidebarWidthKey = 'era.sidebar-width';
	const selectedEraKey = 'era.sidebar-era';

	let {
		sidebarTab = $bindable<SidebarTab>('day'),
		sidebarWidth = $bindable<number | undefined>(undefined),
		timelineWidth,
		resizable,
		selectedDay,
		eraId,
		unavailable,
		onSelectHistoryDay,
		onPickEraRange,
		onPickBackdropRange,
		dayEditor
	}: {
		sidebarTab?: SidebarTab;
		sidebarWidth?: number;
		timelineWidth: number;
		resizable: boolean;
		selectedDay?: DateKey;
		eraId: string | null;
		unavailable: boolean;
		onSelectHistoryDay?: (day: DateKey) => void;
		onPickEraRange?: (id: string) => void;
		onPickBackdropRange?: (id: string) => void;
		dayEditor: Snippet;
	} = $props();

	let sidebar = $state<HTMLElement>();
	let eraStack = $state<EraStack>();
	let eraDayPanel = $state<HTMLElement | null>(null);
	let measuredSidebarWidth = $state(0);
	let selectedEraId = $state<string | null>(untrack(() => eraId));

	const sidebarMax = $derived(
		Math.max(280, Math.min(620, Math.floor((timelineWidth + measuredSidebarWidth) * 0.55)))
	);

	onMount(() => {
		const storedWidth = Number(readStorage(sidebarWidthKey));
		if (storedWidth >= 280 && storedWidth <= 620) sidebarWidth = storedWidth;
		if (eraId === null) selectedEraId = readStorage(selectedEraKey) || null;
	});
	$effect(() => {
		if (eraId !== null) selectedEraId = eraId;
	});

	function selectEra(id: string | null) {
		selectedEraId = id;
		writeStorage(selectedEraKey, id ?? '');
	}

	export async function openEra(id: string) {
		selectEra(id);
		sidebarTab = 'eras';
		await tick();
		await eraStack?.revealSelection();
	}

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
</script>

<aside
	class="era-sidebar"
	class:resizable
	aria-label="Timeline sidebar"
	bind:this={sidebar}
	bind:clientWidth={measuredSidebarWidth}
>
	{#if resizable}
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
	{/if}
	<Tabs.Root class="contents" bind:value={sidebarTab} loop={true} activationMode="automatic">
		<div class="era-sidebar-tabs">
			<Tabs.List class="contents" aria-label="Timeline sidebar views">
				{#each SIDEBAR_TABS as { id, label, accessibleLabel } (id)}
					<Tabs.Trigger
						class="era-tab"
						value={id}
						id={'sidebar-tab-' + id}
						aria-label={accessibleLabel}>{label}</Tabs.Trigger
					>
				{/each}
			</Tabs.List>
			{#if sidebarTab === 'eras' || sidebarTab === 'backdrops'}
				<button class="era-btn-sm open-era-day" type="button" onclick={openSelectedDay}
					>Open day</button
				>
			{/if}
		</div>
		<Tabs.Content
			value="day"
			id="sidebar-panel-day"
			class="era-sidebar-panel"
			tabindex={-1}
			bind:ref={eraDayPanel}
		>
			{@render dayEditor()}
		</Tabs.Content>
		<Tabs.Content value="eras" id="sidebar-panel-eras" class="era-sidebar-panel" tabindex={-1}>
			<EraStack
				bind:this={eraStack}
				{unavailable}
				{selectedDay}
				selectedId={selectedEraId}
				onselect={selectEra}
				onselectday={onSelectHistoryDay}
				onpickrange={onPickEraRange}
			/>
		</Tabs.Content>
		<Tabs.Content value="backdrops" id="sidebar-panel-backdrops" class="era-sidebar-panel" tabindex={-1}>
			<BackdropStack onpickrange={onPickBackdropRange} />
		</Tabs.Content>
	</Tabs.Root>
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
	.era-sidebar-tabs :global(.era-tab) {
		min-height: 34px;
		padding-inline: 8px;
	}
	.era-sidebar-tabs .open-era-day {
		align-self: center;
		margin-inline-start: auto;
	}
	:global(.era-sidebar-panel) {
		min-width: 0;
		min-height: 0;
		overflow-y: auto;
	}
	:global(.era-sidebar-panel) > :global(.day-panel) {
		border-inline-start: 0;
		overflow: visible;
	}
	@media (max-width: 640px) {
		.era-sidebar.resizable {
			grid-area: 2 / 1;
			border-inline-start: 0;
			border-top: 1px solid var(--line);
		}
		.resizable :global(.era-sidebar-panel) {
			overflow-y: visible;
		}
		.era-sidebar-resize {
			display: none;
		}
		.resizable .era-sidebar-tabs {
			position: sticky;
			inset-block-start: 0;
			z-index: 5;
		}
	}
</style>
