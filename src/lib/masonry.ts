/** Keep CSS grid masonry row spans synchronized with each child card's height. */
export function masonry(node: HTMLElement, onReady?: () => void) {
	const update = (card: HTMLElement) => {
		card.style.setProperty('--card-rows', String(Math.ceil(card.getBoundingClientRect().height + 12)));
	};
	const observer = new ResizeObserver((entries) => {
		for (const entry of entries) update(entry.target as HTMLElement);
	});
	const observed = new Set<Element>();
	const sync = () => {
		for (const card of observed) {
			if (card.parentElement !== node) {
				observer.unobserve(card);
				observed.delete(card);
			}
		}
		for (const card of node.children) {
			if (!observed.has(card)) {
				update(card as HTMLElement);
				observer.observe(card);
				observed.add(card);
			}
		}
	};
	const mutations = new MutationObserver(sync);
	mutations.observe(node, { childList: true });
	sync();
	onReady?.();
	return {
		destroy: () => {
			observer.disconnect();
			mutations.disconnect();
		}
	};
}
