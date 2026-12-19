import { describe, expect, it, vi } from 'vitest';
import { SettingsStore } from '../src/core/settings-store';
import type { BasesPillColorsSettings } from '../src/core/types';

describe('SettingsStore', () => {
	it('refuses future settings without changing their unknown fields or rules', () => {
		const raw = { schemaVersion: 999, extra: { exact: true }, rules: [{ operator: 'future' }] };
		const before = JSON.stringify(raw);
		expect(SettingsStore.futureVersion(raw)).toBe(true);
		expect(() => SettingsStore.normalize(raw)).toThrow('newer');
		expect(JSON.stringify(raw)).toBe(before);
	});

	it('keeps unsupported rules and global fields when supported settings are saved', () => {
		const unsupported = { id: 'future', operator: 'future', extra: ['keep', 1] };
		const settings = SettingsStore.normalize({ schemaVersion: 11, custom: { keep: true }, rules: [unsupported] });
		expect(settings.rules).toEqual([]);
		const snapshot = SettingsStore.persistenceSnapshot(SettingsStore.compactForPersistence(settings));
		expect(snapshot).toMatchObject({ custom: { keep: true }, rules: [unsupported] });
	});

	it('serializes immutable revisions and awaits the last revision during dispose', async () => {
		let release!: () => void;
		const first = new Promise<void>((resolve) => { release = resolve; });
		const snapshots: string[] = [];
		const store = new SettingsStore(SettingsStore.normalize(null), async (snapshot) => {
			snapshots.push(snapshot.paletteTemplateId);
			if (snapshots.length === 1) await first;
		});
		store.setPaletteTemplateId('ocean-depth');
		const early = store.flush();
		await Promise.resolve();
		store.setPaletteTemplateId('default');
		const closing = store.dispose();
		await Promise.resolve();
		expect(snapshots).toEqual(['ocean-depth']);
		expect(store.isDirty).toBe(true);
		release();
		expect(await early).toBe(true);
		expect(await closing).toBe(true);
		expect(snapshots).toEqual(['ocean-depth', 'default']);
		expect(store.isDirty).toBe(false);
	});

	it('reports a rejected save and retries the retained dirty revision', async () => {
		const failure = new Error('disk full');
		const save = vi.fn<(settings: BasesPillColorsSettings) => Promise<void>>().mockRejectedValueOnce(failure).mockResolvedValue(undefined);
		const report = vi.fn();
		const store = new SettingsStore(SettingsStore.normalize(null), save, report);
		store.setPaletteTemplateId('ocean-depth');
		expect(await store.flush()).toBe(false);
		expect(store.getSaveError()).toBe(failure);
		expect(store.isDirty).toBe(true);
		expect(report).toHaveBeenCalledWith(failure);
		expect(await store.dispose()).toBe(true);
		expect(save.mock.calls[1]?.[0].paletteTemplateId).toBe('ocean-depth');
		expect(store.getSaveError()).toBe(null);
		expect(store.isDirty).toBe(false);
	});

	it('normalizes malformed and legacy-shaped data safely', () => {
		const settings = SettingsStore.normalize({
			schemaVersion: 1,
			managerSearch: 'status',
			options: {
				old: {
					propertyId: ' note.status ',
					value: ' Done ',
					override: { kind: 'custom', hex: 'abc' },
				},
				bad: {
					propertyId: 'note.priority',
					value: 'Later',
					override: { kind: 'custom', hex: 'not-a-color' },
				},
			},
		});

		expect(settings.schemaVersion).toBe(11);
		expect(Object.values(settings.options)).toEqual([
			{
				propertyId: 'note.status',
				value: 'Done',
				override: { kind: 'custom', hex: '#AABBCC' },
			},
			{ propertyId: 'note.priority', value: 'Later' },
		]);
	});

	it('preserves exact case-sensitive values and resets overrides', async () => {
		const save = vi.fn(async () => undefined);
		const store = new SettingsStore(SettingsStore.normalize(null), save);
		store.setOverride(
			{ propertyId: 'note.status', value: 'Done' },
			{ kind: 'preset', name: 'green-sea' },
		);
		store.setOverride(
			{ propertyId: 'note.status', value: 'done' },
			{ kind: 'disabled' },
		);

		expect(store.allOptions()).toHaveLength(2);
		store.resetProperty('note.status');
		expect(store.allOptions().every((option) => !option.override)).toBe(true);
		await store.dispose();
	});

	it('keeps discovered values transient and compacts them before persistence', async () => {
		const save = vi.fn(async () => undefined);
		const store = new SettingsStore(SettingsStore.normalize(null), save);
		store.ensure({ propertyId: 'note.status', value: 'Observed' });
		store.discoverProperty('note.observed');
		await new Promise((resolve) => window.setTimeout(resolve, 300));
		expect(save).not.toHaveBeenCalled();
		store.setOverride(
			{ propertyId: 'note.status', value: 'Chosen' },
			{ kind: 'preset', name: 'green-sea' },
		);
		const compact = SettingsStore.compactForPersistence(store.settings);
		expect(Object.values(compact.options).map((option) => option.value)).toEqual(['Chosen']);
		expect(compact.knownProperties).toEqual({
			'note.status': { propertyId: 'note.status' },
		});
		await store.dispose();
	});

	it('normalizes and persists collapsed property groups by canonical ID', async () => {
		const settings = SettingsStore.normalize({
			collapsedPropertyGroups: [' note.priority ', '', 'note.priority', 42, 'note.status'],
		});
		expect(settings.collapsedPropertyGroups).toEqual(['note.priority', 'note.status']);
		const store = new SettingsStore(settings, vi.fn(async () => undefined));
		expect(store.isPropertyGroupCollapsed('note.priority')).toBe(true);
		store.setPropertyGroupCollapsed('note.priority', false);
		store.setPropertyGroupCollapsed('note.workstream', true);
		expect(store.settings.collapsedPropertyGroups).toEqual(['note.status', 'note.workstream']);
		await store.dispose();
	});

	it('migrates schema one settings and rejects malformed rules', () => {
		const settings = SettingsStore.normalize({
			schemaVersion: 1,
			options: {},
			rules: [
				{
					id: 'valid', name: 'Done', enabled: true,
					propertyId: 'note.status', operator: 'equals', operand: 'done',
					target: 'row', color: { kind: 'custom', hex: 'abc' },
					fontColor: { kind: 'preset', name: 'red' },
					bold: true, strikethrough: true,
					backgroundOpacity: 120.6, rowHeight: 'collapsed',
				},
				{ propertyId: 'note.status', operator: 'mystery', target: 'cell', color: { kind: 'preset', name: 'red' } },
			],
		});

		expect(settings.schemaVersion).toBe(11);
		expect(settings.rules).toHaveLength(1);
		expect(settings.rules[0]?.color).toEqual({ kind: 'custom', hex: '#AABBCC' });
		expect(settings.rules[0]?.fontColor).toEqual({ kind: 'preset', name: 'pomegranate' });
		expect(settings.rules[0]).toMatchObject({
			bold: true, strikethrough: true, backgroundOpacity: 100,
		});
		expect(settings.rules[0]).not.toHaveProperty('rowHeight');
		expect(settings.knownProperties['note.status']).toEqual({ propertyId: 'note.status' });
	});

	it('stores pill style independently from the inferred or explicit strategy', async () => {
		const store = new SettingsStore(SettingsStore.normalize(null), vi.fn(async () => undefined));
		store.setPropertyStyle('note.status', 'solid');
		expect(store.getExplicitPropertyStrategy('note.status')).toEqual({ mode: 'smart', style: 'solid' });
		expect(store.getPropertyStrategy('note.status')).toEqual({ mode: 'status', style: 'solid' });
		store.setPropertyStrategy('note.status', { mode: 'priority' });
		expect(store.getExplicitPropertyStrategy('note.status')).toEqual({ mode: 'priority', style: 'solid' });
		store.setPropertyStyle('note.status', 'soft');
		expect(store.getExplicitPropertyStrategy('note.status')).toEqual({ mode: 'priority' });
		store.setPropertyStrategy('note.status', undefined);
		expect(store.getExplicitPropertyStrategy('note.status')).toBeUndefined();
		await store.dispose();
	});

	it('stores pill wrapping independently and preserves it across strategy changes', async () => {
		const store = new SettingsStore(SettingsStore.normalize(null), vi.fn(async () => undefined));
		store.setWrapPills('note.status', true);
		expect(store.getWrapPills('note.status')).toBe(true);
		expect(store.getExplicitPropertyStrategy('note.status')).toEqual({ mode: 'smart', wrapPills: true });

		store.setPropertyStrategy('note.status', { mode: 'priority' });
		expect(store.getExplicitPropertyStrategy('note.status')).toEqual({ mode: 'priority', wrapPills: true });
		store.setPropertyStyle('note.status', 'solid');
		expect(store.getExplicitPropertyStrategy('note.status')).toEqual({
			mode: 'priority', style: 'solid', wrapPills: true,
		});

		store.setWrapPills('note.status', false);
		expect(store.getWrapPills('note.status')).toBe(false);
		expect(store.getExplicitPropertyStrategy('note.status')).toEqual({ mode: 'priority', style: 'solid' });
		await store.dispose();
	});

	it('creates visually empty rules and removes background-only settings together', async () => {
		const store = new SettingsStore(SettingsStore.normalize(null), vi.fn(async () => undefined));
		const rule = store.addRule('note.status');
		expect(rule.color).toBeUndefined();
		expect(rule.fontColor).toBeUndefined();
		expect(rule.bold).toBeUndefined();
		expect(rule.strikethrough).toBeUndefined();

		store.updateRule(rule.id, {
			color: { kind: 'preset', name: 'peter-river' },
			backgroundOpacity: 48,
			overridePillColors: true,
		});
		store.updateRule(rule.id, { color: undefined });
		expect(store.settings.rules[0]?.color).toBeUndefined();
		expect(store.settings.rules[0]?.backgroundOpacity).toBeUndefined();
		expect(store.settings.rules[0]?.overridePillColors).toBeUndefined();
		await store.dispose();
	});

	it('preserves non-default pill appearance attached to Smart during normalization', () => {
		const settings = SettingsStore.normalize({
			propertyStrategies: {
				'note.priority_todo': { mode: 'smart', style: 'solid' },
				'note.workstream_todo': { mode: 'smart', style: 'outline' },
				'note.wrapped': { mode: 'smart', wrapPills: true },
				'note.default': { mode: 'smart' },
			},
		});
		expect(settings.propertyStrategies).toEqual({
			'note.priority_todo': { mode: 'smart', style: 'solid' },
			'note.workstream_todo': { mode: 'smart', style: 'outline' },
			'note.wrapped': { mode: 'smart', wrapPills: true },
		});
	});

	it('normalizes and persists a selected palette template', async () => {
		const save = vi.fn(async () => undefined);
		const store = new SettingsStore(SettingsStore.normalize({ paletteTemplateId: 'ocean-depth' }), save);
		expect(store.getPaletteTemplateId()).toBe('ocean-depth');
		store.setPaletteTemplateId('ember');
		expect(store.getPaletteTemplateId()).toBe('ember');
		store.setPaletteTemplateId('not-a-template' as never);
		expect(store.getPaletteTemplateId()).toBe('default');
		await store.dispose();
	});

	it('migrates every legacy preset ID and normalizes property strategies', () => {
		const legacy = ['gray', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink'];
		const expected = ['midnight-blue', 'chestnut', 'pomegranate', 'carrot', 'sun-flower', 'green-sea', 'peter-river', 'wisteria', 'raspberry'];
		const settings = SettingsStore.normalize({
			options: Object.fromEntries(legacy.map((name, index) => [name, {
				propertyId: 'note.status', value: String(index), override: { kind: 'preset', name },
			}])),
			propertyStrategies: {
				'note.tags': { mode: 'single', preset: 'blue' },
				'note.category': { mode: 'neutral' },
				bad: { mode: 'rainbow' },
			},
		});
		expect(Object.values(settings.options).map((option) => option.override?.kind === 'preset' && option.override.name)).toEqual(expected);
		expect(settings.propertyStrategies).toEqual({
			'note.tags': { mode: 'single', preset: 'peter-river' },
			'note.category': { mode: 'neutral' },
		});
	});

	it('resets exact overrides and the property strategy back to Smart', async () => {
		const store = new SettingsStore(SettingsStore.normalize(null), vi.fn(async () => undefined));
		store.setPropertyStrategy('note.status', { mode: 'single', preset: 'raspberry' });
		store.setOverride({ propertyId: 'note.status', value: 'Done' }, { kind: 'preset', name: 'green-sea' });
		store.resetProperty('note.status');
		expect(store.getExplicitPropertyStrategy('note.status')).toBeUndefined();
		expect(store.get({ propertyId: 'note.status', value: 'Done' })?.override).toBeUndefined();
		await store.dispose();
	});

	it('removes only confirmed stale option and property records', async () => {
		const store = new SettingsStore(SettingsStore.normalize(null), vi.fn(async () => undefined));
		store.ensure({ propertyId: 'note.category', value: 'Current' });
		store.ensure({ propertyId: 'note.category', value: 'Deleted' });
		store.setPropertyStrategy('note.category', { mode: 'distinct' });
		store.ensure({ propertyId: 'note.removed', value: 'Old' });
		store.setPropertyStrategy('note.removed', { mode: 'neutral' });

		const removed = store.removeUnusedOptions(
			[
				{ propertyId: 'note.category', value: 'Deleted' },
				{ propertyId: 'note.removed', value: 'Old' },
			],
			['note.removed'],
		);
		expect(removed).toBe(3);
		expect(store.get({ propertyId: 'note.category', value: 'Current' })).toBeDefined();
		expect(store.get({ propertyId: 'note.category', value: 'Deleted' })).toBeUndefined();
		expect(store.getExplicitPropertyStrategy('note.category')).toEqual({ mode: 'distinct' });
		expect(store.getExplicitPropertyStrategy('note.removed')).toBeUndefined();
		await store.dispose();
	});

	it('adds, duplicates, reorders, updates, and deletes rules', async () => {
		const store = new SettingsStore(SettingsStore.normalize(null), vi.fn(async () => undefined));
		const first = store.addRule('note.status');
		const second = store.addRule('note.priority');
		store.updateRule(first.id, { operand: 'done', target: 'row' });
		store.moveRule(second.id, -1);
		expect(store.settings.rules.map((rule) => rule.id)).toEqual([second.id, first.id]);
		store.duplicateRule(first.id);
		const copy = store.settings.rules[2];
		expect(store.settings.rules).toHaveLength(3);
		expect(store.settings.rules[2]?.name).toContain('copy');
		if (copy) store.moveRuleTo(copy.id, 0);
		expect(store.settings.rules.map((rule) => rule.id)).toEqual([copy?.id, second.id, first.id]);
		if (copy) store.moveRuleTo(copy.id, 99);
		expect(store.settings.rules.map((rule) => rule.id)).toEqual([second.id, first.id, copy?.id]);
		store.deleteRule(second.id);
		expect(store.settings.rules).toHaveLength(2);
		await store.dispose();
	});

	it('normalizes, saves, and deletes complete layout presets', async () => {
		const settings = SettingsStore.normalize({
			layoutPresets: [
				{
					id: 'writing', name: ' Writing ', rowHeight: 'tall',
					columnWidth: 184.6, columnScope: 'all',
				},
				{
					id: 'too-wide', name: 'Maximum-ish', rowHeight: '',
					columnWidth: 900, columnScope: 'unset',
				},
				{ id: 'bad', name: '', rowHeight: 'medium', columnWidth: 120, columnScope: 'all' },
				{ id: 'bad-width', name: 'Nope', rowHeight: 'giant', columnWidth: 120, columnScope: 'all' },
			],
		});
		expect(settings.layoutPresets).toEqual([
			{
				id: 'writing', name: 'Writing', rowHeight: 'tall',
				columnWidth: 185, columnScope: 'all',
			},
			{
				id: 'too-wide', name: 'Maximum-ish', rowHeight: '',
				columnWidth: 300, columnScope: 'unset',
			},
		]);

		const store = new SettingsStore(settings, vi.fn(async () => undefined));
		const added = store.addLayoutPreset('Reading', 'extra', 142, 'all');
		expect(added).toMatchObject({
			name: 'Reading', rowHeight: 'extra', columnWidth: 142, columnScope: 'all',
		});
		if (added) store.deleteLayoutPreset(added.id);
		expect(store.settings.layoutPresets.map((preset) => preset.name))
			.toEqual(['Writing', 'Maximum-ish']);
		store.setLastColumnWidthPreset(185);
		expect(store.settings.lastColumnWidthPreset).toBe(185);
		await store.dispose();
	});

	it('shows a declared option colour until the value has its own colour', () => {
		const store = new SettingsStore(SettingsStore.normalize({}), async () => undefined);
		const identity = { propertyId: 'note.status', value: 'done' };
		store.setDeclaredOptions({ 'note.status': [{ value: 'done', color: 'green' }] });
		expect(store.colorFor(identity)).toMatchObject({ kind: 'preset', label: 'Green Sea' });

		store.setOverride(identity, { kind: 'custom', hex: '#C0392B' });
		expect(store.colorFor(identity)).toMatchObject({ kind: 'custom' });
	});

	it('colours a declared option like any other value, and keeps its label', () => {
		const store = new SettingsStore(SettingsStore.normalize(null), vi.fn(async () => undefined));
		const declared = { propertyId: 'note.status', value: 'Done' };
		store.setDeclaredOptions({ 'note.status': [{ value: 'Done', label: 'Finished' }] });
		expect(store.getDeclaredOption(declared)?.label).toBe('Finished');

		store.setOverride(declared, { kind: 'custom', hex: '#C0392B' });
		expect(store.get(declared)?.override).toEqual({ kind: 'custom', hex: '#C0392B' });
		expect(store.colorFor(declared).dot).toBe('#C0392B');
		store.setOverride(declared, undefined);
		expect(store.get(declared)?.override).toBeUndefined();
	});
});



it('keeps unsupported rules at their saved positions while supported fields change', () => {
	const unsupported={id:'future',operator:'future',unknown:{keep:[1,2]}};
	const known={id:'known',name:'Known',enabled:true,propertyId:'note.status',operator:'equals',operand:'Todo',target:'row',scope:'base'};
	const settings=SettingsStore.normalize({schemaVersion:11,rules:[unsupported,known],custom:{keep:true}});
	settings.managerSearch='Generated change';
	const saved=SettingsStore.persistenceSnapshot(SettingsStore.compactForPersistence(settings));
	expect(saved.rules[0]).toEqual(unsupported);expect(saved.rules[1]?.id).toBe('known');
});

describe('color scales in plugin settings', () => {
	it('reads valid scales, drops broken ones and follows a renamed property', () => {
		const settings = SettingsStore.normalize({
			schemaVersion: 11,
			scaleRules: [
				{ id: 'ok', name: 'Score', enabled: true, target: 'cell', propertyId: 'note.Score', scope: 'base',
					scale: { stops: [{ at: 'min', color: { kind: 'preset', name: 'pomegranate' } }, { at: 'max', color: { kind: 'custom', hex: '#16A085' } }] } },
				{ id: 'one-stop', target: 'cell', propertyId: 'note.score', scale: { stops: [{ at: 'min', color: { kind: 'preset', name: 'pomegranate' } }] } },
			],
		});
		expect(settings.scaleRules.map((scale) => scale.id)).toEqual(['ok']);
		expect(settings.knownProperties['note.Score']).toBeDefined();
		const store = new SettingsStore(settings, async () => undefined);
		store.rekeyProperties((propertyId) => propertyId.toLowerCase(), false);
		expect(store.settings.scaleRules[0]?.propertyId).toBe('note.score');
	});
});
