import { expect, test } from 'bun:test';
import { mutateWidgetValue } from '../src/lib/calendar-mutations';
import { createCalendarSync } from '../src/lib/calendar-sync';
import { emptyCalendar } from '../src/lib/calendar-records';
import type { CalendarData } from '../src/lib/data-export';

function deferred<T>() {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((done) => {
		resolve = done;
	});
	return { promise, resolve };
}
const ok = () => Response.json({});
const day = '2026-11-17';
const view = (data: CalendarData) => ({
	base: { data: emptyCalendar(), eraSummaries: {}, backdropSummaries: {} },
	days: data
});
const snapshot = (data = emptyCalendar()) => ({
	...view(data),
	scope: { days: [] },
	revision: '"1"',
	baseRevision: '"base"'
});

test('edits are optimistic and sent in order; export waits for all writes', async () => {
	const initial = emptyCalendar();
	const latest = { ...initial, notes: { [day]: 'Second' } };
	const first = deferred<Response>();
	const calls: { url: string; body?: BodyInit | null }[] = [];
	const sync = createCalendarSync(
		snapshot(initial),
		() => {},
		async (url, init) => {
			calls.push({ url, body: init?.body });
			if (calls.length === 1) return first.promise;
			return url === '/api/data' ? Response.json(latest) : ok();
		}
	);
	sync.mutate((d) => mutateWidgetValue(d, day, 'note', 'First'));
	sync.mutate((d) => mutateWidgetValue(d, day, 'note', 'Intermediate'));
	sync.mutate((d) => mutateWidgetValue(d, day, 'note', 'Second'));
	expect(sync.state.data).toEqual(latest);
	expect(calls).toHaveLength(1);
	expect(sync.hasPendingEdits).toBe(true);
	const exported = sync.readExport();
	first.resolve(ok());
	expect(await exported).toEqual(latest);
	expect(calls.map(({ url }) => url)).toEqual([
		`/api/days/${day}/widgets/note`,
		`/api/days/${day}/widgets/note`,
		'/api/data'
	]);
	expect(calls.slice(0, 2).map(({ body }) => JSON.parse(String(body)).text)).toEqual([
		'First',
		'Second'
	]);
	expect(sync.hasPendingEdits).toBe(false);
});

test('network and server failures retain edits for retry and prevent an incomplete export', async () => {
	let writes = 0;
	const sync = createCalendarSync(
		snapshot(),
		() => {},
		async (url) => {
			if (url === '/api/data') return Response.json(sync.state.data);
			writes++;
			if (writes === 1) throw new TypeError('Network unavailable');
			if (writes === 2)
				return Response.json({ error: { message: 'Database unavailable' } }, { status: 503 });
			return ok();
		}
	);
	sync.mutate((d) => mutateWidgetValue(d, day, 'note', 'Keep this edit'));
	await sync.flush();
	expect(sync.state.retryable).toBe(true);
	expect(sync.state.error).toBe('Changes are waiting to be saved.');
	expect(sync.hasPendingEdits).toBe(true);
	await expect(sync.readExport()).rejects.toThrow('Unsaved edits');
	expect(sync.state.error).toBe('Database unavailable');
	await sync.flush();
	expect(writes).toBe(3);
	expect(sync.state.error).toBe('');
	expect(sync.state.retryable).toBe(false);
	expect(sync.hasPendingEdits).toBe(false);
	expect((await sync.readExport()).notes[day]).toBe('Keep this edit');
});

test('rejected edits refresh authoritative state and do not block later writes', async () => {
	const server = emptyCalendar();
	let reject = true;
	const sync = createCalendarSync(
		snapshot(server),
		() => {},
		async (url, init) => {
			if (url === '/api/calendar') {
				expect(new Headers(init?.headers).has('if-none-match')).toBe(false);
				return Response.json(view(server));
			}
			return reject
				? Response.json({ error: { message: 'Widget archived' } }, { status: 409 })
				: ok();
		}
	);
	sync.mutate((d) => mutateWidgetValue(d, day, 'note', 'Rejected'));
	await sync.flush();
	expect(sync.state.data).toEqual(server);
	expect(sync.state.error).toBe('Widget archived');
	expect(sync.state.retryable).toBe(false);
	expect(sync.hasPendingEdits).toBe(false);
	sync.dismiss();
	expect(sync.state.error).toBe('');
	reject = false;
	sync.mutate((d) => mutateWidgetValue(d, day, 'note', 'Accepted'));
	await sync.flush();
	expect(sync.state.data.notes[day]).toBe('Accepted');
	expect(sync.hasPendingEdits).toBe(false);
});

test('a stale refresh cannot overwrite an edit even after that edit has saved', async () => {
	const initial = emptyCalendar();
	const latest = { ...initial, notes: { [day]: 'Newer edit' }, dayIcons: { [day]: 'Star' } };
	const stale = deferred<Response>();
	let reads = 0;
	const sync = createCalendarSync(
		snapshot(initial),
		() => {},
		async (url) => {
			if (url === '/api/calendar') {
				reads++;
				return reads === 1 ? stale.promise : Response.json(view(latest));
			}
			return ok();
		}
	);
	const refreshing = sync.refresh();
	sync.mutate((d) => mutateWidgetValue(d, day, 'note', 'Newer edit'));
	const notified = sync.refresh();
	expect(reads).toBe(1);
	await notified;
	await sync.flush();
	stale.resolve(Response.json(view(initial)));
	await refreshing;
	expect(reads).toBe(2);
	expect(sync.state.data).toEqual(latest);
});

test('an edit arriving during rejection recovery is drained before export', async () => {
	const initial = emptyCalendar();
	const recovering = deferred<void>();
	const stale = deferred<Response>();
	let writes = 0;
	let reads = 0;
	const latest = { ...initial, notes: { [day]: 'Later edit' } };
	const sync = createCalendarSync(
		snapshot(initial),
		() => {},
		async (url) => {
			if (url === '/api/data') return Response.json(latest);
			if (url === '/api/calendar') {
				reads++;
				if (reads === 1) {
					recovering.resolve();
					return stale.promise;
				}
				return Response.json(view(latest));
			}
			writes++;
			return writes === 1 ? new Response(null, { status: 400 }) : ok();
		}
	);
	sync.mutate((d) => mutateWidgetValue(d, day, 'note', 'Rejected'));
	await recovering.promise;
	sync.mutate((d) => mutateWidgetValue(d, day, 'note', 'Later edit'));
	const exporting = sync.readExport();
	stale.resolve(Response.json(view(initial)));
	expect(await exporting).toEqual(latest);
	expect(writes).toBe(2);
	expect(sync.state.data).toEqual(latest);
	expect(sync.hasPendingEdits).toBe(false);
});

test('only the newest overlapping refresh is applied', async () => {
	const older = deferred<Response>();
	const newer = deferred<Response>();
	let reads = 0;
	const sync = createCalendarSync(
		snapshot(),
		() => {},
		async () => (++reads === 1 ? older.promise : newer.promise)
	);
	const first = sync.refresh();
	const second = sync.refresh();
	newer.resolve(Response.json(view({ ...emptyCalendar(), notes: { [day]: 'Newest' } })));
	await second;
	older.resolve(Response.json(view(emptyCalendar())));
	await first;
	expect(sync.state.data.notes[day]).toBe('Newest');
});

test('day windows replace details and reuse the current decade', async () => {
	const initial = {
		...snapshot({ ...emptyCalendar(), notes: { '2026-11-10': 'Old window' } }),
		scope: { days: ['2026-11-10'], timeline: ['2021-01-01', '2030-12-31'] as const }
	};
	initial.base.data.dayIcons['2026-11-15'] = 'Star';
	const previous = deferred<Response>();
	const next = deferred<Response>();
	const calls: { url: string; tag: string | null; base: string | null }[] = [];
	const sync = createCalendarSync(
		initial,
		() => {},
		async (url, init) => {
			const headers = new Headers(init?.headers);
			calls.push({
				url,
				tag: headers.get('if-none-match'),
				base: headers.get('x-era-calendar-base')
			});
			return calls.length === 1 ? previous.promise : next.promise;
		}
	);
	const initialData = sync.state.data;
	const refreshing = sync.refresh();
	previous.resolve(new Response(null, { status: 304 }));
	await refreshing;
	expect(sync.state.data).toBe(initialData);
	sync.setScope({ ...initial.scope, days: [day] });
	const days = { ...emptyCalendar(), notes: { [day]: 'Scoped note' } };
	next.resolve(Response.json({ days }, { headers: { 'x-era-revision': '"1"' } }));
	await new Promise((resolve) => setTimeout(resolve, 0));
	expect(sync.state.scope.days).toEqual([day]);
	expect(sync.state.data.notes).toEqual(days.notes);
	expect(sync.state.data.dayIcons).toBe(initialData.dayIcons);
	expect(calls).toEqual([
		{
			url: '/api/calendar?days=2026-11-10&timeline=2021-01-01%2C2030-12-31',
			tag: '"1:2026-11-10:2021-01-01,2030-12-31"',
			base: '"base"'
		},
		{
			url: '/api/calendar?days=' + day + '&timeline=2021-01-01%2C2030-12-31',
			tag: null,
			base: '"base"'
		}
	]);
});

test('returning from Today validates and reuses the previous timeline base', async () => {
	const initial = {
		...snapshot(),
		scope: { days: [day], timeline: ['2021-01-01', '2030-12-31'] as const }
	};
	initial.base.data.dayIcons[day] = 'Star';
	const otherScope = { days: [day] };
	const sync = createCalendarSync(
		initial,
		() => {},
		async (url, init) => {
			const headers = new Headers(init?.headers);
			if (url.includes('timeline=')) {
				expect(headers.get('x-era-calendar-base')).toBe(initial.baseRevision);
				return Response.json({ days: emptyCalendar() });
			}
			expect(headers.has('x-era-calendar-base')).toBe(false);
			return Response.json(view(emptyCalendar()), {
				headers: { 'x-era-calendar-base': '"globals"' }
			});
		}
	);
	sync.setScope(otherScope);
	await new Promise((resolve) => setTimeout(resolve, 0));
	expect(sync.state.scope).toEqual(otherScope);
	expect(sync.state.data.dayIcons).toEqual({});
	sync.setScope(initial.scope);
	await new Promise((resolve) => setTimeout(resolve, 0));
	expect(sync.state.scope).toEqual(initial.scope);
	expect(sync.state.data.dayIcons).toBe(initial.base.data.dayIcons);
});
