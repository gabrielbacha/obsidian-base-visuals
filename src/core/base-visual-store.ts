import { Notice, parseYaml, type App, type EventRef, type TFile } from 'obsidian';
import {
	getNativeBaseFile,
	getNativePropertyDisplayName,
	getNativePropertyIds,
	getNativePropertyKind,
	getNativeViewConfig,
	nativeViewBlock,
	nativeViewIdentity,
	resolveNativePropertyId,
	type NativeViewConfig,
} from './native-table-view';
import { SettingsStore } from './settings-store';
import {
	canonicalPropertyId,
	compactStudioView,
	equalValues,
	isOptionType,
	LEGACY_BASE_VISUALS_KEY,
	LEGACY_ROOT_KEYS,
	LEGACY_VIEW_KEYS,
	mergeStudioBase,
	mergeStudioView,
	newerBlockReason,
	normalizeColumnAppearance,
	optionColorOverride,
	overrideOptionColor,
	pillsStrategy,
	readStudioBase,
	readStudioView,
	readYamlMap,
	storedColumnAppearance,
	storedRules,
	storedScaleRules,
	studioScaleRules,
	strategyPills,
	STUDIO_KEY,
	studioBaseAppearances,
	studioOptions,
	studioOverrides,
	studioPalette,
	studioRules,
	studioStrategies,
	studioViewAppearances,
	writeStudioBase,
	writeStudioView,
	type BlockWriteResult,
	type StudioBase,
	type StudioOption,
	type StudioProperty,
	type StudioView,
} from '@gabrielbacha/bases-contract';
import { DEFAULT_SETTINGS, type BasesPillColorsSettings } from './types';

export type VisualPersistenceState =
	| { status: 'saved' }
	| { status: 'pending' }
	| { status: 'conflict'; paths: string[] }
	| { status: 'read-only'; reason: string }
	| { status: 'failed'; reason: string };

type BaseGroupKey = string | NativeViewConfig;

interface StoreRecord {
	store: SettingsStore;
	scope: HTMLElement;
	config: NativeViewConfig;
	viewIdentity: { name: unknown; type: unknown };
	group: BaseStoreGroup;
	/** The Base's `basesStudio` block as this view last took it. */
	baseSnapshot: StudioBase;
	/** This view's `basesStudio` block as it was last read or saved. */
	viewSnapshot: StudioView;
	scopes: Set<HTMLElement>;
	file: TFile | null;
	released: boolean;
}

/**
 * One change to the Base's block: the edits from `baseline` (the file's block that the change was
 * made on) to `data`.
 */
interface BaseChange {
	scope: HTMLElement;
	owner?: SettingsStore;
	file?: TFile | null;
	baseline: StudioBase;
	data: StudioBase;
}

interface BaseStoreGroup {
	/** The Base's block as the open views show it: the file's, with changes not saved yet. */
	base: StudioBase;
	/** The Base's block as last read from, or written to, the file. */
	fileBase: StudioBase;
	records: Set<StoreRecord>;
	/** Changes not written yet, in order. Each is merged onto the file as it is then. */
	pending: BaseChange[];
	syncPromise: Promise<void> | null;
}

export class BaseVisualStoreRepository {
	private readonly stores = new WeakMap<NativeViewConfig, SettingsStore>();
	private readonly storesByScope = new WeakMap<HTMLElement, SettingsStore>();
	private readonly liveStores = new Set<SettingsStore>();
	private readonly recordsByStore = new Map<SettingsStore, StoreRecord>();
	private readonly groups = new Map<BaseGroupKey, BaseStoreGroup>();
	private readonly unsubscribers = new Map<SettingsStore, () => void>();
	private readonly propertyContexts = new WeakMap<HTMLElement, Promise<BasePropertyContext>>();
	private readonly canonicalProperties = new WeakMap<HTMLElement, Map<string, string>>();
	private readonly persistenceStates = new WeakMap<HTMLElement, VisualPersistenceState>();
	private readonly storePersistenceStates = new WeakMap<SettingsStore, VisualPersistenceState>();

	constructor(
		private readonly app: App,
		private readonly globalStore: SettingsStore,
	) {}

	forScope(scope: HTMLElement): SettingsStore {
		const config = getNativeViewConfig(this.app, scope);
		if (!config) return this.globalStore;
		const file = getNativeBaseFile(this.app, scope);
		const existing = this.stores.get(config);
		const previous = this.storesByScope.get(scope);
		if (previous) {
			const record = this.recordsByStore.get(previous);
			if (!record || !this.matchesIdentity(record, config, file)) void this.releaseScope(scope);
			else if (!record.released && record.config !== config) {
				// Obsidian read the Base file again (after any write, ours included) and gave this view a
				// new config. It is still the same view: keep its store, so the panels that hold it stay live.
				this.rebindConfig(record, config);
				return record.store;
			}
		}
		const existingRecord = existing ? this.recordsByStore.get(existing) : undefined;
		if (existingRecord && this.matchesIdentity(existingRecord, config, file) && !existingRecord.released) {
			existingRecord.scopes.add(scope); this.storesByScope.set(scope, existingRecord.store); return existingRecord.store;
		}

		// Until the file is read, the Base's block is what an old per-view copy held (if any).
		const fallback = readStudioBase({ views: [{ [LEGACY_BASE_VISUALS_KEY]: config.get(LEGACY_BASE_VISUALS_KEY) }] });
		const group = this.getOrCreateGroup(scope, config, fallback);
		const base = group.base;
		const view = nativeViewBlock(config);
		const settings = scopedSettings(this.globalStore.settings, base, view);
		let record!: StoreRecord;
		const store = new SettingsStore(settings, async (next) => {
			this.globalStore.setManagerSearch(next.managerSearch);
			this.globalStore.setRuleManagerSearch(next.ruleManagerSearch);
			this.globalStore.setCollapsedPropertyGroups(next.collapsedPropertyGroups);
			const baseline = group.fileBase;
			const localBase = baseFromSettings(next, record.baseSnapshot, this.globalStore.settings.paletteTemplateId);
			const nextBase = mergeStudioBase(record.baseSnapshot, localBase, group.base).block;
			const localView = viewFromSettings(next, record.viewSnapshot);
			const liveConfig = this.liveConfig(record);
			const latestView = liveConfig ? nativeViewBlock(liveConfig) : record.viewSnapshot;
			const nextView = mergeStudioView(record.viewSnapshot, localView, latestView).block;
			const persistedView = await this.syncView(record, nextView);
			if (!persistedView && !equalValues(nextView, latestView)) throw new Error("View settings did not save. The dirty revision is retained for retry.");
			if (persistedView) record.viewSnapshot = structuredClone(persistedView);
			this.publishBase(group, nextBase, record);
			await this.queueBaseSync(group, { scope, owner: record.store, baseline, data: nextBase, file: record.file });
		});
		record = {
			store, scope, config, viewIdentity: nativeViewIdentity(config),
			group, scopes: new Set([scope]), file, released: false,
			baseSnapshot: structuredClone(base),
			viewSnapshot: structuredClone(view),
		};
		this.stores.set(config, store);
		this.storesByScope.set(scope, store);
		this.liveStores.add(store);
		this.recordsByStore.set(store, record);
		group.records.add(record);

		void this.hydrate(scope, record, fallback)
			.then(() => record.released ? undefined : this.initializePropertyIdentity(scope, config, store));
		return store;
	}

	/**
	 * Whether `config` shows the record's view. Obsidian replaces a view's config object each time it
	 * reads the Base file again, so a different object of the same named view in the same file still
	 * matches. A config without a name matches only itself.
	 */
	private matchesIdentity(record: StoreRecord, config: NativeViewConfig, file: TFile | null): boolean {
		if (record.file?.path !== file?.path) return false;
		const identity = nativeViewIdentity(config);
		if (!equalValues(record.viewIdentity, identity)) return false;
		return record.config === config || (typeof identity.name === 'string' && typeof identity.type === 'string');
	}

	/** The config that one of the record's scopes shows now, if that is still the record's view. */
	private liveConfig(record: StoreRecord): NativeViewConfig | null {
		for (const scope of record.scopes) {
			if (this.storesByScope.get(scope) !== record.store) continue;
			const config = getNativeViewConfig(this.app, scope) ?? record.config;
			if (this.matchesIdentity(record, config, getNativeBaseFile(this.app, scope))) return config;
		}
		return null;
	}

	/**
	 * Points a live record at the new config of its view, and takes in any change to the view's block
	 * that the file brought (another device, another editor), as `publishBase` does for the Base block.
	 */
	private rebindConfig(record: StoreRecord, config: NativeViewConfig): void {
		if (this.stores.get(record.config) === record.store) this.stores.delete(record.config);
		record.config = config;
		this.stores.set(config, record.store);
		const latest = nativeViewBlock(config);
		if (equalValues(latest, record.viewSnapshot)) return;
		const local = viewFromSettings(record.store.settings, record.viewSnapshot);
		const projected = mergeStudioView(record.viewSnapshot, local, latest).block;
		record.viewSnapshot = structuredClone(latest);
		const before = structuredClone(record.store.settings.rules);
		applyViewToSettings(record.store.settings, projected);
		if (!equalValues(before, record.store.settings.rules)) record.store.notify();
	}

	get liveStoreCount(): number { return this.liveStores.size; }
	get groupCount(): number { return this.groups.size; }
	async releaseScope(scope: HTMLElement): Promise<void> {
		const store = this.storesByScope.get(scope), record = store ? this.recordsByStore.get(store) : undefined;
		this.storesByScope.delete(scope); this.propertyContexts.delete(scope); this.canonicalProperties.delete(scope);
		if (!store || !record) return;
		record.scopes.delete(scope);
		if (record.scopes.size) { record.scope = record.scopes.values().next().value ?? record.scope; return; }
		record.released = true;
		const saved = await store.dispose();
		if (!saved) { new Notice("Closed Base settings are still dirty after a save failure. They are retained for retry."); return; }
		if (record.group.syncPromise) await record.group.syncPromise;
		if (record.group.pending.length) { new Notice("Closed Base settings are retained because their write is still pending or failed."); return; }
		this.finalizeReleasedRecord(record);
	}

	private finalizeReleasedRecord(record: StoreRecord): void {
		const store = record.store;
		if (!record.released || store.isDirty || this.recordsByStore.get(store) !== record) return;
		this.unsubscribers.get(store)?.(); this.unsubscribers.delete(store);
		if (this.stores.get(record.config) === store) this.stores.delete(record.config);
		this.liveStores.delete(store); this.recordsByStore.delete(store); record.group.records.delete(record);
		if (!record.group.records.size && !record.group.pending.length && !record.group.syncPromise) for (const [key, group] of this.groups) if (group === record.group) this.groups.delete(key);
	}

	getPersistenceState(scope: HTMLElement): VisualPersistenceState {
		const store = this.storesByScope.get(scope);
		return (store ? this.storePersistenceStates.get(store) : this.persistenceStates.get(scope)) ?? { status: 'saved' };
	}

	private setPersistenceState(scope: HTMLElement, state: VisualPersistenceState, owner?: SettingsStore): void {
		if (owner) this.storePersistenceStates.set(owner, state);
		if (!owner || this.storesByScope.get(scope) === owner) this.persistenceStates.set(scope, state);
	}

	resolvePropertyId(scope: HTMLElement, propertyId: string): string {
		const native = resolveNativePropertyId(this.app, scope, propertyId) ?? propertyId.trim();
		const aliases = this.canonicalProperties.get(scope);
		return aliases?.get(propertyId) ?? aliases?.get(native) ?? native;
	}

	async propertyIdsForScope(
		scope: HTMLElement,
		fallback: readonly string[] = [],
	): Promise<ReadonlySet<string>> {
		const context = await this.propertyContext(scope);
		const ids = new Set(context.listPropertyIds);
		for (const propertyId of context.referencedPropertyIds) {
			if (!context.nonListPropertyIds.has(propertyId)) ids.add(propertyId);
		}
		for (const propertyId of getNativePropertyIds(this.app, scope)) {
			if (getNativePropertyKind(this.app, scope, propertyId) === 'list') {
				ids.add(resolveWithAliases(context.aliases, propertyId));
			}
		}
		for (const propertyId of fallback) {
			if (getNativePropertyKind(this.app, scope, propertyId) === 'list') {
				ids.add(resolveWithAliases(context.aliases, propertyId));
			}
		}
		return ids;
	}

	/** Every canonical property declared or referenced by any view in the current Base. */
	async rulePropertyIdsForScope(
		scope: HTMLElement,
		fallback: readonly string[] = [],
	): Promise<ReadonlySet<string>> {
		const context = await this.propertyContext(scope);
		const ids = new Set<string>();
		for (const propertyId of context.definedPropertyIds) ids.add(propertyId);
		for (const propertyId of context.referencedPropertyIds) ids.add(propertyId);
		for (const propertyId of getNativePropertyIds(this.app, scope)) {
			ids.add(resolveWithAliases(context.aliases, propertyId));
		}
		for (const propertyId of fallback) {
			ids.add(resolveWithAliases(context.aliases, propertyId));
		}
		return ids;
	}

	/** Each column's style in every view: the `style` of each property in the Base's block. */
	getBaseColumnAppearances(scope: HTMLElement): Record<string, unknown> {
		const config = getNativeViewConfig(this.app, scope);
		const store = config ? this.stores.get(config) : undefined;
		const base = store
			? this.recordsByStore.get(store)?.group.base
			: readStudioBase({ views: [{ [LEGACY_BASE_VISUALS_KEY]: config?.get(LEGACY_BASE_VISUALS_KEY) }] });
		return studioBaseAppearances(base ?? {});
	}

	/** Saves a column's style for every view (`null` removes it). */
	setBaseColumnAppearance(scope: HTMLElement, propertyId: string, value: unknown): boolean {
		const config = getNativeViewConfig(this.app, scope);
		if (!config) return false;
		const store = this.forScope(scope);
		const record = this.recordsByStore.get(store);
		if (!record) return false;
		const baseline = record.group.fileBase;
		const base = structuredClone(record.group.base);
		const property: StudioProperty = { ...base.properties?.[propertyId] };
		const style = value === null ? null : storedColumnAppearance(normalizeColumnAppearance(value));
		if (style) property.style = style;
		else delete property.style;
		base.properties = { ...base.properties, [propertyId]: property };
		this.publishBase(record.group, base);
		void this.queueBaseSync(record.group, { scope, owner: record.store, baseline, data: base, file: record.file }).catch(() => undefined);
		return true;
	}

	getViewColumnAppearances(scope: HTMLElement): Record<string, unknown> {
		const config = getNativeViewConfig(this.app, scope);
		const store = config ? this.stores.get(config) : undefined;
		const record = store ? this.recordsByStore.get(store) : undefined;
		return studioViewAppearances(record?.viewSnapshot ?? {});
	}

	hasViewColumnAppearance(scope: HTMLElement, propertyId: string): boolean {
		return Object.prototype.hasOwnProperty.call(this.getViewColumnAppearances(scope), propertyId);
	}

	/**
	 * Saves a column's style for this view only (`null` removes it). A default style is kept as an
	 * empty one: it turns the Base's style off in this view.
	 */
	setViewColumnAppearance(scope: HTMLElement, propertyId: string, value: unknown): boolean {
		const store = this.forScope(scope);
		const record = this.recordsByStore.get(store);
		if (!record) return false;
		const baseline = structuredClone(record.viewSnapshot);
		const next = structuredClone(baseline);
		const column = { ...next.columns?.[propertyId] };
		if (value === null) delete column.style;
		else column.style = storedColumnAppearance(normalizeColumnAppearance(value)) ?? {};
		next.columns = { ...next.columns, [propertyId]: column };
		record.viewSnapshot = compactStudioView(next);
		void this.syncView(record, record.viewSnapshot, baseline).then((persisted) => {
			record.viewSnapshot = structuredClone(persisted ?? baseline);
		});
		return true;
	}

	async dispose(): Promise<void> {
		for (const unsubscribe of this.unsubscribers.values()) unsubscribe();
		this.unsubscribers.clear();
		await Promise.all([...this.liveStores].map((store) => store.flush()));
		await Promise.all([...this.groups.values()].flatMap((group) =>
			group.syncPromise ? [group.syncPromise] : []));
		this.liveStores.clear();
		this.recordsByStore.clear();
		this.groups.clear();
	}

	/**
	 * Reads the Base's block from the file and rebases this view's unsaved choices onto it. Nothing
	 * is written: a Base with the older blocks is moved into `basesStudio` on its next edit.
	 */
	private async hydrate(
		scope: HTMLElement,
		record: StoreRecord,
		fallback: StudioBase,
	): Promise<void> {
		const stored = await this.readBaseData(record.file);
		if (record.released || this.recordsByStore.get(record.store) !== record) return;
		record.store.setDeclaredOptions(stored.declared);
		const group = record.group;
		if (stored.data) group.fileBase = structuredClone(stored.data);
		const local = baseFromSettings(
			record.store.settings,
			record.baseSnapshot,
			this.globalStore.settings.paletteTemplateId,
		);
		const hydrated = mergeStudioBase(record.baseSnapshot, local, stored.data ?? group.base ?? fallback).block;
		this.publishBase(group, hydrated, record);
	}

	private getOrCreateGroup(
		scope: HTMLElement,
		config: NativeViewConfig,
		initial: StudioBase,
	): BaseStoreGroup {
		const file = getNativeBaseFile(this.app, scope);
		const key: BaseGroupKey = file?.path ? `file:${file.path}` : config;
		const existing = this.groups.get(key);
		if (existing) return existing;
		const group: BaseStoreGroup = {
			base: structuredClone(initial),
			fileBase: structuredClone(initial),
			records: new Set(),
			pending: [],
			syncPromise: null,
		};
		this.groups.set(key, group);
		return group;
	}

	private publishBase(
		group: BaseStoreGroup,
		data: StudioBase,
		source?: StoreRecord,
	): void {
		group.base = structuredClone(data);
		for (const record of group.records) {
			if (record.released) continue;
			const before = structuredClone(record.store.settings);
			if (record === source) {
				record.baseSnapshot = structuredClone(data);
				applyBaseToSettings(record.store.settings, data, this.globalStore.settings.paletteTemplateId);
				if (!equalValues(before, record.store.settings)) record.store.notify();
				continue;
			}
			const local = baseFromSettings(
				record.store.settings,
				record.baseSnapshot,
				this.globalStore.settings.paletteTemplateId,
			);
			const projected = mergeStudioBase(record.baseSnapshot, local, data).block;
			record.baseSnapshot = structuredClone(data);
			applyBaseToSettings(record.store.settings, projected, this.globalStore.settings.paletteTemplateId);
			if (!equalValues(before, record.store.settings)) record.store.notify();
		}
	}

	private queueBaseSync(group: BaseStoreGroup, change: BaseChange): Promise<void> {
		group.pending.push({
			scope: change.scope,
			owner: change.owner,
			file: change.file === undefined ? getNativeBaseFile(this.app, change.scope) : change.file,
			baseline: structuredClone(change.baseline),
			data: structuredClone(change.data),
		});
		if (!group.syncPromise) {
			group.syncPromise = this.drainBaseSync(group).finally(() => {
				group.syncPromise = null;
				// Let the SettingsStore finish its immutable revision before releasing a retried closed scope.
				if (!group.pending.length) window.setTimeout(() => { for (const record of [...group.records]) this.finalizeReleasedRecord(record); }, 0);
			});
		}
		return group.syncPromise;
	}

	private async drainBaseSync(group: BaseStoreGroup): Promise<void> {
		for (let change = group.pending.shift(); change; change = group.pending.shift()) {
			const persisted = await this.syncBase(change);
			if (!persisted) {
				const state = (change.owner ? this.storePersistenceStates.get(change.owner) : undefined) ?? this.getPersistenceState(change.scope);
				if (state.status === "failed" || state.status === "conflict" || state.status === "read-only") { group.pending.unshift(change); throw new Error("Base settings did not save. The dirty revision is retained for retry."); }
				continue;
			}
			group.fileBase = structuredClone(persisted);
			// The file now holds this change; changes still queued are shown on top of it.
			if (!group.pending.length) this.publishBase(group, persisted);
		}
	}

	private async initializePropertyIdentity(
		scope: HTMLElement,
		_config: NativeViewConfig,
		_store: SettingsStore,
	): Promise<void> {
		const context = await this.propertyContext(scope);
		if (this.storesByScope.get(scope) !== _store) return;
		this.canonicalProperties.set(scope, context.aliases);
		_store.rekeyProperties(
			(propertyId) => resolveWithAliases(context.aliases, propertyId),
			false,
		);
	}

	private propertyContext(scope: HTMLElement): Promise<BasePropertyContext> {
		const existing = this.propertyContexts.get(scope);
		if (existing) return existing;
		const pending = loadBasePropertyContext(this.app, scope);
		this.propertyContexts.set(scope, pending);
		return pending;
	}

	/** The Base's block in the file, and the options its select columns declare (for their labels). */
	private async readBaseData(file: TFile | null): Promise<{
		data: StudioBase | null;
		declared: Record<string, StudioOption[]>;
	}> {
		const none = { data: null, declared: {} };
		if (!file || !this.app.vault?.cachedRead) return none;
		try {
			const parsed = parseYaml(await this.app.vault.cachedRead(file)) as Record<string, unknown> | null;
			if (!parsed) return none;
			// A file with no block in either form has nothing saved yet (the view's own copy stands).
			const saved = STUDIO_KEY in parsed || LEGACY_ROOT_KEYS.some((key) => key in parsed) ||
				(Array.isArray(parsed.views) && parsed.views.some((view) => isRecord(view) && LEGACY_BASE_VISUALS_KEY in view));
			const data = readStudioBase(parsed);
			const declared = nativeDeclaredOptions(parsed.properties);
			for (const [propertyId, property] of Object.entries(data.properties ?? {})) {
				if (!isRecord(property) || !isOptionType(property.type)) continue;
				declared[propertyId] = mergeDeclaredOptions(studioOptions(property), declared[propertyId] ?? []);
			}
			return { data: saved ? data : null, declared };
		} catch {
			return none;
		}
	}

	/**
	 * Follows edits to open Bases made elsewhere (BaseStudio, sync, another window): each open view
	 * rebases its unsaved choices onto the file and reloads the declared options.
	 */
	watch(registerEvent: (eventRef: EventRef) => void): void {
		if (!this.app.vault?.on) return;
		registerEvent(this.app.vault.on('modify', (file) => {
			const group = this.groups.get(`file:${file.path}`);
			if (!group) return;
			for (const record of group.records) if (!record.released) void this.hydrate(record.scope, record, group.base);
		}));
	}

	private async syncBase({ scope, owner, baseline, data, file: retainedFile }: BaseChange): Promise<StudioBase | null> {
		const file = retainedFile === undefined ? getNativeBaseFile(this.app, scope) : retainedFile;
		if (!file || !this.app.vault?.process) return null;
		this.setPersistenceState(scope, { status: 'pending' }, owner);
		try {
			let result: BlockWriteResult<StudioBase> | null = null;
			await this.app.vault.process(file, (source) => {
				result = writeStudioBase(source, baseline, data);
				return result.source;
			});
			return this.settle(scope, file.path, result, 'Reopen the Base and try again.', owner);
		} catch (error) {
			const reason = errorMessage(error);
			this.setPersistenceState(scope, { status: 'failed', reason }, owner);
			new Notice(`Bases Visuals could not save ${file.path}: ${reason}`);
			return null;
		}
	}
	/** Records how a write ended and tells the user when it did not save. */
	private settle<T>(
		scope: HTMLElement,
		path: string,
		result: BlockWriteResult<T> | null,
		conflictAdvice = '',
		owner?: SettingsStore,
	): T | null {
		if (!result) return null;
		if (result.status === 'read-only') {
			this.setPersistenceState(scope, { status: 'read-only', reason: result.reason }, owner);
			new Notice(`Bases Visuals did not save ${path}: ${result.reason}.`);
			return null;
		}
		if (result.status === 'conflict') {
			this.setPersistenceState(scope, { status: 'conflict', paths: result.paths }, owner);
			new Notice(
				`Bases Visuals did not save ${path}: conflicting changes in ${result.paths.join(', ')}.${conflictAdvice ? ` ${conflictAdvice}` : ''}`,
			);
			return null;
		}
		this.setPersistenceState(scope, { status: 'saved' }, owner);
		return result.persisted;
	}

	private async syncView(
		record: StoreRecord,
		data: StudioView,
		baseline: StudioView = record.viewSnapshot,
	): Promise<StudioView | null> {
		const file = record.file;
		if (!file || !this.app.vault?.process) {
			// Without the file, the view's own config holds the block; the older keys go, unless one
			// was saved by a newer version.
			const config = this.liveConfig(record);
			if (!config) throw new Error("The original view is no longer available. Its dirty settings are retained.");
			const configView: Record<string, unknown> = {};
			for (const key of [STUDIO_KEY, ...LEGACY_VIEW_KEYS]) configView[key] = config.get(key);
			const newer = newerBlockReason({ views: [configView] });
			if (newer) return this.settle(record.scope, 'this view', { status: 'read-only', source: '', reason: newer }, '', record.store);
			const compact = compactStudioView(data);
			config.set(STUDIO_KEY, Object.keys(compact).length ? compact : null);
			for (const key of LEGACY_VIEW_KEYS) if (config.get(key) !== undefined) config.set(key, null);
			return compact;
		}
		this.setPersistenceState(record.scope, { status: 'pending' }, record.store);
		try {
			let result: BlockWriteResult<StudioView> | null = null;
			await this.app.vault.process(file, (source) => {
				const parsed = safeParseRecord(source);
				if (!parsed) {
					result = { status: 'read-only', source, reason: 'the Base document is malformed' };
					return source;
				}
				const viewIndex = findViewIndex(parsed.views, record);
				if (viewIndex < 0) {
					result = { status: 'read-only', source, reason: 'the active native view could not be identified uniquely' };
					return source;
				}
				result = writeStudioView(source, viewIndex, baseline, data);
				return result.source;
			});
			return this.settle(record.scope, file.path, result, '', record.store);
		} catch (error) {
			const reason = errorMessage(error);
			this.setPersistenceState(record.scope, { status: 'failed', reason }, record.store);
			new Notice(`Bases Visuals could not save ${file.path}: ${reason}`);
			return null;
		}
	}
}

function scopedSettings(
	global: BasesPillColorsSettings,
	base: StudioBase,
	view: StudioView,
): BasesPillColorsSettings {
	return {
		...structuredClone(DEFAULT_SETTINGS),
		options: studioOverrides(base),
		paletteTemplateId: studioPalette(base) ?? global.paletteTemplateId,
		knownProperties: {},
		propertyStrategies: studioStrategies(base),
		rules: [...studioRules(base, 'base'), ...studioRules(view, 'view')],
		scaleRules: [...studioScaleRules(base, 'base'), ...studioScaleRules(view, 'view')],
		managerSearch: global.managerSearch,
		collapsedPropertyGroups: [...global.collapsedPropertyGroups],
		ruleManagerSearch: global.ruleManagerSearch,
		layoutPresets: [],
		lastColumnWidthPreset: global.lastColumnWidthPreset,
	};
}

/**
 * The Base's block with the choices in `settings` written over `current`: the palette, each
 * value's colour (on the property's options), each property's pill strategy and the Base rules.
 * What the settings do not hold (types, labels, styles, unknown keys) stays as it is, and a choice
 * that did not change keeps its stored form.
 */
function baseFromSettings(
	settings: BasesPillColorsSettings,
	current: StudioBase,
	globalPaletteTemplateId: BasesPillColorsSettings['paletteTemplateId'],
): StudioBase {
	const block = structuredClone(current);
	if (settings.paletteTemplateId !== (studioPalette(current) ?? globalPaletteTemplateId)) {
		if (settings.paletteTemplateId === globalPaletteTemplateId) delete block.palette;
		else block.palette = settings.paletteTemplateId;
	}
	const colors = new Map<string, Map<string, string>>();
	for (const option of Object.values(settings.options)) {
		if (!option.override) continue;
		const property = colors.get(option.propertyId) ?? new Map<string, string>();
		property.set(option.value, overrideOptionColor(option.override));
		colors.set(option.propertyId, property);
	}
	const ids = new Set([
		...Object.keys(block.properties ?? {}),
		...colors.keys(),
		...Object.keys(settings.propertyStrategies),
	]);
	const properties: Record<string, StudioProperty> = {};
	for (const id of ids) {
		const record: StudioProperty = { ...block.properties?.[id] };
		const options = withColors(record, colors.get(id) ?? new Map());
		if (options.length) record.options = options;
		else delete record.options;
		const strategy = settings.propertyStrategies[id];
		if (!equalValues(pillsStrategy(record.pills), strategy)) {
			const unknown: Record<string, unknown> = { ...(isRecord(record.pills) ? record.pills : {}) };
			for (const key of ['mode', 'preset', 'style', 'wrap']) delete unknown[key];
			const pills = { ...unknown, ...strategyPills(strategy) };
			if (Object.keys(pills).length) record.pills = pills;
			else delete record.pills;
		}
		if (Object.keys(record).length) properties[id] = record;
	}
	block.properties = properties;
	writeRules(block, current, settings, 'base');
	return block;
}

/**
 * A property's options with each value's colour from `colors` (value → preset, hex or `none`):
 * a colour on an option that has none is set, a colour gone is removed, and a coloured value with
 * no option is added. An option left with only its value is dropped unless the property's type
 * declares options.
 */
function withColors(record: StudioProperty, colors: ReadonlyMap<string, string>): StudioOption[] {
	const wanted = new Map(colors);
	const list: unknown[] = Array.isArray(record.options) ? record.options : [];
	const options = list.flatMap((item): StudioOption[] => {
		const value = typeof item === 'string' ? item : isRecord(item) ? item.value : undefined;
		if (typeof value !== 'string') return [item as StudioOption];
		const color = wanted.get(value);
		wanted.delete(value);
		const stored = isRecord(item) ? item.color : undefined;
		if (equalValues(optionColorOverride(stored), color === undefined ? undefined : optionColorOverride(color)))
			return [item as StudioOption];
		const option: Record<string, unknown> = isRecord(item) ? { ...item } : { value };
		if (color === undefined) delete option.color;
		else option.color = color;
		if (!isOptionType(record.type) && Object.keys(option).length === 1) return [];
		return [option as StudioOption];
	});
	for (const [value, color] of wanted) options.push({ value, color });
	return options;
}

function applyBaseToSettings(
	settings: BasesPillColorsSettings,
	base: StudioBase,
	globalPaletteTemplateId: BasesPillColorsSettings['paletteTemplateId'],
): void {
	const viewRules = settings.rules.filter((rule) => rule.scope === 'view');
	settings.paletteTemplateId = studioPalette(base) ?? globalPaletteTemplateId;
	const transientOptions = Object.fromEntries(
		Object.entries(settings.options).filter(([, option]) => option.override === undefined),
	);
	settings.options = { ...transientOptions, ...studioOverrides(base) };
	settings.propertyStrategies = studioStrategies(base);
	settings.rules = [...studioRules(base, 'base'), ...viewRules];
	settings.scaleRules = [
		...studioScaleRules(base, 'base'),
		...settings.scaleRules.filter((scale) => scale.scope === 'view'),
	];
}

/** Replaces the view rules in `settings` with the rules of the view's block. */
function applyViewToSettings(settings: BasesPillColorsSettings, view: StudioView): void {
	settings.rules = [...settings.rules.filter((rule) => rule.scope !== 'view'), ...studioRules(view, 'view')];
	settings.scaleRules = [
		...settings.scaleRules.filter((scale) => scale.scope !== 'view'),
		...studioScaleRules(view, 'view'),
	];
}

/** The view's block with the view rules in `settings` written over `current`. */
function viewFromSettings(settings: BasesPillColorsSettings, current: StudioView): StudioView {
	const block = structuredClone(current);
	writeRules(block, current, settings, 'view');
	return block;
}

/**
 * Writes the rules and colour scales of one scope into `block.rules`, which holds both kinds.
 * Nothing is written when neither changed, so a block keeps its stored form.
 */
function writeRules(
	block: StudioBase | StudioView,
	current: StudioBase | StudioView,
	settings: BasesPillColorsSettings,
	scope: 'base' | 'view',
): void {
	const rules = settings.rules.filter((rule) => rule.scope === scope);
	const scales = settings.scaleRules.filter((scale) => scale.scope === scope);
	if (equalValues(studioRules(current, scope), rules) && equalValues(studioScaleRules(current, scope), scales)) return;
	block.rules = storedScaleRules(storedRules(current.rules, rules), scales);
}

interface BasePropertyContext {
	aliases: Map<string, string>;
	definedPropertyIds: Set<string>;
	listPropertyIds: Set<string>;
	nonListPropertyIds: Set<string>;
	referencedPropertyIds: Set<string>;
}

async function loadBasePropertyContext(app: App, scope: HTMLElement): Promise<BasePropertyContext> {
	const aliases = new Map<string, string>();
	const definedPropertyIds = new Set<string>();
	const listPropertyIds = new Set<string>();
	const nonListPropertyIds = new Set<string>();
	const nativeIds = getNativePropertyIds(app, scope);
	for (const propertyId of nativeIds) {
		aliases.set(propertyId, propertyId);
		const displayName = getNativePropertyDisplayName(app, scope, propertyId);
		if (displayName) aliases.set(displayName, propertyId);
	}

	const file = getNativeBaseFile(app, scope);
	if (!file || !app.vault?.cachedRead) {
		return { aliases, definedPropertyIds, listPropertyIds, nonListPropertyIds, referencedPropertyIds: new Set() };
	}
	try {
		const parsed = parseYaml(await app.vault.cachedRead(file)) as Record<string, unknown> | null;
		if (!parsed) return { aliases, definedPropertyIds, listPropertyIds, nonListPropertyIds, referencedPropertyIds: new Set() };
		const definitions = isRecord(parsed.properties) ? parsed.properties : {};
		const lowerAliases = new Map<string, string | null>();
		for (const [name, definition] of Object.entries(definitions)) {
			const canonical = canonicalPropertyId(name);
			definedPropertyIds.add(canonical);
			registerAlias(aliases, lowerAliases, name, canonical);
			registerAlias(aliases, lowerAliases, canonical, canonical);
			if (isRecord(definition) && typeof definition.displayName === 'string') {
				registerAlias(aliases, lowerAliases, definition.displayName, canonical);
			}
			if (isListDefinition(definition)) listPropertyIds.add(canonical);
			else if (isTypedDefinition(definition)) nonListPropertyIds.add(canonical);
		}
		for (const [alias, canonical] of lowerAliases) {
			if (canonical) aliases.set(alias, canonical);
		}
		for (const alias of [...aliases.keys()]) {
			const canonical = lowerAliases.get(alias.replace(/^note\./, '').toLocaleLowerCase());
			if (canonical) aliases.set(alias, canonical);
		}
		for (const [alias, canonical] of [...aliases]) {
			aliases.set(`note.${alias}`.replace(/^note\.note\./, 'note.'), canonical);
		}
		const referencedPropertyIds = new Set(
			collectViewPropertyReferences(parsed.views).map((propertyId) =>
				resolveWithAliases(aliases, canonicalPropertyId(propertyId))),
		);
		return { aliases, definedPropertyIds, listPropertyIds, nonListPropertyIds, referencedPropertyIds };
	} catch {
		return { aliases, definedPropertyIds, listPropertyIds, nonListPropertyIds, referencedPropertyIds: new Set() };
	}
}


/**
 * The options a Base declares in its native `properties` block, keyed by canonical property ID.
 * They are read in two forms: a map of value to colour (`done: green`) or a list of values or
 * `{ value, color }` records. Nothing is written back.
 */
function nativeDeclaredOptions(definitions: unknown): Record<string, StudioOption[]> {
	const declared: Record<string, StudioOption[]> = {};
	if (!isRecord(definitions)) return declared;
	for (const [name, definition] of Object.entries(definitions)) {
		if (!isRecord(definition)) continue;
		const options = nativeOptions(definition.options);
		if (options.length) declared[canonicalPropertyId(name)] = options;
	}
	return declared;
}

function nativeOptions(raw: unknown): StudioOption[] {
	if (Array.isArray(raw)) return studioOptions({ options: raw }).map(nativeOptionColor);
	if (!isRecord(raw)) return [];
	return Object.entries(raw).flatMap(([value, color]): StudioOption[] => {
		if (!value) return [];
		return [nativeOptionColor(typeof color === 'string' && color ? { value, color } : { value })];
	});
}

/** British spelling of a colour name, which the shared palette names only as `gray`. */
function nativeOptionColor(option: StudioOption): StudioOption {
	return typeof option.color === 'string' && option.color.trim().toLocaleLowerCase() === 'grey'
		? { ...option, color: 'gray' }
		: option;
}

/** The `basesStudio` options, then the native ones it does not list. */
function mergeDeclaredOptions(studio: StudioOption[], native: StudioOption[]): StudioOption[] {
	const values = new Set(studio.map((option) => option.value));
	return [...studio, ...native.filter((option) => !values.has(option.value))];
}

function isListDefinition(value: unknown): boolean {
	if (!isRecord(value)) return false;
	if (isRecord(value.options) || Array.isArray(value.options)) return true;
	if (typeof value.type !== 'string') return false;
	return ['select', 'multi', 'multiselect', 'list', 'tags'].includes(value.type.toLocaleLowerCase());
}

function isTypedDefinition(value: unknown): boolean {
	return isRecord(value) && typeof value.type === 'string';
}

function collectViewPropertyReferences(value: unknown): string[] {
	if (!Array.isArray(value)) return [];
	const references = new Set<string>();
	const visit = (candidate: unknown, key?: string): void => {
		if (typeof candidate === 'string') {
			if (key === 'property' || key === 'order') references.add(candidate);
			return;
		}
		if (Array.isArray(candidate)) {
			for (const item of candidate) visit(item, key);
			return;
		}
		if (!isRecord(candidate)) return;
		if (key === 'order') {
			const id = typeof candidate.id === 'string'
				? candidate.id
				: typeof candidate.property === 'string' ? candidate.property : '';
			if (id) references.add(id);
		}
		for (const [childKey, child] of Object.entries(candidate)) {
			if (childKey === 'order' || childKey === 'property') visit(child, childKey);
			else if (childKey === 'sort' || childKey === 'groupBy') visit(child);
		}
	};
	for (const view of value) visit(view);
	return [...references];
}

function registerAlias(
	aliases: Map<string, string>,
	lowerAliases: Map<string, string | null>,
	alias: string,
	canonical: string,
): void {
	const trimmed = alias.trim();
	if (!trimmed) return;
	aliases.set(trimmed, canonical);
	const lower = trimmed.toLocaleLowerCase();
	const existing = lowerAliases.get(lower);
	lowerAliases.set(lower, existing === undefined || existing === canonical ? canonical : null);
}

function resolveWithAliases(aliases: Map<string, string>, propertyId: string): string {
	const trimmed = propertyId.trim();
	return aliases.get(trimmed)
		?? aliases.get(trimmed.replace(/^note\./, ''))
		?? aliases.get(trimmed.toLocaleLowerCase())
		?? aliases.get(trimmed.replace(/^note\./, '').toLocaleLowerCase())
		?? trimmed;
}





















function safeParseRecord(source: string): Record<string, unknown> | null {
	const read = readYamlMap(source, []);
	return read.status === 'present' ? read.value : null;
}


function findViewIndex(views: unknown, record: StoreRecord): number {
	if (!Array.isArray(views)) return -1;
	const candidates = views as unknown[];
	const records = candidates.map((view, index) => ({ view, index }))
		.filter((entry): entry is { view: Record<string, unknown>; index: number } => isRecord(entry.view));
	const snapshot = record.viewSnapshot;
	if (typeof snapshot.id === 'string') {
		const byId = records.filter(({ view }) => readStudioView(view).id === snapshot.id);
		if (byId.length === 1) return byId[0]?.index ?? -1;
	}
	if (Object.keys(snapshot).length) {
		const byBlock = records.filter(({ view }) => equalValues(compactStudioView(readStudioView(view)), snapshot));
		if (byBlock.length === 1) return byBlock[0]?.index ?? -1;
	}
	const { name, type } = record.viewIdentity;
	const byNativeIdentity = records.filter(({ view }) =>
		(typeof name !== 'string' || view.name === name) &&
		(typeof type !== 'string' || view.type === type));
	if (byNativeIdentity.length === 1) return byNativeIdentity[0]?.index ?? -1;
	return records.length === 1 ? records[0]?.index ?? -1 : -1;
}

function errorMessage(error: unknown): string {
	return error instanceof Error && error.message ? error.message : 'unknown error';
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}
