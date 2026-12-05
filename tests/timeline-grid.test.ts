import assert from 'node:assert/strict';
import { test } from 'node:test';
import { limitTimelineRange, timelineLayout, timelineRange } from '../src/lib/timeline-grid.ts';

test('timelineRange precomputes continuous day keys across leap years', () => {
	const range = timelineRange(2020);
	assert.equal(range.first, '2020-01-01');
	assert.equal(range.last, '2029-12-31');
	assert.equal(range.days.length, range.count);
	assert.equal(range.days[0], '2020-01-01');
	assert.equal(range.days[59], '2020-02-29');
	assert.equal(range.days.at(-1), '2029-12-31');

	const limited = limitTimelineRange(range, 100, '2025-06-15', '2025-06-15');
	assert.equal(limited.count, 100);
	assert.equal(limited.days.length, 100);
	assert.equal(limited.first, limited.days[0]);
	assert.equal(limited.last, limited.days.at(-1));
});

test('daily horizontal layout assigns consecutive dates to adjacent columns across months', () => {
	const range = limitTimelineRange(timelineRange(2020), 5, '2020-02-28', '2020-02-28');
	const layout = timelineLayout(range, true, 24, 0, 'day');
	assert.equal(layout.rows, 1);
	assert.equal(layout.cols, 5);
	assert.equal(layout.padding, 0);
	assert.deepEqual(layout.cellAt(layout.indexOf('2020-02-29')), { column: 3, row: 0 });
	assert.equal(layout.nearest(4 * layout.pitch + 12, 12), '2020-03-01');
});

test('timelineLayout window retains hysteresis buffer during small scrolls and shifts near the edge', () => {
	const range = timelineRange(2020);
	const layout = timelineLayout(range, false, 24, 30);
	const viewportSize = 720;
	const initial = layout.window(1500, viewportSize);

	// Scrolling within the overscan margin reuses the exact same window.
	const smallScroll = layout.window(1500 + layout.pitch, viewportSize, initial);
	assert.equal(smallScroll, initial);

	// Scrolling past the margin advances the window with generous overscan on both sides.
	const largeScroll = layout.window(1500 + layout.pitch * 6, viewportSize, initial);
	assert.notEqual(largeScroll, initial);
	assert.ok(largeScroll.start > initial.start);
	assert.ok(largeScroll.end > initial.end);

	// Every day inside the viewport is covered by the returned window.
	const visFirstGroup = Math.floor((1500 + layout.pitch * 6) / layout.pitch);
	const visLastGroup = Math.ceil((1500 + layout.pitch * 6 + viewportSize) / layout.pitch);
	assert.ok(largeScroll.firstGroup < visFirstGroup);
	assert.ok(largeScroll.lastGroup > visLastGroup);
});
