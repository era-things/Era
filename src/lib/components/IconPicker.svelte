<script lang="ts">
	import ImagePlus from '@lucide/svelte/icons/image-plus';
	import Search from '@lucide/svelte/icons/search';
	import X from '@lucide/svelte/icons/x';
	import { onDestroy } from 'svelte';
	import { Dialog } from 'bits-ui';
	import {
		DEFAULT_ERA_ICON,
		eraIconCount,
		eraIconLabel,
		eraIconName,
		type EraIcon as IconId
	} from '../era-icons';
	import EraIcon from './EraIcon.svelte';

	let {
		value,
		kind,
		onchange
	}: {
		value?: IconId;
		kind: 'day' | 'era';
		onchange: (icon: IconId | undefined) => boolean | void;
	} = $props();
	const rowHeight = 68;
	const overscan = 2;
	let open = $state(false);
	let searchInput = $state<HTMLInputElement | null>(null);
	let viewport = $state<HTMLDivElement | null>(null);
	let width = $state(0);
	let height = $state(0);
	let scrollTop = $state(0);
	let activeIndex = $state(0);
	let query = $state('');
	let searchQuery = $state('');
	let catalog = $state<typeof import('../era-icon-search')>();
	let loading = $state(false);
	let loadError = $state(false);
	let searchTimer: ReturnType<typeof setTimeout> | undefined;
	const selectedId = $props.id();
	const resultsId = selectedId + '-results';
	const selectedName = $derived(kind === 'era' || value ? eraIconName(value ?? DEFAULT_ERA_ICON) : undefined);
	const selectedLabel = $derived(selectedName && eraIconLabel(selectedName));
	const columns = $derived(Math.min(6, Math.max(2, Math.floor(width / 84))));
	const results = $derived(catalog?.searchEraIcons(searchQuery) ?? []);
	const rowCount = $derived(Math.ceil(results.length / columns));
	const firstVisibleRow = $derived(Math.floor(scrollTop / rowHeight));
	const firstRow = $derived(Math.max(0, firstVisibleRow - overscan));
	const lastRow = $derived(
		Math.min(rowCount, Math.ceil((scrollTop + height) / rowHeight) + overscan)
	);
	const firstIndex = $derived(firstRow * columns);
	const lastIndex = $derived(Math.min(results.length, lastRow * columns));
	const visibleResults = $derived(results.slice(firstIndex, lastIndex));
	const activeId = $derived(
		activeIndex >= firstIndex && activeIndex < lastIndex ? optionId(activeIndex) : undefined
	);
	const searchPlaceholder = `Search ${eraIconCount.toLocaleString('en-US')} icons`;

	onDestroy(() => clearTimeout(searchTimer));

	function optionId(index: number) {
		return `${resultsId}-${index}`;
	}

	async function loadCatalog() {
		if (catalog || loading) return;
		loading = true;
		loadError = false;
		try {
			catalog = await import('../era-icon-search');
		} catch {
			loadError = true;
		} finally {
			loading = false;
		}
	}

	function searchNow() {
		clearTimeout(searchTimer);
		searchQuery = query;
		activeIndex = 0;
		scrollTop = 0;
		if (viewport) viewport.scrollTop = 0;
	}

	function changeQuery(event: Event & { currentTarget: HTMLInputElement }) {
		query = event.currentTarget.value;
		clearTimeout(searchTimer);
		if (query.trim()) searchTimer = setTimeout(searchNow, 120);
		else searchNow();
	}

	function changeOpen(next: boolean) {
		if (!next) {
			clearTimeout(searchTimer);
			return;
		}
		query = '';
		searchNow();
		void loadCatalog();
	}

	function choose(id?: IconId) {
		if (onchange(id) !== false) open = false;
	}

	function moveTo(index: number) {
		activeIndex = Math.max(0, Math.min(results.length - 1, index));
		if (!viewport) return;
		const top = Math.floor(activeIndex / columns) * rowHeight;
		if (top < scrollTop) viewport.scrollTop = top;
		else if (top + rowHeight > scrollTop + height) viewport.scrollTop = top + rowHeight - height;
		scrollTop = viewport.scrollTop;
	}

	function navigate(event: KeyboardEvent & { currentTarget: HTMLInputElement }) {
		if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
			return;
		const { key, currentTarget } = event;
		const steps: Record<string, number> = {
			ArrowUp: -columns,
			ArrowDown: columns,
			ArrowLeft: -1,
			ArrowRight: 1,
			PageUp: -Math.max(1, Math.floor(height / rowHeight)) * columns,
			PageDown: Math.max(1, Math.floor(height / rowHeight)) * columns
		};
		if (key === 'ArrowLeft' && currentTarget.selectionStart !== 0) return;
		if (key === 'ArrowRight' && currentTarget.selectionEnd !== query.length) return;
		if (!(key in steps) && key !== 'Enter' && (query || (key !== 'Home' && key !== 'End'))) return;
		event.preventDefault();
		if (query !== searchQuery) searchNow();
		if (!results.length) return;
		const firstVisibleIndex = firstVisibleRow * columns;
		const pastVisibleIndex = Math.ceil((scrollTop + height) / rowHeight) * columns;
		const index =
			activeIndex >= firstVisibleIndex && activeIndex < pastVisibleIndex
				? activeIndex
				: firstVisibleIndex;
		if (key === 'Enter') choose(results[index].id);
		else if (key === 'Home') moveTo(0);
		else if (key === 'End') moveTo(results.length - 1);
		else moveTo(index + steps[key]);
	}
</script>

<Dialog.Root bind:open onOpenChange={changeOpen}>
	<Dialog.Trigger
		type="button"
		class={kind === 'day' ? 'era-icon-btn lg day-icon-trigger' : 'era-btn era-icon-trigger'}
		aria-label={kind === 'day' ? 'Choose day icon' : 'Choose era icon'}
		aria-describedby={kind === 'era' ? selectedId : undefined}
		title={kind === 'day' ? (selectedLabel ? `Change day icon (${selectedLabel})` : 'Choose day icon') : undefined}
	>
		{#if kind === 'day' && !value}
			<ImagePlus size={19} strokeWidth={1.5} aria-hidden="true" />
		{:else}
			<EraIcon icon={value} size={kind === 'day' ? 20 : 17} />
		{/if}
		{#if kind === 'era'}
			<span>Icon</span>
			<span id={selectedId} class="current-icon">{selectedLabel}</span>
		{/if}
	</Dialog.Trigger>
	<Dialog.Portal>
		<Dialog.Overlay class="era-icon-overlay" />
		<Dialog.Content
			class="era-icon-dialog"
			onOpenAutoFocus={(event) => {
				if (!searchInput) return;
				event.preventDefault();
				searchInput.focus();
			}}
		>
			<div class="picker" style:--columns={columns} style:--row-height={rowHeight + 'px'}>
				<header>
					<Dialog.Title class="picker-title">{kind === 'day' ? 'Day icon' : 'Era icon'}</Dialog.Title>
					<div class="picker-actions">
						{#if kind === 'day' && value}
							<button type="button" class="era-btn-sm" onclick={() => choose()}>Clear icon</button>
						{/if}
						<Dialog.Close type="button" class="era-icon-btn" aria-label="Close icon picker">
							<X size={18} aria-hidden="true" />
						</Dialog.Close>
					</div>
				</header>
				<div class="search">
					<Search size={17} aria-hidden="true" />
					<input
						bind:this={searchInput}
						class="era-field icon-search"
						role="combobox"
						aria-label="Search icons"
						aria-controls={resultsId}
						aria-expanded="true"
						aria-autocomplete="list"
						aria-activedescendant={activeId}
						placeholder={searchPlaceholder}
						autocomplete="off"
						spellcheck={false}
						value={query}
						oninput={changeQuery}
						onkeydown={navigate}
					/>
				</div>
				<div
					class="icon-results"
					bind:this={viewport}
					bind:clientWidth={width}
					bind:clientHeight={height}
					onscroll={(event) => (scrollTop = event.currentTarget.scrollTop)}
				>
					{#if loading}<p class="icon-status" role="status">Loading icons…</p>
					{:else if loadError}<p class="icon-status" role="alert">
							Could not load icons. <button type="button" class="era-btn-sm" onclick={loadCatalog}>
								Retry
							</button>
						</p>
					{:else if !results.length}<p class="icon-status" role="status">No matching icons</p>{/if}
					<div
						id={resultsId}
						class="icon-list"
						role="listbox"
						aria-label="Icons"
						style:height={rowCount * rowHeight + 'px'}
					>
						<div class="icon-grid" role="presentation" style:top={firstRow * rowHeight + 'px'}>
							{#each visibleResults as { id, name, label }, offset (id)}
								{@const index = firstIndex + offset}
								<button
									type="button"
									class="icon-option"
									class:current={name === selectedName}
									id={optionId(index)}
									role="option"
									aria-selected={index === activeIndex}
									aria-posinset={index + 1}
									aria-setsize={results.length}
									tabindex="-1"
									title={label}
									onpointerenter={() => (activeIndex = index)}
									onclick={() => choose(id)}
								>
									<EraIcon icon={id} size={21} />
									<span>{label}</span>
								</button>
							{/each}
						</div>
					</div>
				</div>
			</div>
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>

<style>
	:global(.era-icon-trigger) {
		display: inline-flex;
		align-items: center;
		justify-self: start;
		gap: 7px;
	}
	:global(.day-icon-trigger) {
		border: 1px solid var(--line);
		background: var(--paper);
	}
	:global(.day-icon-trigger .lucide-image-plus) {
		color: var(--muted);
	}
	.current-icon {
		color: var(--muted);
	}
	:global(.era-icon-overlay) {
		position: fixed;
		inset: 0;
		z-index: 30;
		background: rgb(0 0 0 / 25%);
	}
	:global(.era-icon-dialog) {
		position: fixed;
		inset: 50% auto auto 50%;
		z-index: 31;
		width: min(560px, calc(100vw - 24px));
		max-height: calc(100dvh - 24px);
		transform: translate(-50%, -50%);
		padding: 12px;
		border: 1px solid var(--line);
		border-radius: 6px;
		background: var(--paper);
		color: var(--ink);
	}
	.picker header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 8px;
	}
	.picker-actions {
		display: flex;
		align-items: center;
		gap: 4px;
	}
	.picker :global(.picker-title) {
		font-size: 15px;
		font-weight: 650;
	}
	.search {
		position: relative;
		color: var(--muted);
	}
	.search :global(svg) {
		position: absolute;
		inset: 50% auto auto 9px;
		transform: translateY(-50%);
		pointer-events: none;
	}
	.icon-search {
		min-height: 36px;
		padding-inline-start: 34px;
		font-size: 16px;
	}
	.icon-results {
		height: min(408px, calc(100dvh - 136px));
		margin-top: 8px;
		overscroll-behavior: contain;
		overflow-y: auto;
		scrollbar-gutter: stable;
	}
	.icon-list {
		position: relative;
	}
	.icon-grid {
		position: absolute;
		inset-inline: 0;
		display: grid;
		grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
		grid-auto-rows: calc(var(--row-height) - 4px);
		gap: 4px;
	}
	.icon-option {
		display: grid;
		place-content: center;
		justify-items: center;
		gap: 4px;
		min-width: 0;
		padding: 4px;
		border: 1px solid transparent;
		border-radius: 4px;
		font-size: 11px;
		line-height: 1.15;
		text-align: center;
		cursor: pointer;
	}
	.icon-option span {
		display: -webkit-box;
		overflow: hidden;
		overflow-wrap: anywhere;
		-webkit-line-clamp: 2;
		-webkit-box-orient: vertical;
		line-clamp: 2;
	}
	.icon-option.current {
		border-color: var(--line);
	}
	.icon-option[aria-selected='true'] {
		border-color: var(--accent);
		background: var(--hover);
	}
	.icon-status {
		padding: 16px 8px;
		color: var(--muted);
		font-size: 13px;
	}
</style>
