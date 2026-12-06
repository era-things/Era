<script lang="ts">
	let {
		viewport,
		visible,
		onjump
	}: { viewport?: HTMLDivElement; visible: boolean; onjump?: () => void } = $props();
	let position = $state(0);
	let maximum = $state(0);
	let visiblePercent = $state(100);

	$effect(() => {
		const panel = viewport;
		const timeline = panel?.firstElementChild;
		if (!panel || !timeline) return;

		const updatePosition = () => {
			position = panel.scrollLeft;
		};

		const updateSize = () => {
			const { clientWidth, scrollWidth } = panel;
			maximum = scrollWidth - clientWidth;
			visiblePercent = scrollWidth ? (100 * clientWidth) / scrollWidth : 100;
			updatePosition();
		};
		updateSize();

		let frame = 0;
		const observer = new ResizeObserver(() => {
			// Showing or hiding the scrollbar changes the workspace height.
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(updateSize);
		});
		observer.observe(panel);
		observer.observe(timeline);
		panel.addEventListener('scroll', updatePosition);
		return () => {
			cancelAnimationFrame(frame);
			observer.disconnect();
			panel.removeEventListener('scroll', updatePosition);
		};
	});

	function scrollTo(left: number) {
		if (!viewport) return;
		viewport.scrollLeft = left;
		position = viewport.scrollLeft;
		onjump?.();
	}

	function handleKey(event: KeyboardEvent) {
		if (!viewport) return;
		const { scrollLeft, clientWidth } = viewport;
		switch (event.key) {
			case 'ArrowLeft':
			case 'ArrowDown':
				scrollTo(scrollLeft - 40);
				break;
			case 'ArrowRight':
			case 'ArrowUp':
				scrollTo(scrollLeft + 40);
				break;
			case 'PageUp':
				scrollTo(scrollLeft + clientWidth);
				break;
			case 'PageDown':
				scrollTo(scrollLeft - clientWidth);
				break;
			default:
				return;
		}
		event.preventDefault();
	}
</script>

<input
	type="range"
	aria-label="Scroll timeline horizontally"
	aria-controls="timeline-panel"
	min="0"
	max={maximum}
	value={Math.min(position, maximum)}
	style:--visible-percent={visiblePercent + '%'}
	style:visibility={visible ? 'visible' : 'hidden'}
	hidden={maximum <= 0}
	oninput={(event) => scrollTo(event.currentTarget.valueAsNumber)}
	onkeydown={handleKey}
/>

<style>
	input {
		--thumb-width: max(24px, var(--visible-percent));
		--thumb-color: #858585;
		--track-color: #e9e9e9;
		--active-color: #626262;
		appearance: none;
		justify-self: stretch;
		min-width: 0;
		height: 24px;
		margin-inline: var(--era-grid-margin);
		border-radius: 4px;
		background: linear-gradient(var(--track-color), var(--track-color)) center / 100% 2px no-repeat;
		cursor: pointer;
	}
	input::-webkit-slider-thumb {
		appearance: none;
		width: var(--thumb-width);
		height: 4px;
		border-radius: 4px;
		background: var(--thumb-color);
		cursor: grab;
	}
	input::-moz-range-thumb {
		width: var(--thumb-width);
		height: 4px;
		border: 0;
		border-radius: 4px;
		background: var(--thumb-color);
		cursor: grab;
	}
	input:is(:hover, :focus-visible, :active) {
		--thumb-color: var(--active-color);
	}
	input:active::-webkit-slider-thumb {
		cursor: grabbing;
	}
	input:active::-moz-range-thumb {
		cursor: grabbing;
	}
	input:focus-visible {
		outline: 2px solid var(--active-color);
		outline-offset: -2px;
	}
	@media (forced-colors: active) {
		input {
			--thumb-color: ButtonText;
			--track-color: GrayText;
			--active-color: Highlight;
			forced-color-adjust: none;
		}
	}
</style>
