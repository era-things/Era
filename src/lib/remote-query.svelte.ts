/** Manages a reactive, abortable remote request with retry and loading/error state. */
export function createRemoteQuery<T>(
	initial: T,
	load: (signal: AbortSignal) => Promise<T> | null,
	options?: { clearOnDisable?: boolean }
) {
	let data = $state.raw<T>(initial);
	let loading = $state(false);
	let error = $state(false);
	let retryTick = $state(0);

	$effect(() => {
		retryTick;
		const controller = new AbortController();
		const request = load(controller.signal);
		if (!request) {
			loading = false;
			error = false;
			if (options?.clearOnDisable) data = initial;
			return;
		}
		loading = true;
		error = false;
		void request
			.then((result) => {
				if (!controller.signal.aborted) data = result;
			})
			.catch(() => {
				if (!controller.signal.aborted) error = true;
			})
			.finally(() => {
				if (!controller.signal.aborted) loading = false;
			});
		return () => {
			controller.abort();
			if (options?.clearOnDisable) data = initial;
		};
	});

	return {
		get data() {
			return data;
		},
		get loading() {
			return loading;
		},
		get error() {
			return error;
		},
		retry() {
			retryTick++;
		}
	};
}
