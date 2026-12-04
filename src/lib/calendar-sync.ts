import type { ApiRequest, MutationResult } from './calendar-mutations';
import {
	calendarScopeTag,
	calendarViewUrl,
	joinCalendarData,
	type CalendarScope,
	type CalendarSnapshot,
	type CalendarUpdate,
	type CalendarView
} from './calendar-view';
import type { BackupPreview, CalendarData } from './data-export';

export type SyncState = CalendarView & {
	scope: CalendarScope;
	revision: string | null;
	error: string;
	retryable: boolean;
	remoteRevision: number;
};
export type SyncRequest = (url: string, init?: RequestInit) => Promise<Response>;

export function createCalendarSync(
	initial: CalendarSnapshot,
	onchange: (state: SyncState) => void,
	request: SyncRequest = (...args) => fetch(...args)
) {
	const bases: Partial<Record<'timeline' | 'globals', { view: CalendarView; revision: string }>> = {
		[initial.scope.timeline ? 'timeline' : 'globals']: {
			view: initial.base,
			revision: initial.baseRevision
		}
	};
	let state: SyncState = {
		data: joinCalendarData(initial.base.data, initial.days),
		eraSummaries: initial.base.eraSummaries,
		locationSummaries: initial.base.locationSummaries,
		scope: initial.scope,
		revision: initial.revision,
		error: '',
		retryable: false,
		remoteRevision: 0
	};
	let desired = initial.scope;
	let desiredUrl = calendarViewUrl(desired);
	let loadedUrl = desiredUrl;
	let revision = initial.revision;
	let tag: string | null = calendarScopeTag(revision, initial.scope);
	const queue: ApiRequest[] = [];
	let inFlight: ApiRequest | undefined;
	let pending: Promise<void> | undefined;
	let importing = false;
	let generation = 0;
	let refreshNeeded = false;
	const publish = (patch: Partial<SyncState>) => {
		state = { ...state, ...patch };
		onchange(state);
	};

	async function refresh(remote = true, force = false) {
		refreshNeeded = true;
		if (queue.length || importing) return;
		const ticket = ++generation;
		const scope = desired;
		const url = desiredUrl;
		const section = scope.timeline ? 'timeline' : 'globals';
		const cached = bases[section];
		try {
			const headers = new Headers();
			if (!force && url === loadedUrl && tag) headers.set('if-none-match', tag);
			if (!force && cached) headers.set('x-era-calendar-base', cached.revision);
			const response = await request(url, { cache: 'no-store', headers });
			if (response.status === 304) {
				if (ticket === generation) refreshNeeded = false;
				return;
			}
			if (!response.ok) return;
			const update: CalendarUpdate = await response.json();
			if (ticket === generation) {
				const base = update.base ?? cached?.view;
				if (!base) return;
				refreshNeeded = false;
				loadedUrl = url;
				tag = response.headers.get('etag');
				revision = response.headers.get('x-era-revision') ?? '';
				if (update.base) {
					bases[section] = {
						view: update.base,
						revision: response.headers.get('x-era-calendar-base') ?? ''
					};
				}
				publish({
					data: joinCalendarData(base.data, update.days),
					eraSummaries: base.eraSummaries,
					locationSummaries: base.locationSummaries,
					scope,
					revision,
					remoteRevision: state.remoteRevision + Number(remote)
				});
			}
		} catch {
			/* Retry on the next notification or focus. */
		}
	}

	function setScope(scope: CalendarScope) {
		const url = calendarViewUrl(scope);
		if (url === desiredUrl) return;
		desired = scope;
		desiredUrl = url;
		generation++;
		if (url !== loadedUrl || refreshNeeded) void refresh(false);
	}

	async function send() {
		if (!queue.length) return;
		let rejected = '';
		try {
			while (queue.length) {
				const next = (inFlight = queue[0]);
				const body = next.body === undefined ? undefined : JSON.stringify(next.body);
				const response = await request(next.url, {
					method: next.method,
					headers: { 'content-type': 'application/json' },
					body,
					keepalive: (body?.length ?? 0) < 16000
				});
				if (!response.ok) {
					const payload = await response.json().catch(() => null);
					const message = payload?.error?.message ?? 'Could not save this change.';
					if (response.status >= 400 && response.status < 500) {
						queue.shift();
						rejected = message;
						continue;
					}
					throw new Error(message);
				}
				queue.shift();
			}
			publish({ error: rejected, retryable: false });
			if (rejected) {
				tag = null;
				await refresh(false, true);
			}
			else if (refreshNeeded) void refresh();
		} catch (error) {
			publish({
				retryable: true,
				error:
					error instanceof Error && !(error instanceof TypeError)
						? error.message
						: 'Changes are waiting to be saved.'
			});
		} finally {
			inFlight = undefined;
		}
	}

	function flush(): Promise<void> {
		return (pending ??= (async () => {
			do {
				await send();
			} while (queue.length && !state.retryable);
		})().finally(() => {
			pending = undefined;
		}));
	}

	function mutate(transform: (data: CalendarData) => MutationResult | undefined): boolean {
		if (importing) return false;
		const result = transform(state.data);
		if (!result) return false;
		if (result.requests.length) {
			generation++;
			for (const request of result.requests) {
				const last = queue.at(-1);
				if (
					request.replaceQueued &&
					last?.replaceQueued &&
					last !== inFlight &&
					last.url === request.url &&
					last.method === request.method
				)
					queue[queue.length - 1] = request;
				else queue.push(request);
			}
			publish({ data: result.data });
			void flush();
		}
		return true;
	}

	async function readExport(): Promise<CalendarData> {
		await flush();
		if (queue.length) throw new Error('Unsaved edits');
		const response = await request('/api/data', { cache: 'no-store' });
		if (!response.ok) throw new Error('Export unavailable');
		return response.json();
	}

	async function postBackup(url: string, body: string, preview?: BackupPreview) {
		await flush();
		if (queue.length) throw new Error('Save your pending edits before importing.');
		const response = await request(url, {
			method: 'POST',
			headers: {
				'content-type': 'application/json',
				...(preview ? { 'x-era-import-preview': JSON.stringify(preview) } : {})
			},
			body
		});
		if (response.ok || (preview && response.status === 409)) return response;
		const payload = await response.json().catch(() => null);
		throw new Error(payload?.error?.message ?? 'Could not import data. Try again.');
	}

	async function previewImport(body: string): Promise<BackupPreview> {
		const response = await postBackup('/api/data/import/preview', body);
		return response.json();
	}

	async function importBackup(
		body: string,
		preview: BackupPreview
	): Promise<BackupPreview | undefined> {
		if (importing) throw new Error('An import is already in progress.');
		importing = true;
		generation++;
		try {
			const response = await postBackup('/api/data/import', body, preview);
			if (response.status === 409) return (await response.json()).preview;
			await response.body?.cancel();
			tag = null;
			refreshNeeded = true;
			publish({ error: '', retryable: false });
		} finally {
			importing = false;
			if (refreshNeeded) await refresh(false);
		}
	}

	function connect() {
		const events = new EventSource('/api/events');
		const refreshRemote = () => void refresh();
		events.onmessage = ({ data }) => {
			if (desiredUrl !== loadedUrl || data !== revision) refreshRemote();
		};
		window.addEventListener('focus', refreshRemote);
		const warn = (event: BeforeUnloadEvent) => {
			if (queue.length) {
				event.preventDefault();
				event.returnValue = '';
			}
		};
		window.addEventListener('beforeunload', warn);
		return () => {
			events.close();
			refreshNeeded = false;
			generation++;
			window.removeEventListener('focus', refreshRemote);
			window.removeEventListener('beforeunload', warn);
		};
	}

	return {
		get state() {
			return state;
		},
		get hasPendingEdits() {
			return queue.length > 0;
		},
		mutate,
		setScope,
		get desiredScope() {
			return desired;
		},
		flush,
		refresh,
		readExport,
		previewImport,
		importBackup,
		dismiss: () => publish({ error: '' }),
		connect
	};
}
