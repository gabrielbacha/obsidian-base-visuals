// Record the Bases Visuals demo clip from the made-up demo vault, in an isolated, hidden Obsidian.
//   npm run build
//   OBSIDIAN_EXECUTABLE=/Applications/Obsidian.app/Contents/MacOS/Obsidian npm run demo-clip
// (OBSIDIAN_ASAR=<path to obsidian-x.y.z.asar> runs a newer Obsidian than the installed app's own.)
// Writes tools/demo-clip/assets/clips/visuals.mp4 and visuals.json (the time of each shot).
// The HyperFrames project in tools/demo-clip places its captions at those marks.
import { launchObsidian } from './obsidian-harness.mjs';
import { DEMO_VAULT } from './demo-vault.mjs';
import { addOverlay, human, painted, pause, startScreencast } from './screencast.mjs';

const log = (...values) => process.stdout.write(values.join(' ') + '\n');

// CSS pixels of the window. The film shows it 1920 × 900 under a 180 px caption band,
// so Obsidian's text is 1.5 times its size; recorded at 1.5×, one frame pixel per film pixel.
// (At 2× the larger frames slow every DevTools call, and the pointer crawls.)
const WIDTH = 1280;
const HEIGHT = 600;
const SCALE = 1.5;
const OUT = 'tools/demo-clip/assets/clips/visuals.mp4';
const RECOLOR = { value: 'In progress', row: 'Website redesign', swatch: 'Wisteria' };
const RULE = { value: 'High', swatch: 'Pomegranate' };

const { page, close, errors } = await launchObsidian({ files: DEMO_VAULT });

/**
 * The drawn pointer glides to (x, y) inside the page, in one DevTools call, then the real mouse
 * moves there once. Driving every step with `page.mouse.move` waits on the hidden window's
 * renderer at each step and stretches a half-second move to two seconds.
 */
async function glide(you, x, y, ms = 420) {
	const from = { ...you.position };
	await page.evaluate(({ from, x, y, ms }) => new Promise((done) => {
		const begin = performance.now();
		const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
		const step = () => {
			const t = Math.min(1, (performance.now() - begin) / ms);
			const e = ease(t);
			// Sent to the window only: the drawn pointer follows it, nothing in the app sees it.
			window.dispatchEvent(new PointerEvent('pointermove', { clientX: from.x + (x - from.x) * e, clientY: from.y + (y - from.y) * e }));
			if (t < 1) window.requestAnimationFrame(step);
			else done();
		};
		window.requestAnimationFrame(step);
	}), { from, x, y, ms });
	await page.mouse.move(x, y);
	you.position.x = x;
	you.position.y = y;
}

/** The target's centre; a panel that re-renders may replace it, so look again a few times. */
const centre = async (locator) => {
	for (let tries = 0; tries < 20; tries++) {
		await locator.waitFor({ state: 'visible' });
		await locator.scrollIntoViewIfNeeded().catch(() => {});
		const box = await locator.boundingBox().catch(() => null);
		if (box) return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
		await pause(50);
	}
	throw new Error(`No box for ${locator}`);
};

/** Move to the target, and follow it once if it moved meanwhile (a panel that opens). */
async function hover(you, locator, ms) {
	const point = await centre(locator);
	await glide(you, point.x, point.y, ms);
	const now = await centre(locator);
	if (Math.hypot(now.x - point.x, now.y - point.y) > 2) await glide(you, now.x, now.y, 140);
}

async function click(you, locator, { ms, after = 120, button = 'left' } = {}) {
	await hover(you, locator, ms);
	await page.mouse.click(you.position.x, you.position.y, { button, delay: 60 });
	await pause(after);
}

/**
 * Pick a `<select>` option: the pointer moves to the field and shows its click ring, and the value
 * is set without opening the native menu (on macOS that menu is a system window, outside the page).
 */
async function choose(you, select, value) {
	await hover(you, select, 320);
	await page.evaluate(({ x, y }) => {
		for (const type of ['pointerdown', 'pointerup']) window.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y }));
	}, you.position);
	await pause(140);
	await select.selectOption(value);
	await pause(260);
}

try {
	const session = await page.context().newCDPSession(page);
	await session.send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: SCALE, mobile: false });
	// The hidden window never has OS focus, so Obsidian has no active document of its own:
	// without this, a modal opens nowhere.
	await page.evaluate(() => {
		window.activeWindow = window;
		window.activeDocument = document;
	});
	await page.evaluate(async () => {
		window.app.workspace.leftSplit.collapse();
		const leaf = window.app.workspace.getLeaf();
		await leaf.openFile(window.app.vault.getAbstractFileByPath('Project tracker.base'));
		window.app.workspace.setActiveLeaf(leaf, { focus: true });
	});
	await page.locator('.bases-view .bpc-pill').first().waitFor();
	await page.waitForFunction(() => document.querySelectorAll('.bases-view .bpc-pill').length >= 29);
	await addOverlay(page);
	// The drawn pointer waits below the table until it right-clicks a pill.
	const you = human(page, { x: 700, y: 520 });
	await page.mouse.move(you.position.x, you.position.y);
	await pause(800);
	await painted(page);

	const film = await startScreencast(session, { width: WIDTH * SCALE, height: HEIGHT * SCALE });
	film.mark('start');
	await pause(2400);

	// 1. Right-click an "In progress" pill and give it another colour.
	film.mark('recolor');
	const pill = page.locator('.bases-tr', { hasText: RECOLOR.row }).locator('.bpc-pill', { hasText: RECOLOR.value });
	await hover(you, pill, 520);
	await you.hint('Right-click', 900);
	await page.mouse.click(you.position.x, you.position.y, { button: 'right', delay: 70 });
	const menu = page.locator('.bpc-column-popover');
	await menu.waitFor();
	await pause(350);
	await click(you, menu.locator('.bpc-context-menu__item', { hasText: 'Change color' }), { ms: 300, after: 250 });
	await click(you, menu.locator(`.bpc-swatch[aria-label="${RECOLOR.swatch}"]`), { ms: 340, after: 0 });
	await painted(page);
	film.mark('recolored');
	await pause(500);
	await page.keyboard.press('Escape');
	await menu.waitFor({ state: 'detached' }).catch(() => {});
	await glide(you, 700, 520, 380);
	await pause(700);

	// 2. Format → Conditional formatting → a rule: priority equals High → tint the entire row.
	film.mark('format');
	await click(you, page.locator('.bpc-conditional-formatting-button .text-icon-button'), { ms: 480, after: 150 });
	const modal = page.locator('.bpc-visuals-modal');
	await modal.waitFor();
	await click(you, modal.locator('.bpc-visuals-tab', { hasText: 'Conditional formatting' }), { ms: 380, after: 150 });
	await click(you, modal.getByRole('button', { name: 'Add rule', exact: true }), { ms: 340, after: 150 });
	film.mark('rule');
	const card = modal.locator('.bpc-rule-card').first();
	// The value first: after a property change the card keeps the value suggestions of the
	// property it was rendered with (a plugin bug, reported in tools/demo-clip/REVIEW.md), so a value
	// field opened after the change would list file names.
	await click(you, card.locator('input[aria-label="Comparison value"]'), { ms: 300, after: 40 });
	await you.type(RULE.value, 75);
	await pause(120);
	await choose(you, card.locator('select[aria-label="Property"]'), 'note.priority');
	await choose(you, card.locator('select[aria-label="Apply formatting to"]'), 'row');
	await click(you, card.locator('button[aria-label="Choose background color"]'), { ms: 260, after: 220 });
	await click(you, page.locator(`.bpc-rule-color-popover .bpc-swatch[aria-label="${RULE.swatch}"]`), { ms: 300, after: 0 });
	// The tint lands a moment after the click; the caption that names it waits for it.
	await page.waitForFunction((value) => [...document.querySelectorAll('.bases-view .bases-tr')]
		.filter((row) => row.querySelectorAll('.bases-td')[2]?.textContent.trim() === value)
		.every((row) => getComputedStyle(row.querySelector('.bases-td')).backgroundColor !== 'rgba(0, 0, 0, 0)'), RULE.value);
	await painted(page);
	film.mark('tinted');
	await pause(700);

	// 3. Close the manager: the three High rows are tinted.
	await page.keyboard.press('Escape');
	await page.locator('.bpc-rule-color-popover').waitFor({ state: 'detached' }).catch(() => {});
	if (await modal.isVisible()) await click(you, modal.locator('.modal-close-button, .modal-header-button').first(), { ms: 380, after: 0 });
	await modal.waitFor({ state: 'detached' });
	await painted(page);
	film.mark('result');
	await glide(you, 700, 520, 380);
	await pause(2500);
	film.mark('end');

	const clip = await film.stop(OUT);
	log(`Wrote ${OUT}: ${clip.duration.toFixed(2)} s`, JSON.stringify(clip.marks));

	// Proof of the final state: what the table shows and what the Base file now holds.
	const state = await page.evaluate(({ recolor }) => {
		const rows = [...document.querySelectorAll('.bases-view .bases-tr')].slice(1).map((row) => {
			const cells = [...row.querySelectorAll('.bases-td')];
			return {
				name: cells[0]?.textContent.trim(),
				priority: cells[2]?.textContent.trim(),
				background: getComputedStyle(cells[0]).backgroundColor,
			};
		});
		const pills = [...document.querySelectorAll('.bases-view .bpc-pill')]
			.filter((pill) => pill.textContent.trim() === recolor)
			.map((pill) => getComputedStyle(pill).getPropertyValue('--bpc-accent').trim());
		return { rows, pills };
	}, { recolor: RECOLOR.value });
	const tinted = state.rows.filter((row) => row.background !== 'rgba(0, 0, 0, 0)');
	log(`"${RECOLOR.value}" pill accents:`, state.pills.join(', '));
	log('Tinted rows:', tinted.map((row) => `${row.name} (${row.priority}, ${row.background})`).join(' | '));
	log('Untinted rows:', state.rows.filter((row) => !tinted.includes(row)).map((row) => `${row.name} (${row.priority})`).join(' | '));
	const instances = await page.evaluate(() => window.app.setting.pluginTabs.filter((tab) => tab.plugin?.manifest?.id === 'bases-pill-colors').length);
	log('Loaded plugin instances (settings tabs):', instances);
	const source = await page.evaluate(() => window.app.vault.adapter.read('Project tracker.base'));
	log('Project tracker.base now holds:\n' + source);
	const ok = instances === 1 && state.pills.length === 3 && new Set(state.pills).size === 1 && state.pills[0] !== '#3498DB'
		&& tinted.length === 3 && tinted.every((row) => row.priority === RULE.value)
		&& source.includes(`operand: "${RULE.value}"`) && source.includes('target: row');
	if (!ok) throw new Error('The final state is not the one the captions describe.');
	if (errors.length) throw new Error(`Obsidian logged errors: ${errors.join(' | ')}`);
	log('PASS: one plugin instance; 3 "In progress" pills share the new colour; exactly the 3 High rows are tinted.');
} finally {
	await close();
}
