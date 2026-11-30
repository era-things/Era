/** Read a string from localStorage, returning null when browser storage is unavailable. */
export function readStorage(key: string): string | null {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}

/** Write a string to localStorage, ignoring storage-unavailable errors. */
export function writeStorage(key: string, value: string): void {
	try {
		localStorage.setItem(key, value);
	} catch {
		/* Keep functioning when browser storage is unavailable. */
	}
}
