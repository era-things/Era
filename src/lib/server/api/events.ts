import type { ApiContext } from './shared';

const encoder = new TextEncoder();
const heartbeat = encoder.encode(': keep-alive\n\n');
const headers = { 'content-type': 'text/event-stream', 'cache-control': 'no-store' };

export function revisionEvents(c: ApiContext) {
	if (c.req.method === 'HEAD') return c.body(null, 200, headers);

	const { signal } = c.req.raw;
	const store = c.get('store');
	let cleanup: (() => void) | undefined;
	const stream = new ReadableStream<Uint8Array>({
		start(controller) {
			if (signal.aborted) {
				controller.close();
				return;
			}
			const close = () => {
				cleanup?.();
				controller.close();
			};
			const sendRevision = () => {
				// Close lagging streams so EventSource can reconnect at the latest revision.
				if ((controller.desiredSize ?? 0) < 0) close();
				else controller.enqueue(encoder.encode(`data: ${store.revision()}\n\n`));
			};
			const unsubscribe = store.subscribe(sendRevision);
			const timer = setInterval(() => {
				if ((controller.desiredSize ?? 0) > 0) controller.enqueue(heartbeat);
			}, 15_000);
			cleanup = () => {
				unsubscribe();
				clearInterval(timer);
				signal.removeEventListener('abort', close);
				cleanup = undefined;
			};
			signal.addEventListener('abort', close, { once: true });
			sendRevision();
		},
		cancel() {
			cleanup?.();
		}
	});
	return c.body(stream, 200, headers);
}
