// Screenshots for the Obsidian Community listing, from the made-up listing vault, in an isolated, hidden Obsidian.
//   OBSIDIAN_EXECUTABLE=/Applications/Obsidian.app/Contents/MacOS/Obsidian node tests/listing-screenshots.mjs <out-dir>
// Writes desktop-1..3.png (1200 × 800) and mobile-1..2.png (900 × 1600, Obsidian's own mobile layout).
// Each is captured at 2× and scaled down to the listing's exact size.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { launchObsidian } from './obsidian-harness.mjs';
import { LISTING_VAULT } from './listing-vault.mjs';

const OUT = process.argv[2];
if (!OUT) throw new Error('Usage: node tests/listing-screenshots.mjs <out-dir>');
mkdirSync(OUT, { recursive: true });

const BASE = 'Reading list.base';

const { page, close } = await launchObsidian({ files: LISTING_VAULT });
try {
	const session = await page.context().newCDPSession(page);
	let size = { width: 1200, height: 800 };
	const setSize = async (width, height) => {
		size = { width, height };
		await session.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: false });
	};
	const shot = async name => {
		await page.mouse.move(size.width - 2, size.height - 2);
		await page.evaluate(() => document.querySelectorAll('.notice').forEach(notice => notice.remove()));
		await page.waitForTimeout(700);
		const file = path.join(OUT, `${name}.png`);
		await page.screenshot({ path: file });
		execFileSync('sips', ['--resampleHeightWidth', String(size.height * (name.startsWith('mobile') ? 2 : 1)), String(size.width * (name.startsWith('mobile') ? 2 : 1)), file], { stdio: 'ignore' });
		process.stdout.write(`Wrote ${file}\n`);
	};
	const focusMain = () => page.evaluate(() => {
		window.activeWindow = window;
		window.activeDocument = document;
	});
	const theme = async mode => {
		await page.evaluate(m => app.changeTheme(m), mode);
		await page.waitForTimeout(600);
	};
	const openBase = async viewName => {
		await page.evaluate(async ({ file, viewName }) => {
			const leaf = app.workspace.getLeaf(false);
			await leaf.setViewState({ type: 'bases', state: { file, viewName }, active: true });
			app.workspace.setActiveLeaf(leaf, { focus: true });
		}, { file: BASE, viewName });
		await page.locator('.bpc-conditional-formatting-button').first().waitFor({ state: 'attached', timeout: 30000 });
		await page.waitForTimeout(1500);
	};

	await setSize(1200, 800);
	await focusMain();
	await theme('moonstone');
	await page.evaluate(() => {
		app.workspace.leftSplit.expand();
		app.workspace.leftSplit.setSize(240);
		app.workspace.rightSplit.collapse();
		const explorer = app.workspace.getLeavesOfType('file-explorer')[0];
		if (explorer) app.workspace.revealLeaf(explorer);
		explorer?.view.fileItems?.Books?.setCollapsed(false);
	});
	await openBase('All books');

	// Desktop 1: the reading list with coloured pills and tinted rows, light mode.
	await shot('desktop-1');

	// Desktop 2: the same table in dark mode.
	await theme('obsidian');
	await shot('desktop-2');

	// Desktop 3: the toolbar Format modal on its conditional formatting rules.
	await theme('moonstone');
	await page.locator('.bpc-conditional-formatting-button .text-icon-button').first().click();
	const modal = page.locator('.bpc-visuals-modal');
	await modal.waitFor({ state: 'visible' });
	await page.waitForTimeout(800);
	await modal.locator('.bpc-visuals-tab').nth(1).click();
	await page.waitForTimeout(800);
	await shot('desktop-3');
	await page.keyboard.press('Escape');
	await modal.waitFor({ state: 'hidden' });

	// Mobile: Obsidian's own mobile layout at a phone's width.
	await page.evaluate(() => app.emulateMobile(true));
	await page.waitForFunction(() => document.body.classList.contains('is-mobile'), undefined, { timeout: 30000 });
	await setSize(450, 800);
	await page.waitForTimeout(1500);
	await focusMain();
	await page.evaluate(() => app.workspace.leftSplit.collapse());
	await openBase('On my phone');

	// Mobile 1: a narrower view of the same Base with coloured pills, light mode.
	await shot('mobile-1');

	// Mobile 2: the same table in dark mode.
	await theme('obsidian');
	await shot('mobile-2');
	await page.evaluate(() => app.emulateMobile(false));
} finally {
	await close();
}
