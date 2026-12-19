import type { App } from 'obsidian';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SettingsStore } from '../src/core/settings-store';
import { RuleManagerView, scaleShape, stopsForShape } from '../src/ui/rule-manager';

let view: RuleManagerView | null = null;
let store: SettingsStore | null = null;

afterEach(async () => {
	view?.unmount();
	await store?.dispose();
	view = null;
	store = null;
	document.body.replaceChildren();
});

describe('RuleManagerView', () => {
	it('lays rule fields out in responsive condition and formatting groups without horizontal scrolling', () => {
		store = new SettingsStore(SettingsStore.normalize(null), vi.fn(async () => undefined));
		store.discoverProperty('note.status');
		store.addRule('note.status');
		view = new RuleManagerView({} as App, store, [], false);
		const container = document.body.createDiv();
		view.mount(container);

		expect(container.querySelector('.bpc-rule-card__fields-scroll')).toBeNull();
		const groups = [...container.querySelectorAll<HTMLElement>('.bpc-rule-field-group')];
		expect(groups).toHaveLength(2);
		expect(groups.map((group) => group.querySelector('.bpc-rule-field-group__legend')?.textContent))
			.toEqual(['WhenMatch a value', 'ThenApply this format']);
		expect(groups.map((group) => group.getAttribute('role'))).toEqual(['group', 'group']);
		expect(groups.every((group) => group.getAttribute('aria-label') === null)).toBe(true);
		expect(groups.every((group) => {
			const labelledBy = group.getAttribute('aria-labelledby');
			return Boolean(labelledBy && group.querySelector(`#${labelledBy}`));
		})).toBe(true);
		expect(container.querySelectorAll('.bpc-rule-field')).toHaveLength(8);
		expect(container.querySelectorAll('.bpc-rule-color')).toHaveLength(2);
		expect(container.querySelector<HTMLButtonElement>('.bpc-rule-color:not(.bpc-rule-font-color)')?.textContent).toContain('None');
		expect(container.querySelector('.bpc-rule-style-toggle--pills .bpc-rule-style-toggle__detail')?.textContent)
			.toBe('Replace individual pill backgrounds');
		expect(store.settings.rules[0]?.color).toBeUndefined();
		expect(container.querySelector<HTMLInputElement>('.bpc-rule-manager__toolbar input')?.placeholder).toBe('Search rules…');
	});

	it('adds an optional font color and can return it to automatic contrast', () => {
		store = new SettingsStore(SettingsStore.normalize(null), vi.fn(async () => undefined));
		store.discoverProperty('note.status');
		const rule = store.addRule('note.status');
		view = new RuleManagerView({} as App, store, [], false);
		const container = document.body.createDiv();
		view.mount(container);

		const textColor = container.querySelector<HTMLButtonElement>('.bpc-rule-font-color');
		expect(textColor?.textContent).toContain('Automatic');
		textColor?.click();
		document.querySelector<HTMLButtonElement>('.bpc-rule-color-popover .bpc-swatch[aria-label="Pomegranate"]')?.click();
		expect(store.settings.rules[0]?.fontColor).toEqual({ kind: 'preset', name: 'pomegranate' });

		view.unmount();
		view = new RuleManagerView({} as App, store, [], false);
		view.mount(container);
		container.querySelector<HTMLButtonElement>('.bpc-rule-font-color')?.click();
		document.querySelector<HTMLButtonElement>('.bpc-rule-color-auto')?.click();
		expect(store.settings.rules.find((candidate) => candidate.id === rule.id)?.fontColor).toBeUndefined();
	});

	it('limits fields to the current Base and autocompletes known values', () => {
		store = new SettingsStore(SettingsStore.normalize(null), vi.fn(async () => undefined));
		store.discoverProperty('note.other-vault-field');
		store.ensure({ propertyId: 'note.tags', value: 'developers' });
		store.ensure({ propertyId: 'note.tags', value: 'vault owners' });
		store.addRule('note.tags');
		view = new RuleManagerView(
			{} as App,
			store,
			['note.tags'],
			false,
			new Set(['note.tags', 'file.name']),
		);
		const container = document.body.createDiv();
		view.mount(container);

		const propertyOptions = [...container.querySelectorAll<HTMLOptionElement>('select[aria-label="Property"] option')];
		expect(propertyOptions.map((option) => option.value)).toEqual(['note.tags', 'file.name']);
		expect(propertyOptions.map((option) => option.value)).not.toContain('note.other-vault-field');
		const operand = container.querySelector<HTMLInputElement>('input[aria-label="Comparison value"]');
		operand?.focus();
		operand?.dispatchEvent(new Event('input', { bubbles: true }));
		return Promise.resolve().then(() => {
			expect([...document.querySelectorAll<HTMLElement>('.suggestion-container .suggestion-item')]
				.map((option) => option.textContent)).toEqual(['developers', 'vault owners']);
		});
	});

	it('suggests values of the property chosen after the card was drawn', async () => {
		store = new SettingsStore(SettingsStore.normalize(null), vi.fn(async () => undefined));
		store.ensure({ propertyId: 'note.tags', value: 'developers' });
		store.ensure({ propertyId: 'note.priority', value: 'High' });
		store.ensure({ propertyId: 'note.priority', value: 'Low' });
		store.addRule('note.tags');
		// Not reactive: the card is not drawn again, so it must follow the Property field itself.
		view = new RuleManagerView({} as App, store, ['note.tags', 'note.priority', 'note.status'], false);
		const container = document.body.createDiv();
		view.mount(container);
		const suggestions = async () => {
			const operand = container.querySelector<HTMLInputElement>('input[aria-label="Comparison value"]');
			operand?.dispatchEvent(new Event('input', { bubbles: true }));
			await Promise.resolve();
			return [...document.querySelectorAll<HTMLElement>('.suggestion-container .suggestion-item')]
				.map((option) => option.textContent);
		};
		const property = container.querySelector<HTMLSelectElement>('select[aria-label="Property"]')!;
		const operand = container.querySelector<HTMLInputElement>('input[aria-label="Comparison value"]')!;
		expect(await suggestions()).toEqual(['developers']);

		property.value = 'note.priority';
		property.dispatchEvent(new Event('change'));
		expect(store.settings.rules[0]?.propertyId).toBe('note.priority');
		expect(await suggestions()).toEqual(['High', 'Low']);
		expect(operand.placeholder).toBe('Type or choose a value…');

		property.value = 'note.status';
		property.dispatchEvent(new Event('change'));
		expect(await suggestions()).toEqual([]);
		expect(operand.placeholder).toBe('Enter a value…');
	});

	it('offers Muted plus bold, strikethrough, and pill override treatments', () => {
		store = new SettingsStore(SettingsStore.normalize(null), vi.fn(async () => undefined));
		store.discoverProperty('note.status');
		store.addRule('note.status');
		view = new RuleManagerView({} as App, store, [], false);
		const container = document.body.createDiv();
		view.mount(container);

		container.querySelector<HTMLButtonElement>('.bpc-rule-color:not(.bpc-rule-font-color)')?.click();
		document.querySelector<HTMLButtonElement>('.bpc-swatch--neutral')?.click();
		view.unmount();
		view = new RuleManagerView({} as App, store, [], false);
		view.mount(container);
		container.querySelector<HTMLButtonElement>('[aria-label="Bold"]')?.click();
		container.querySelector<HTMLButtonElement>('[aria-label="Strikethrough"]')?.click();
		container.querySelector<HTMLButtonElement>('[aria-label="Override pill colors"]')?.click();
		expect(store.settings.rules[0]).toMatchObject({
			color: { kind: 'preset', name: 'default' },
			bold: true,
			strikethrough: true,
			overridePillColors: true,
		});
	});

	it('edits background opacity live, keeps the palette open, and resets to the color default', () => {
		store = new SettingsStore(SettingsStore.normalize(null), vi.fn(async () => undefined));
		store.discoverProperty('note.status');
		store.addRule('note.status');
		view = new RuleManagerView({} as App, store, [], false);
		const container = document.body.createDiv();
		view.mount(container);

		container.querySelector<HTMLButtonElement>('.bpc-rule-color:not(.bpc-rule-font-color)')?.click();
		const panel = document.querySelector<HTMLElement>('.bpc-rule-color-popover');
		panel?.querySelector<HTMLButtonElement>('.bpc-swatch[aria-label="Peter River"]')?.click();
		const range = panel?.querySelector<HTMLInputElement>('input[type="range"]');
		const number = panel?.querySelector<HTMLInputElement>('.bpc-rule-opacity__number');
		expect(range?.value).toBe('12');
		// The chosen colour's default tint is saved with it (a missing opacity means 100%).
		expect(store.settings.rules[0]?.backgroundOpacity).toBe(12);
		if (range) range.value = '42';
		range?.dispatchEvent(new Event('input', { bubbles: true }));
		expect(store.settings.rules[0]?.backgroundOpacity).toBe(42);
		expect(number?.value).toBe('42');

		panel?.querySelector<HTMLButtonElement>('.bpc-swatch--neutral')?.click();
		expect(document.querySelector('.bpc-rule-color-popover')).toBe(panel);
		expect(store.settings.rules[0]?.color).toEqual({ kind: 'preset', name: 'default' });
		expect(range?.value).toBe('3');
		panel?.querySelector<HTMLButtonElement>('.bpc-rule-opacity__reset')?.click();
		expect(store.settings.rules[0]?.backgroundOpacity).toBe(3);
		expect(range?.value).toBe('3');
	});

	it('removes a background completely and keeps custom hex text editable', () => {
		store = new SettingsStore(SettingsStore.normalize(null), vi.fn(async () => undefined));
		store.discoverProperty('note.status');
		const rule = store.addRule('note.status');
		store.updateRule(rule.id, { color: { kind: 'preset', name: 'peter-river' }, backgroundOpacity: 40 });
		view = new RuleManagerView({} as App, store, [], false);
		const container = document.body.createDiv();
		view.mount(container);

		container.querySelector<HTMLButtonElement>('.bpc-rule-color:not(.bpc-rule-font-color)')?.click();
		let panel = document.querySelector<HTMLElement>('.bpc-rule-color-popover');
		const text = panel?.querySelector<HTMLInputElement>('.bpc-custom-color__text');
		text?.focus();
		if (text) text.value = '#123ABC';
		text?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
		expect(store.settings.rules[0]?.color).toEqual({ kind: 'custom', hex: '#123ABC' });

		panel?.querySelector<HTMLButtonElement>('[aria-label="Remove background color"]')?.click();
		expect(store.settings.rules[0]?.color).toBeUndefined();
		expect(store.settings.rules[0]?.backgroundOpacity).toBeUndefined();
		expect(store.settings.rules[0]?.overridePillColors).toBeUndefined();

		view.unmount();
		view = new RuleManagerView({} as App, store, [], false);
		view.mount(container);
		expect(container.querySelector<HTMLButtonElement>('.bpc-rule-color:not(.bpc-rule-font-color)')?.textContent).toContain('None');
		panel = document.querySelector<HTMLElement>('.bpc-rule-color-popover');
		expect(panel).toBeNull();
	});

	it('drags rules to exact positions and disables dragging while filtering', async () => {
		store = new SettingsStore(SettingsStore.normalize(null), vi.fn(async () => undefined));
		store.discoverProperty('note.status');
		const first = store.addRule('note.status');
		const second = store.addRule('note.status');
		const third = store.addRule('note.status');
		store.updateRule(first.id, { name: 'First' });
		store.updateRule(second.id, { name: 'Second' });
		store.updateRule(third.id, { name: 'Third' });
		view = new RuleManagerView({} as App, store, [], false);
		const container = document.body.createDiv();
		view.mount(container);

		const cards = [...container.querySelectorAll<HTMLElement>('.bpc-rule-card')];
		const source = cards[2]?.querySelector<HTMLElement>('.bpc-rule-card__drag-handle');
		const target = cards[0];
		expect(source?.draggable).toBe(true);
		if (target) target.getBoundingClientRect = () => ({
			x: 0, y: 100, left: 0, right: 500, top: 100, bottom: 200,
			width: 500, height: 100, toJSON: () => undefined,
		});
		source?.dispatchEvent(dragEvent('dragstart', 0));
		target?.dispatchEvent(dragEvent('dragover', 110));
		expect(target?.classList.contains('is-drop-before')).toBe(true);
		target?.dispatchEvent(dragEvent('drop', 110));
		expect(store.settings.rules.map((rule) => rule.id)).toEqual([third.id, first.id, second.id]);
		await Promise.resolve();
		expect(container.querySelector('.bpc-rule-reorder-status')?.textContent)
			.toBe('Third moved to position 1 of 3.');

		const search = container.querySelector<HTMLInputElement>('.bpc-rule-manager__toolbar input');
		if (search) search.value = 'First';
		search?.dispatchEvent(new Event('input', { bubbles: true }));
		expect(container.querySelector<HTMLElement>('.bpc-rule-card__drag-handle')?.draggable).toBe(false);
	});

	it('keeps Alt+Arrow and move buttons as accessible ordering paths', async () => {
		store = new SettingsStore(SettingsStore.normalize(null), vi.fn(async () => undefined));
		store.discoverProperty('note.status');
		const first = store.addRule('note.status');
		const second = store.addRule('note.status');
		view = new RuleManagerView({} as App, store, [], false);
		const container = document.body.createDiv();
		view.mount(container);
		const secondCard = container.querySelector<HTMLElement>(`[data-rule-id="${second.id}"]`);
		secondCard?.dispatchEvent(new KeyboardEvent('keydown', {
			key: 'ArrowUp', altKey: true, bubbles: true, cancelable: true,
		}));
		expect(store.settings.rules.map((rule) => rule.id)).toEqual([second.id, first.id]);
		await Promise.resolve();
		expect(container.querySelector('.bpc-rule-reorder-status')?.textContent)
			.toContain('position 1 of 2');
		expect(container.querySelectorAll('button[aria-label^="Move rule"]')).toHaveLength(4);
	});
});

function dragEvent(type: string, clientY: number): Event {
	const event = new Event(type, { bubbles: true, cancelable: true });
	Object.defineProperty(event, 'clientY', { value: clientY });
	Object.defineProperty(event, 'dataTransfer', {
		value: {
			effectAllowed: '', dropEffect: '',
			setData: vi.fn(), getData: vi.fn(() => ''),
		},
	});
	return event;
}

it('shows saved colors without opacity as 100 percent and labels the stored opacity', () => {
	store = new SettingsStore(SettingsStore.normalize(null), vi.fn(async () => undefined));
	store.addRule('note.status');
	const rule = store.settings.rules[0];
	if (!rule) throw new Error('Missing generated rule');
	rule.color = {kind:'custom',hex:'#336699'}; delete rule.backgroundOpacity;
	view = new RuleManagerView({} as App, store, [], false);
	const container = document.body.createDiv(); view.mount(container);
	const button = container.querySelector<HTMLButtonElement>('.bpc-rule-color:not(.bpc-rule-font-color)');
	expect(button?.textContent).toContain('100%'); button?.click();
	const panel = document.querySelector('.bpc-rule-color-popover');
	const range = panel?.querySelector<HTMLInputElement>('input[type="range"]');
	expect(range?.value).toBe('100'); expect(range?.getAttribute('aria-label')).toBe('Background opacity percentage');
	if (range) range.value='0'; range?.dispatchEvent(new Event('input',{bubbles:true})); expect(rule.backgroundOpacity).toBe(0);
	if (range) range.value='100'; range?.dispatchEvent(new Event('input',{bubbles:true})); expect(rule.backgroundOpacity).toBe(100);
});

describe('color scales in the rule manager', () => {
	const red = { kind: 'preset', name: 'pomegranate' } as const;
	const green = { kind: 'preset', name: 'green-sea' } as const;

	it('names the shape of a scale and converts between shapes keeping the end colors', () => {
		expect(scaleShape([{ at: 'min', color: red }, { at: 'max', color: green }])).toBe('two');
		expect(scaleShape(stopsForShape('three', [{ at: 'min', color: red }, { at: 'max', color: green }], null))).toBe('three');
		const target = stopsForShape('target', [{ at: 'min', color: red }, { at: 'max', color: green }], { min: 0, max: 10 });
		expect(target).toEqual([{ at: 0, color: red }, { at: 5, color: green }, { at: 10, color: red }]);
		expect(scaleShape(target)).toBe('target');
		expect(scaleShape([{ at: 'min', color: red }, { at: 50, color: green }])).toBe('custom');
	});

	it('adds a scale, switches it to a target and edits the target', async () => {
		// Obsidian provides CSS.escape; the test DOM does not.
		vi.stubGlobal('CSS', { escape: (value: string) => value });
		store = new SettingsStore(SettingsStore.normalize(null), vi.fn(async () => undefined));
		store.discoverProperty('note.score');
		view = new RuleManagerView({} as App, store, [], true);
		const container = document.body.createDiv();
		view.mount(container);

		[...container.querySelectorAll<HTMLButtonElement>('button')].find((button) => button.textContent === 'Add color scale')?.click();
		const scale = store.settings.scaleRules[0];
		expect(scale).toMatchObject({ propertyId: 'note.score', backgroundOpacity: 35, scope: 'view' });
		expect(container.querySelectorAll('.bpc-scale-card .bpc-scale-stop')).toHaveLength(3);
		expect(container.querySelector('.bpc-scale-preview__labels')?.textContent).toBe('LowestMiddleHighest');

		const shape = container.querySelector<HTMLSelectElement>('select[aria-label="Scale shape"]');
		if (!shape || !scale) throw new Error('Missing scale card');
		shape.value = 'target';
		shape.dispatchEvent(new Event('change'));
		expect(store.settings.scaleRules[0]?.stops.map((stop) => stop.at)).toEqual([-1, 0, 1]);

		const target = container.querySelector<HTMLInputElement>('input[aria-label="Target value"]');
		if (!target) throw new Error('Missing target field');
		target.value = '3';
		target.dispatchEvent(new Event('change'));
		expect(store.settings.scaleRules[0]?.stops.map((stop) => stop.at)).toEqual([2, 3, 4]);

		// The card is drawn again after each change: read the select again.
		const redrawn = container.querySelector<HTMLSelectElement>('select[aria-label="Scale shape"]');
		if (!redrawn) throw new Error('Missing scale shape');
		redrawn.value = 'two';
		redrawn.dispatchEvent(new Event('change'));
		expect(store.settings.scaleRules[0]?.stops.map((stop) => stop.at)).toEqual(['min', 'max']);
		await Promise.resolve();
		vi.unstubAllGlobals();
	});
});
