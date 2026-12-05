import { expect, test } from 'bun:test';
import { eraGantt } from '../src/lib/era-gantt';
import type { Era } from '../src/lib/eras';
import { timelineLayout, timelineRange } from '../src/lib/timeline-grid';

test('Gantt locates each era bar and skips eras without plotted dates', () => {
	const layout = timelineLayout(timelineRange(2026), true, 24, 0);
	const eras: Era[] = [
		{ id: 'old', name: 'Old', description: '', archived: true, linkedValue: 'none' },
		{ id: 'empty', name: 'Empty', description: '', archived: false, linkedValue: 'none' },
		{ id: 'recent', name: 'Recent', description: '', archived: false, linkedValue: 'none' },
		{
			id: 'active',
			name: 'Active',
			description: '',
			archived: false,
			linkedValue: 'none',
			autoMarkedThrough: '2026-01-08'
		}
	];
	const rows = eraGantt(
		eras,
		{
			old: { earliest: '2026-01-03', latest: '2026-01-06', stats: undefined, count: 2 },
			recent: { earliest: '2026-01-05', latest: '2026-01-09', stats: undefined, count: 2 }
		},
		'2026-01-12',
		layout
	);

	expect(rows.map(({ era }) => era.id)).toEqual(['active', 'recent', 'old']);
	expect(rows[0]).toMatchObject({ first: '2026-01-08', last: '2026-01-12', active: true });
	const monday = layout.cellAt(layout.indexOf('2026-01-05')).column * layout.pitch;
	expect(rows[0].bar.left).toBeCloseTo(monday + (3 * layout.cell) / 7);
	expect(rows[1].bar.left).toBeCloseTo(monday);
	expect(rows[1].bar.width).toBeCloseTo((5 * layout.cell) / 7);
});

test('Gantt rows sort ended eras by end date and active eras by most recent start', () => {
	const today = '2026-01-12';
	const olderActive = {
		id: 'older-active',
		name: 'Older active',
		description: '',
		archived: false,
		linkedValue: 'none',
		autoMarkedThrough: today
	} satisfies Era;
	const rows = eraGantt(
		[
			olderActive,
			{ ...olderActive, id: 'later-active', name: 'Later active' },
			{ id: 'earlier-end', name: 'Earlier end', description: '', archived: true, linkedValue: 'none' },
			{ id: 'later-end', name: 'Later end', description: '', archived: true, linkedValue: 'none' }
		],
		{
			'older-active': { earliest: '2026-01-01', latest: today, stats: undefined, count: 2 },
			'later-active': { earliest: '2026-01-08', latest: '2026-01-11', stats: undefined, count: 2 },
			'earlier-end': { earliest: '2026-01-03', latest: '2026-01-09', stats: undefined, count: 2 },
			'later-end': { earliest: '2026-01-02', latest: '2026-01-10', stats: undefined, count: 2 }
		},
		today,
		timelineLayout(timelineRange(2026), true, 24, 0)
	);

	expect(rows.map(({ era }) => era.id)).toEqual([
		'later-active',
		'older-active',
		'later-end',
		'earlier-end'
	]);
});

test('the last Sunday in a clipped calendar range retains a bar at the smallest zoom', () => {
	const first = '2026-01-05';
	const last = '2026-01-11';
	const layout = timelineLayout({ first, last, count: 7, days: [] }, true, 12, 0);
	const era: Era = {
		id: 'trip',
		name: 'Trip',
		description: '',
		archived: false,
		linkedValue: 'none'
	};
	const [row] = eraGantt(
		[era],
		{ trip: { earliest: last, latest: '2026-01-15', stats: undefined, count: 2 } },
		last,
		layout
	);
	expect(row.bar.left).toBeCloseTo((6 * layout.cell) / 7);
	expect(row.bar.width).toBeCloseTo(layout.cell / 7);
});
