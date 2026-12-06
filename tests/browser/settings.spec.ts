import { test, expect } from './fixtures';
import { emptyCalendar } from '../../src/lib/calendar-records';
import { addDays, eraToday } from '../../src/lib/calendar';
import { serializeDataExport } from '../../src/lib/data-export';
import { DEFAULT_TIMELINE_COLOR } from '../../src/lib/timeline-color';
import { gotoReady, seedData } from './api-helpers';

test('Grid and Eras use the saved color and tile styling across years', async ({ page, request }) => {
	const today = '2026-02-12';
	await page.clock.setFixedTime(new Date(today + 'T12:00:00Z'));
	const priorYear = '2025-12-31';
	const currentYear = '2026-01-01';
	const yesterday = addDays(today, -1);
	const tomorrow = addDays(today, 1);
	const square = (date: string) => page.locator('#day-' + date);
	const background = (date: string) =>
		square(date).evaluate((element) => getComputedStyle(element).backgroundColor);
	const expectTileStyles = async () => {
		await expect(square(yesterday)).not.toHaveCSS('border-top-color', 'rgba(0, 0, 0, 0)');
		await expect(square(yesterday)).toHaveCSS('box-shadow', /1px 1px 2px 0px inset/);
		await expect(square(today)).toHaveCSS('border-top-width', '1px');
		await expect(square(today)).toHaveCSS('box-shadow', /0px 1px 2px/);
		await expect(square(today)).toHaveCSS('scale', 'none');
		await expect(square(tomorrow)).not.toHaveCSS('border-top-color', 'rgba(0, 0, 0, 0)');
		await expect(square(tomorrow)).toHaveCSS('box-shadow', /0\.5px 0\.5px 1px 0px inset/);
	};

	await page.goto('/');
	await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
	const original = await background(priorYear);
	await expect(square(currentYear)).toHaveCSS('background-color', original);
	await expect(square(today)).toHaveCSS('background-color', original);
	await expectTileStyles();
	await expect(square(today)).toHaveCSS('outline-width', '2px');
	const tile = square(yesterday);
	await tile.scrollIntoViewIfNeeded();
	const pastDay = (await tile.boundingBox())!;
	await tile.evaluate((element) => {
		element.addEventListener('transitionrun', (event) => {
			if (event instanceof TransitionEvent && event.propertyName === 'box-shadow') {
				element.setAttribute(element.matches(':hover') ? 'data-press' : 'data-release', 'animated');
			}
		});
	});
	await tile.hover();
	await expect(tile).toHaveAttribute('data-press', 'animated');
	await expect(tile).toHaveCSS('transition-duration', /^0\.09s,/);
	await expect(tile).toHaveCSS('box-shadow', /0px 0\.5px 1px 0px,/);
	expect(await tile.boundingBox()).toEqual(pastDay);
	const gapX = pastDay.x + pastDay.width / 2;
	const gapY = pastDay.y + pastDay.height + 0.5;
	await page.mouse.move(gapX, gapY);
	await expect(tile).toHaveAttribute('data-release', 'animated');
	await tile.or(square(today)).evaluateAll((tiles) => {
		for (const tile of tiles) {
			tile.addEventListener('transitionrun', (event) => {
				if (event instanceof TransitionEvent && event.propertyName === 'outline-color') {
					tile.setAttribute('data-selection', 'animated');
				}
			});
		}
	});
	await page.mouse.click(gapX, gapY);
	await expect(tile).toHaveAttribute('aria-pressed', 'true');
	await expect(tile).toHaveAttribute('data-selection', 'animated');
	await expect(square(today)).toHaveAttribute('data-selection', 'animated');
	await expect(tile).toHaveCSS('outline-width', '2px');
	await expect(square(today)).toHaveCSS('outline-width', '0px');
	expect(await background(tomorrow)).not.toBe(await background(yesterday));

	await page.getByRole('tab', { name: 'Settings' }).click();
	const picker = page.getByLabel('Default grid color', { exact: true });
	const preview = page.getByRole('img', { name: 'Grid color preview' });
	const plainTile = preview.locator('.day-tile:not(.backdrop-tile)').first();
	const backdropTile = preview.locator('.backdrop-tile').first();
	await expect(picker).toHaveValue(DEFAULT_TIMELINE_COLOR);
	await expect(plainTile).toHaveCSS('background-color', original);
	const backdropColor = await backdropTile.evaluate((tile) => getComputedStyle(tile).backgroundColor);
	await picker.evaluate((input: HTMLInputElement) => {
		input.value = '#406c99';
		input.dispatchEvent(new Event('input', { bubbles: true }));
	});
	await expect(plainTile).not.toHaveCSS('background-color', original);
	await expect(backdropTile).toHaveCSS('background-color', backdropColor);
	expect((await (await request.get('/api/data')).json()).timelineColor).toBe(DEFAULT_TIMELINE_COLOR);
	await picker.dispatchEvent('change');
	await expect
		.poll(async () => (await (await request.get('/api/data')).json()).timelineColor)
		.toBe('#406c99');
	await page.reload();
	await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
	await expect(picker).toHaveValue('#406c99');
	await page.getByRole('tab', { name: 'Grid', exact: true }).click();
	await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
	const updated = await background(priorYear);
	expect(updated).not.toBe(original);
	await expect(square(currentYear)).toHaveCSS('background-color', updated);
	await page.getByRole('tab', { name: 'Eras', exact: true }).click();
	await expect(square(priorYear)).toHaveCSS('background-color', updated);
	await expect(square(currentYear)).toHaveCSS('background-color', updated);
	await expect(square(today)).toHaveCSS('background-color', updated);
	await expectTileStyles();

	await page.getByRole('tab', { name: 'Settings' }).click();
	await page.getByRole('button', { name: 'Reset grid color' }).click();
	await expect(picker).toHaveValue(DEFAULT_TIMELINE_COLOR);
	await expect(plainTile).toHaveCSS('background-color', original);
	await expect
		.poll(async () => (await (await request.get('/api/data')).json()).timelineColor)
		.toBe(DEFAULT_TIMELINE_COLOR);
});

test('Settings previews an import and merges only the supplied daily values', async ({
	page,
	request
}) => {
	const day = eraToday();
	const widgets = `/api/days/${day}/widgets`;
	expect((await request.put(`${widgets}/steps/automated`, { data: { value: 100 } })).ok()).toBe(
		true
	);
	expect(
		(await request.put(`${widgets}/phone/automated`, { data: { durationMinutes: 120 } })).ok()
	).toBe(true);
	await page.goto('/settings');
	await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
	const settings = page.getByRole('tabpanel', { name: 'Settings', exact: true });
	await expect(settings.getByRole('heading', { level: 2 })).toHaveText(['Customization', 'Data']);
	await expect(settings.getByRole('region', { name: 'Customization' }).getByLabel('Default grid color')).toBeVisible();
	const dataSection = settings.getByRole('region', { name: 'Data', exact: true });
	const importButton = dataSection.getByRole('button', { name: 'Import data', exact: true });
	const exportButton = dataSection.getByRole('button', { name: 'Export data', exact: true });
	const title = page.getByRole('heading', { name: 'Era', exact: true });
	await expect(exportButton).toBeVisible();
	await expect(importButton).toBeVisible();
	await expect(title).toBeVisible();
	for (const width of [1280, 390]) {
		await page.setViewportSize({ width, height: 800 });
		expect((await exportButton.boundingBox())?.x).toBe((await title.boundingBox())?.x);
		expect((await importButton.boundingBox())?.y).toBe((await exportButton.boundingBox())?.y);
	}
	const data = emptyCalendar();
	data.notes[day] = 'Restored from backup';
	data.automated[day] = { steps: 300 };

	async function chooseFile(contents: string) {
		const [chooser] = await Promise.all([page.waitForEvent('filechooser'), importButton.click()]);
		await chooser.setFiles({
			name: 'era-backup.json',
			mimeType: 'application/json',
			buffer: Buffer.from(contents)
		});
	}

	await chooseFile('invalid JSON');
	await expect(settings.getByRole('alert')).toContainText('not valid JSON');
	await chooseFile(serializeDataExport(data));
	const summary = settings.getByRole('group', { name: 'Import summary' });
	await expect(summary).toContainText(
		'Import data for 1 day. Existing values will be overwritten on 1 day.'
	);
	await summary.getByRole('button', { name: 'Cancel' }).click();
	await expect(summary).toHaveCount(0);
	expect((await (await request.get('/api/data')).json()).automated[day]).toEqual({
		steps: 100,
		phone: 120
	});
	await chooseFile(serializeDataExport(data));
	await summary.getByRole('button', { name: 'Confirm import' }).click();
	await expect(settings.getByRole('status')).toHaveText('Data imported.');
	expect((await (await request.get('/api/data')).json()).automated[day]).toEqual({
		steps: 300,
		phone: 120
	});
	await page.getByRole('tab', { name: 'Today', exact: true }).click();
	const today = page.getByRole('complementary', { name: 'Today', exact: true });
	await expect(today.getByRole('textbox', { name: 'Notes', exact: true })).toContainText(
		'Restored from backup'
	);
});

test('backdrop pattern and period compose in the preview and both timelines', async ({
	page,
	request
}) => {
	const today = '2026-02-12';
	await page.clock.setFixedTime(new Date(today + 'T12:00:00Z'));
	const backdropDays = [-2, -1, 0].map((offset) => addDays(today, offset));
	const bareDay = addDays(today, -3);
	await seedData(request, {
		...emptyCalendar(),
		backdrops: [{ id: 'home', name: 'Home', description: '', archived: false, palette: 'teal' }],
		backdropDays: Object.fromEntries(backdropDays.map((day) => [day, 'home']))
	});

	const colors = (dates: string[]) => Promise.all(dates.map((date) =>
		page.locator('#day-' + date).evaluate((element) => getComputedStyle(element).backgroundColor)
	));
	await gotoReady(page, '/');
	const original = await colors([...backdropDays, bareDay]);
	const mainTile = (await page.locator('#day-' + bareDay).boundingBox())!;
	expect(new Set(original.slice(0, 3)).size).toBeGreaterThan(1);

	await page.getByRole('tab', { name: 'Settings' }).click();
	const slider = page.getByRole('slider', { name: 'Backdrop color variation' });
	const pattern = page.getByRole('combobox', { name: 'Pattern', exact: true });
	const period = page.getByRole('combobox', { name: 'Color by' });
	const effect = page.getByRole('combobox', { name: 'Color effect' });
	await expect(slider).toHaveValue('0.5');
	await expect(pattern).toHaveValue('perlin');
	await expect(period).toHaveValue('day');
	await expect(effect).toHaveValue('saturation');
	const gridPreview = page.getByRole('img', { name: 'Grid color preview' });
	const preview = gridPreview.locator('.backdrop-tile');
	const plainTiles = gridPreview.locator('.day-tile:not(.backdrop-tile)');
	await expect(plainTiles.first()).toHaveCSS('background-color', original[3]);
	const desktopTile = (await preview.first().boundingBox())!;
	expect(desktopTile.width).toBe(mainTile.width);
	expect(desktopTile.height).toBe(mainTile.height);
	const { backdropColumns, rows } = await gridPreview.evaluate((grid) => {
		const styles = getComputedStyle(grid);
		return {
			backdropColumns: styles.gridTemplateColumns.split(' ').length - 2,
			rows: styles.gridTemplateRows.split(' ').length
		};
	});
	expect(backdropColumns).toBeGreaterThan(8);
	await expect(preview).toHaveCount(backdropColumns * rows);
	await expect(plainTiles).toHaveCount(2 * rows);
	const previewFrame = page.getByRole('region', { name: 'Customization' }).getByRole('figure');
	const picker = page.getByLabel('Default grid color', { exact: true });
	const desktop = (await previewFrame.boundingBox())!;
	const desktopOptions = (await effect.boundingBox())!;
	expect(desktop.y).toBeCloseTo((await picker.boundingBox())!.y, 0);
	expect(desktop.y + desktop.height).toBeCloseTo(desktopOptions.y + desktopOptions.height, 0);
	const band = (await gridPreview.locator('.preview-band').boundingBox())!;
	const lastBackdropTile = (await preview.last().boundingBox())!;
	expect(band.y + band.height).toBeGreaterThan(lastBackdropTile.y + lastBackdropTile.height);
	const viewport = page.viewportSize()!;
	await page.setViewportSize({ width: 390, height: viewport.height });
	const mobile = (await previewFrame.boundingBox())!;
	const mobileOptions = (await effect.boundingBox())!;
	expect(mobile.y).toBeGreaterThan(mobileOptions.y + mobileOptions.height);
	expect(mobile.x + mobile.width).toBeLessThanOrEqual(390);
	const mobileTile = (await preview.first().boundingBox())!;
	expect(mobileTile.width).toBe(mainTile.width);
	expect(mobileTile.height).toBe(mainTile.height);
	await page.setViewportSize(viewport);
	await expect(preview).toHaveCount(backdropColumns * rows);
	const previewColors = () => preview.evaluateAll((cells) =>
		cells.map((cell) => getComputedStyle(cell).backgroundColor)
	);
	expect(new Set(await previewColors()).size).toBeGreaterThan(1);
	await slider.evaluate((input: HTMLInputElement) => {
		input.value = '0';
		input.dispatchEvent(new Event('input', { bubbles: true }));
	});
	await expect.poll(async () => new Set(await previewColors()).size).toBe(1);
	await expect(plainTiles.first()).toHaveCSS('background-color', original[3]);
	const savedVariation = async () => (await (await request.get('/api/data')).json()).backdropColor.variation;
	expect(await savedVariation()).toBe(0.5);
	await pattern.selectOption('random');
	await effect.selectOption('lightness');
	await slider.press('End');
	await expect.poll(savedVariation).toBe(1);
	const randomPreview = await previewColors();
	await period.selectOption('week');
	await expect.poll(previewColors).not.toEqual(randomPreview);
	const weeklyPreview = await previewColors();
	const firstWeekRow = weeklyPreview.slice(0, backdropColumns);
	expect(new Set(firstWeekRow).size).toBeGreaterThan(1);
	for (let row = 1; row < rows; row++) {
		expect(weeklyPreview.slice(row * backdropColumns, (row + 1) * backdropColumns)).toEqual(
			firstWeekRow
		);
	}
	const expectPeriodPairs = (colors: string[]) => {
		const row = colors.slice(0, backdropColumns - (backdropColumns % 2));
		expect(row.filter((_, index) => index % 2 === 0)).toEqual(
			row.filter((_, index) => index % 2 === 1)
		);
		expect(new Set(row).size).toBeGreaterThan(1);
	};
	let previousPreview = weeklyPreview;
	for (const choice of ['month', 'year']) {
		await period.selectOption(choice);
		await expect.poll(previewColors).not.toEqual(previousPreview);
		previousPreview = await previewColors();
		expectPeriodPairs(previousPreview);
	}
	await expect(pattern).toHaveValue('random');
	await expect.poll(async () => (await (await request.get('/api/data')).json()).backdropColor.period)
		.toBe('year');
	await pattern.selectOption('perlin');
	await expect(period).toHaveValue('year');
	await expect.poll(previewColors).not.toEqual(previousPreview);
	expectPeriodPairs(await previewColors());
	await expect.poll(async () => (await (await request.get('/api/data')).json()).backdropColor.mode)
		.toBe('perlin');
	const lightnessPreview = await previewColors();
	await effect.selectOption('saturation');
	await expect.poll(previewColors).not.toEqual(lightnessPreview);
	const saturationPreview = await previewColors();
	expect(new Set(saturationPreview).size).toBeGreaterThan(1);
	expect(saturationPreview).not.toContain('rgba(0, 0, 0, 0)');
	await effect.selectOption('hue');
	await expect.poll(previewColors).not.toEqual(saturationPreview);
	const huePreview = await previewColors();
	expect(new Set(huePreview).size).toBeGreaterThan(1);
	expect(huePreview).not.toContain('rgba(0, 0, 0, 0)');
	await expect.poll(async () => (await (await request.get('/api/data')).json()).backdropColor.effect)
		.toBe('hue');
	await page.reload();
	await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
	await expect(slider).toHaveValue('1');
	await expect(pattern).toHaveValue('perlin');
	await expect(period).toHaveValue('year');
	await expect(effect).toHaveValue('hue');
	expect(await previewColors()).toEqual(huePreview);

	await page.getByRole('tab', { name: 'Eras', exact: true }).click();
	const grouped = await colors([...backdropDays, bareDay]);
	expect(grouped.slice(0, 3)).toEqual(Array(3).fill(grouped[0]));
	expect(grouped[3]).toBe(original[3]);
	await page.getByRole('tab', { name: 'Grid', exact: true }).click();
	expect(await colors([...backdropDays, bareDay])).toEqual(grouped);
	await page.getByRole('tab', { name: 'Settings' }).click();
	await period.selectOption('day');
	await expect(pattern).toHaveValue('perlin');
	await page.getByRole('tab', { name: 'Eras', exact: true }).click();
	const varied = await colors([...backdropDays, bareDay]);
	expect(new Set(varied.slice(0, 3)).size).toBeGreaterThan(1);
	expect(varied[3]).toBe(original[3]);
	await page.getByRole('tab', { name: 'Grid', exact: true }).click();
	expect(await colors([...backdropDays, bareDay])).toEqual(varied);

	await page.getByRole('tab', { name: 'Settings' }).click();
	await slider.press('Home');
	await expect.poll(savedVariation).toBe(0);
	await page.getByRole('tab', { name: 'Grid', exact: true }).click();
	const uniform = await colors([...backdropDays, bareDay]);
	expect(new Set(uniform.slice(0, 3)).size).toBe(1);
	expect(uniform[3]).toBe(original[3]);
});
