import { expect, test } from 'bun:test';
import { addDays } from '../src/lib/calendar';
import type { Backdrop } from '../src/lib/backdrops';
import { TIMELINE_GAP, timelineLayout, timelineRange } from '../src/lib/timeline-grid';
import { timelineBackdropBands } from '../src/lib/timeline-backdrops';

const backdrops: Backdrop[] = [
	{ id: 'berlin', name: 'Berlin', description: '', archived: false, palette: 'blue' },
	{ id: 'tokyo', name: 'Tokyo', description: '', archived: false, palette: '#e11d48' }
];

test('backdrop contours trace rounded fills with one pixel between adjacent backdrops', () => {
	const range = timelineRange(2026);
	const layout = timelineLayout(range, true, 24, 10);
	const monday = '2026-11-16';
	const nextMonday = addDays(monday, 7);
	const backdropDays: Record<string, string> = {};
	for (let i = 0; i < 8; i++) backdropDays[addDays(monday, i)] = 'berlin';
	backdropDays[addDays(nextMonday, 1)] = 'tokyo';

	const start = layout.indexOf(monday);
	const col0 = layout.cellAt(start).column;
	const layers = timelineBackdropBands(layout, backdrops, backdropDays, nextMonday, start, start + 10);
	const berlin = layers.find((l) => l.key === 'berlin:p')!;
	const tokyo = layers.find((l) => l.key === 'tokyo:f')!;
	expect(berlin).toBeDefined();
	expect(tokyo).toBeDefined();
	expect(berlin.fill).toContain('78%, var(--paper)');
	expect(tokyo.fill).toContain('46%, var(--paper)');
	expect(berlin.path).toContain('Q');
	expect(berlin.path.endsWith('Z')).toBe(true);
	const outerPad = TIMELINE_GAP - 1;
	const pad = (TIMELINE_GAP - 1) / 2;
	const right = (col0 + 1) * layout.pitch + layout.cell + pad;
	const berlinBottom = layout.cell + pad;
	expect(berlin.path).toContain(`${(col0 * layout.pitch - pad + 5).toFixed(2)} ${(-outerPad).toFixed(2)}`);
	expect(berlin.path).toContain(`Q${right.toFixed(2)} ${berlinBottom.toFixed(2)} `);
	expect(tokyo.path).toContain(`Q${right.toFixed(2)} ${(berlinBottom + 1).toFixed(2)} `);
});

test('vertical backdrop territory merges interior 2x2 grid into single rounded perimeter contour', () => {
	const range = timelineRange(2026);
	const layout = timelineLayout(range, false, 24, 7);
	const backdropDays = {
		'2026-01-01': 'berlin',
		'2026-01-02': 'berlin',
		'2026-01-08': 'berlin',
		'2026-01-09': 'berlin'
	};
	const layers = timelineBackdropBands(layout, backdrops, backdropDays, '2026-01-20', 0, 14);
	expect(layers).toHaveLength(1);
	// Single outer rectangle of 4 rounded corners (4 Q curves, 1 Z terminator).
	expect(layers[0].path.match(/Q/g)).toHaveLength(4);
	expect(layers[0].path.match(/Z/g)).toHaveLength(1);
});
