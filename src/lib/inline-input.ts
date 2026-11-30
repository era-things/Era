/** Handles Escape-to-revert and Enter-to-commit (blur) on inline inputs. */
export function handleInlineKeydown(event: KeyboardEvent, revertValue?: string | number) {
	const input = event.currentTarget as HTMLInputElement;
	if (event.key === 'Escape' && revertValue !== undefined) {
		input.value = String(revertValue);
	} else if (event.key !== 'Enter') {
		return;
	}
	if (revertValue !== undefined) event.preventDefault();
	input.blur();
}

/** Clears custom validity on input, selects on focus, and blurs on Enter. */
export const inlineCommitHandlers = {
	oninput(event: Event) {
		(event.currentTarget as HTMLInputElement).setCustomValidity('');
	},
	onfocus(event: FocusEvent) {
		(event.currentTarget as HTMLInputElement).select();
	},
	onkeydown(event: KeyboardEvent) {
		handleInlineKeydown(event);
	}
} as const;
