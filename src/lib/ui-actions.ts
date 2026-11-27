export type DismissReason = 'escape' | 'pointer' | 'blur';

type DismissOptions = {
	open: boolean;
	blur?: boolean;
	targets?: () => (Node | null | undefined)[];
	ondismiss: (reason: DismissReason) => void;
};

export function dismissible(node: HTMLElement, options: DismissOptions) {
	let current = options;
	const inside = (target: EventTarget | null) =>
		target instanceof Node &&
		(current.targets ? current.targets().some((el) => el?.contains(target)) : node.contains(target));
	const onPointerDown = (event: PointerEvent) => {
		if (current.open && !inside(event.target)) current.ondismiss('pointer');
	};
	const onKeyDown = (event: KeyboardEvent) => {
		if (current.open && event.key === 'Escape') {
			event.preventDefault();
			current.ondismiss('escape');
		}
	};
	const onFocusOut = (event: FocusEvent) => {
		if (current.open && current.blur && !inside(event.relatedTarget)) current.ondismiss('blur');
	};
	const sync = (open: boolean) => {
		if (open) {
			document.addEventListener('pointerdown', onPointerDown, true);
			window.addEventListener('keydown', onKeyDown);
		} else {
			document.removeEventListener('pointerdown', onPointerDown, true);
			window.removeEventListener('keydown', onKeyDown);
		}
	};
	node.addEventListener('focusout', onFocusOut);
	sync(current.open);
	return {
		update(next: DismissOptions) {
			if (next.open !== current.open) sync(next.open);
			current = next;
		},
		destroy() {
			sync(false);
			node.removeEventListener('focusout', onFocusOut);
		}
	};
}
