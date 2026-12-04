import { expect, test } from 'bun:test';
import { addDays } from '../src/lib/calendar';
import type { Location } from '../src/lib/locations';
import { TIMELINE_GAP, timelineLayout, timelineRange } from '../src/lib/timeline-grid';
import { timelineLocationBands } from '../src/lib/timeline-locations';

const locations: Location[] = [
	{ id: 'berlin', name: 'Berlin', description: '', archived: false, palette: 'blue' },
	{ id: 'tokyo', name: 'Tokyo', description: '', archived: false, palette: '#e11d48' }
];

test('location background paths pad outer grid edges to full gap width and bridge row seams', () => {
	const range = timelineRange(2026);
	const layout = timelineLayout(range, true, 24, 10);
	const monday = '2026-11-16';
	const nextMonday = addDays(monday, 7);
	const locationDays: Record<string, string> = {};
	for (let i = 0; i < 8; i++) locationDays[addDays(monday, i)] = 'berlin';
	locationDays[addDays(nextMonday, 1)] = 'tokyo';

	const start = layout.indexOf(monday);
	const col0 = layout.cellAt(start).column;
	const layers = timelineLocationBands(layout, locations, locationDays, nextMonday, start, start + 10);
	const berlin = layers.find((l) => l.key === 'berlin:p')!;
	const tokyo = layers.find((l) => l.key === 'tokyo:f')!;
	expect(berlin).toBeDefined();
	expect(tokyo).toBeDefined();
	expect(tokyo.fill).toContain('var(--paper)');
	// Mon spans row 0 (top outer edge = -TIMELINE_GAP) across col0..col0+1 (inner left/right = 1.5px).
	expect(berlin.path).toContain(
		`M${col0 * layout.pitch - TIMELINE_GAP / 2} ${-TIMELINE_GAP}h${24 * 2 + TIMELINE_GAP * 2}v${24 + TIMELINE_GAP + TIMELINE_GAP / 2}`
	);
});

test('vertical edge cells double outer edge padding to full gap width facing outer space', () => {
	const range = timelineRange(2026);
	const layout = timelineLayout(range, false, 24, 7);
	const locationDays = {
		'2026-01-01': 'berlin',
		'2026-01-02': 'berlin',
		'2026-01-08': 'berlin',
		'2026-01-09': 'berlin'
	};
	const layers = timelineLocationBands(layout, locations, locationDays, '2026-01-20', 0, 14);
	expect(layers).toHaveLength(1);
	const pad = TIMELINE_GAP / 2;
	const outerPad = TIMELINE_GAP;
	expect(layers[0].path).toBe(
		`M${-outerPad} ${-outerPad}h${outerPad + 24 * 2 + TIMELINE_GAP + pad}v${outerPad + layout.pitch + 24 + pad}h${-(outerPad + 24 * 2 + TIMELINE_GAP + pad)}Z`
	);
});
