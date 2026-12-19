import { parsePropertyId, type App, type BasesPropertyId, type TFile, type WorkspaceLeaf } from 'obsidian';
import {
	DEFAULT_COLUMN_APPEARANCE,
	LEGACY_VIEW_KEYS,
	normalizeColumnAppearance,
	readStudioView,
	STUDIO_KEY,
	studioViewAppearances,
	type StudioView,
	readRowHeight,
	resolveColumnAppearance,
	type ColumnAppearance,
	scaleNumber,
	type ColumnTone,
	ROW_HEIGHT_LABELS,
	ROW_HEIGHTS as CONTRACT_ROW_HEIGHTS,
	storedRowHeight,
} from '@gabrielbacha/bases-contract';
import type { StoredRowHeight } from './types';

/** Row heights from the shared contract; short, the native default, is stored as absent (''). */
export type NativeRowHeight = StoredRowHeight;
export const ROW_HEIGHTS: ReadonlyArray<{ value: NativeRowHeight; label: string }> = CONTRACT_ROW_HEIGHTS.map(
	(height) => ({ value: storedRowHeight(height) ?? '', label: ROW_HEIGHT_LABELS[height] }),
);

export const COLUMN_WIDTH_PRESETS = [
	{ width: 100, label: 'Compact' },
	{ width: 160, label: 'Standard' },
	{ width: 240, label: 'Wide' },
	{ width: 300, label: 'Maximum' },
] as const;

export type ColumnWidthScope = 'unset' | 'all';

/** A column's text style, read and resolved by the shared contract (as BaseStudio does). */
export type ColumnTextTone = ColumnTone;
export type NativeColumnAppearance = ColumnAppearance;
export { DEFAULT_COLUMN_APPEARANCE, normalizeColumnAppearance };

export interface NativeViewConfig {
	/** The view's name and type are fields of Obsidian's config, not keys that `get` reads. */
	name?: unknown;
	type?: unknown;
	groupBy?: { property?: unknown };
	get(key: string): unknown;
	set(key: string, value: unknown): void;
	getOrder?(): unknown[];
	getDisplayName?(propertyId: string): unknown;
}

/** Which view of a Base a config belongs to: its name and type in the Base file. */
export function nativeViewIdentity(config: NativeViewConfig): { name: unknown; type: unknown } {
	return { name: config.name ?? config.get('name'), type: config.type ?? config.get('type') };
}

/**
 * A view's `basesStudio` block, from its native config (read from the older view blocks when the
 * Base was not yet migrated, by the shared contract).
 */
export function nativeViewBlock(config: NativeViewConfig | null | undefined): StudioView {
	if (!config) return {};
	const view: Record<string, unknown> = {};
	for (const key of [STUDIO_KEY, ...LEGACY_VIEW_KEYS]) {
		const value = config.get(key);
		if (value !== undefined && value !== null) view[key] = value;
	}
	return readStudioView(view);
}

interface NativeTableView {
	type: string;
	path?: unknown;
	containerEl: HTMLElement;
	config: NativeViewConfig;
	createFileForView?: (
		baseFileName?: string,
		frontmatterProcessor?: (frontmatter: Record<string, unknown>) => void,
	) => Promise<void>;
	data?: {
		properties?: unknown[];
		data?: unknown[];
		groupedData?: unknown[];
	};
	columnInfo?: Record<string, NativeColumnInfo>;
	minColWidth?: number;
	maxColWidth?: number;
	updateVirtualDisplay?: () => void;
	saveColumnSizes?: () => void;
	header?: { cells?: NativeHeaderCell[] };
}

interface NativeHeaderCell {
	prop: string;
	el: HTMLElement;
}

export interface NativeColumnHeader {
	propertyId: string;
	element: HTMLElement;
}

export type NativePropertyKind = 'list' | 'non-list' | 'unknown';

interface NativeColumnInfo {
	headerWidth: number;
	contentWidth: number;
	customWidth: number;
}

interface NativeResultEntry {
	file?: TFile;
	getValue(propertyId: string): unknown;
}

interface NativeResultGroup {
	entries?: unknown[];
}

interface ListLikeValue {
	length(): number;
	get(index: number): unknown;
}

interface TextLikeValue {
	toString(): string;
}

const VIEW_CACHE = new WeakMap<HTMLElement, NativeTableView>();

export function getNativeRowHeight(app: App, scope: HTMLElement): NativeRowHeight {
	return storedRowHeight(readRowHeight(findNativeTableView(app, scope)?.config.get('rowHeight'))) ?? '';
}

export function setNativeRowHeight(
	app: App,
	scope: HTMLElement,
	value: NativeRowHeight,
): boolean {
	const view = findNativeTableView(app, scope);
	if (!view) return false;
	view.config.set('rowHeight', value || null);
	return true;
}

export function resetNativeColumnWidths(app: App, scope: HTMLElement): boolean {
	const view = findNativeTableView(app, scope);
	const properties = nativeProperties(view);
	if (!view?.columnInfo || !view.updateVirtualDisplay || properties.length === 0) return false;
	for (const property of properties) {
		const info = view.columnInfo[property];
		if (!info) continue;
		info.customWidth = 0;
		info.contentWidth = 0;
	}
	view.updateVirtualDisplay();
	if (view.saveColumnSizes) view.saveColumnSizes();
	else view.config.set('columnSize', null);
	return true;
}

export function applyNativeColumnWidthPreset(
	app: App,
	scope: HTMLElement,
	requestedWidth: number,
	applyTo: ColumnWidthScope,
	initiallyUnset?: ReadonlySet<string>,
): boolean {
	const view = findNativeTableView(app, scope);
	const properties = nativeProperties(view);
	if (!view?.columnInfo || !view.updateVirtualDisplay || properties.length === 0) return false;
	const min = finiteOr(view.minColWidth, cssNumber(view.containerEl, '--bases-table-column-min-width', 40));
	const max = finiteOr(view.maxColWidth, cssNumber(view.containerEl, '--bases-table-column-max-width', 300));
	const width = Math.round(Math.min(max, Math.max(min, requestedWidth)));
	let changed = false;
	for (const property of properties) {
		const info = view.columnInfo[property];
		const eligibleWhenUnset = initiallyUnset ? initiallyUnset.has(property) : (info?.customWidth ?? 0) === 0;
		if (!info || (applyTo === 'unset' && !eligibleWhenUnset)) continue;
		info.customWidth = width;
		changed = true;
	}
	if (!changed) return true;
	view.updateVirtualDisplay();
	saveNativeColumnSizes(view, properties);
	return true;
}

export function getNativeUnsetColumnProperties(
	app: App,
	scope: HTMLElement,
	selectedWidth?: number | null,
): string[] {
	const view = findNativeTableView(app, scope);
	if (!view) return [];
	return nativeProperties(view).filter((property) => {
		const currentWidth = view.columnInfo?.[property]?.customWidth ?? 0;
		if (currentWidth === 0) return true;
		return selectedWidth !== null && selectedWidth !== undefined && currentWidth === selectedWidth;
	});
}

export function getNativeColumnWidthState(
	app: App,
	scope: HTMLElement,
): { custom: number; total: number } {
	const view = findNativeTableView(app, scope);
	const properties = nativeProperties(view);
	return {
		custom: properties.filter((property) => (view?.columnInfo?.[property]?.customWidth ?? 0) > 0).length,
		total: properties.length,
	};
}

export function getNativeColumnWidths(app: App, scope: HTMLElement): Record<string, number> {
	const view = findNativeTableView(app, scope);
	const widths: Record<string, number> = {};
	for (const property of nativeProperties(view)) {
		widths[property] = view?.columnInfo?.[property]?.customWidth ?? 0;
	}
	return widths;
}

export function getNativeColumnHeaders(app: App, scope: HTMLElement): NativeColumnHeader[] {
	const view = findNativeTableView(app, scope);
	const nativeHeaders = view?.header?.cells?.flatMap((cell) =>
		typeof cell.prop === 'string' && isHTMLElement(cell.el)
			? [{ propertyId: resolvePropertyId(view, cell.prop, cell.el) ?? cell.prop, element: cell.el }]
			: []) ?? [];
	if (nativeHeaders.length > 0) return nativeHeaders;

	// Useful for DOM fixtures and defensive compatibility if Obsidian ever
	// exposes property IDs directly on header cells.
	return [...scope.querySelectorAll<HTMLElement>(
		'.bases-thead .bases-td[data-property], .bases-thead [data-property].bases-table-header',
	)].flatMap((element) => {
		const propertyId = element.dataset.property?.trim();
		return propertyId ? [{ propertyId, element }] : [];
	});
}

/**
 * Resolve the exact property identifier used by the Base evaluator. Visible
 * names and DOM data attributes may contain per-view aliases, so they are
 * inputs to the lookup rather than identities in their own right.
 */
export function resolveNativePropertyId(
	app: App,
	scope: HTMLElement,
	propertyOrElement: string | Element,
): string | null {
	const view = findNativeTableView(app, scope);
	if (!view) {
		const raw = typeof propertyOrElement === 'string'
			? propertyOrElement
			: propertyOrElement.closest<HTMLElement>('[data-property]')?.dataset.property;
		return raw?.trim() || null;
	}
	if (typeof propertyOrElement === 'string') {
		return resolvePropertyId(view, propertyOrElement) ?? (propertyOrElement.trim() || null);
	}
	const cell = propertyOrElement.closest<HTMLElement>(
		'.bases-td[data-property], .bases-table-cell[data-property], [data-property].bases-table-header',
	);
	const raw = cell?.dataset.property?.trim() ?? '';
	return resolvePropertyId(view, raw, cell ?? propertyOrElement) ?? (raw || null);
}

export function getNativePropertyIds(app: App, scope: HTMLElement): string[] {
	const view = findNativeTableView(app, scope);
	if (!view) return [];
	const ids = new Set<string>();
	for (const property of nativeProperties(view)) ids.add(property.trim());
	for (const property of nativeOrder(view)) {
		const resolved = resolvePropertyId(view, property);
		if (resolved) ids.add(resolved);
	}
	for (const cell of view.header?.cells ?? []) {
		const resolved = resolvePropertyId(view, cell.prop, cell.el);
		if (resolved) ids.add(resolved);
	}
	return [...ids].filter(Boolean);
}

export function getNativePropertyKind(
	app: App,
	scope: HTMLElement,
	propertyId: string,
): NativePropertyKind {
	const canonical = resolveNativePropertyId(app, scope, propertyId) ?? propertyId;
	// The result values answer first: a list column usually shows at its first entry. The shown
	// pills are read only when the values are not known, since that reads every cell.
	const result = findNativeTableView(app, scope)?.data;
	let sawScalar = false;
	for (const entry of Array.isArray(result?.data) ? result.data : []) {
		if (!isNativeResultEntry(entry)) continue;
		const value = entry.getValue(canonical);
		if (isListLikeValue(value)) return 'list';
		if (isTextLikeValue(value) || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
			sawScalar = true;
		}
	}
	if (sawScalar) return 'non-list';
	for (const pill of scope.querySelectorAll<HTMLElement>('.multi-select-pill')) {
		const cell = pill.closest<HTMLElement>('.bases-td[data-property], .bases-table-cell[data-property]');
		if (cell && resolveNativePropertyId(app, scope, cell) === canonical) return 'list';
	}
	return 'unknown';
}

export function getNativeMainProperty(app: App, scope: HTMLElement): string | null {
	const view = findNativeTableView(app, scope);
	const first = view?.config.getOrder?.()[0];
	if (typeof first === 'string') return resolvePropertyId(view, first) ?? (first.trim() || null);
	if (!isObject(first)) return null;
	const id = first.id;
	return typeof id === 'string' ? resolvePropertyId(view, id) ?? (id.trim() || null) : null;
}

export function getNativeGroupProperty(app: App, scope: HTMLElement): string | null {
	const config = findNativeTableView(app, scope)?.config;
	const groupBy = config?.groupBy ?? config?.get('groupBy');
	if (!isObject(groupBy)) return null;
	const property = groupBy.property;
	return typeof property === 'string'
		? resolvePropertyId(findNativeTableView(app, scope), property) ?? (property.trim() || null)
		: null;
}

export function canCreateNativeFileForGroup(
	app: App,
	scope: HTMLElement,
	propertyId: string,
): boolean {
	const view = findNativeTableView(app, scope);
	return Boolean(
		view?.createFileForView &&
		writableNotePropertyName(propertyId) &&
		getNativePropertyKind(app, scope, propertyId) === 'list',
	);
}

export async function createNativeFileForGroup(
	app: App,
	scope: HTMLElement,
	propertyId: string,
	value: string,
): Promise<boolean> {
	const view = findNativeTableView(app, scope);
	const propertyName = writableNotePropertyName(propertyId);
	if (!view?.createFileForView || !propertyName || getNativePropertyKind(app, scope, propertyId) !== 'list') {
		return false;
	}
	await view.createFileForView('New todo', (frontmatter) => {
		frontmatter[propertyName] = [value];
	});
	return true;
}

export function getNativePropertyDisplayName(app: App, scope: HTMLElement, propertyId: string): string | undefined {
	const canonical = resolveNativePropertyId(app, scope, propertyId) ?? propertyId;
	const value = findNativeTableView(app, scope)?.config.getDisplayName?.(canonical);
	if (typeof value === 'string' && value.trim()) return value.trim();
	const header = getNativeColumnHeaders(app, scope).find((candidate) => candidate.propertyId === canonical)?.element;
	const text = header?.textContent?.trim();
	return text || undefined;
}

export function getNativeResultPropertyValues(
	app: App,
	scope: HTMLElement,
	propertyIds: readonly string[],
): { available: boolean; properties: Set<string>; values: Map<string, Set<string>> } {
	const result = findNativeTableView(app, scope)?.data;
	if (!result || !Array.isArray(result.data)) {
		return { available: false, properties: new Set(), values: new Map() };
	}
	const properties = new Set(result.properties?.filter((value): value is string => typeof value === 'string') ?? []);
	const values = new Map<string, Set<string>>();
	for (const propertyId of propertyIds) {
		const propertyValues = new Set<string>();
		for (const entry of result.data) {
			if (!isNativeResultEntry(entry)) continue;
			const value = entry.getValue(propertyId);
			for (const text of valueTexts(value)) propertyValues.add(text);
		}
		values.set(propertyId, propertyValues);
	}
	return { available: true, properties, values };
}

/**
 * The value a note has for a property in the current result, in the shape a rendered cell gives
 * (`renderedCellValue`), or null when the note is not in the result. A Base renders only the
 * columns in view, so this answers for a cell that is scrolled out of sight.
 */
export function getNativeEntryValue(
	app: App,
	scope: HTMLElement,
	file: TFile,
	propertyId: string,
): { text: string; values: string[] } | null {
	const result = findNativeTableView(app, scope)?.data;
	if (!result || !Array.isArray(result.data)) return null;
	const entry = entriesByPath(result.data).get(file.path);
	if (!entry) return null;
	let value: unknown;
	try {
		value = entry.getValue(propertyId);
	} catch {
		return null;
	}
	const values = typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
		? [String(value).trim()].filter(Boolean)
		: valueTexts(value);
	return values.length ? { text: values.join(', '), values } : { text: '', values: [''] };
}

/**
 * The lowest and highest number a property has across the view's whole result (not only the rows on
 * screen, so scrolling does not change a colour scale), or null when the result is not readable or
 * holds no number. A value that is a list counts only when it holds one item.
 */
export function getNativeResultNumberRange(
	app: App,
	scope: HTMLElement,
	propertyId: string,
): { min: number; max: number } | null {
	const result = findNativeTableView(app, scope)?.data;
	if (!result || !Array.isArray(result.data)) return null;
	const data: unknown[] = result.data;
	let cached = NUMBER_RANGES.get(data);
	if (cached?.length !== data.length) {
		cached = { length: data.length, ranges: new Map() };
		NUMBER_RANGES.set(data, cached);
	}
	if (cached.ranges.has(propertyId)) return cached.ranges.get(propertyId) ?? null;
	let range: { min: number; max: number } | null = null;
	for (const entry of data) {
		if (!isNativeResultEntry(entry)) continue;
		let value: unknown;
		try {
			value = entry.getValue(propertyId);
		} catch {
			continue;
		}
		const texts = typeof value === 'number' || typeof value === 'string' ? [String(value)] : valueTexts(value);
		const number = texts.length === 1 ? scaleNumber(texts[0]) : null;
		if (number === null) continue;
		range = range
			? { min: Math.min(range.min, number), max: Math.max(range.max, number) }
			: { min: number, max: number };
	}
	cached.ranges.set(propertyId, range);
	return range;
}

/** Number ranges per property, rebuilt when the result changes or its size does. */
const NUMBER_RANGES = new WeakMap<unknown[], { length: number; ranges: Map<string, { min: number; max: number } | null> }>();

/** Entries indexed by file path, rebuilt when the result's size changes. */
const ENTRY_INDEX = new WeakMap<unknown[], { length: number; byPath: Map<string, NativeResultEntry> }>();

function entriesByPath(data: unknown[]): Map<string, NativeResultEntry> {
	const cached = ENTRY_INDEX.get(data);
	if (cached?.length === data.length) return cached.byPath;
	const byPath = new Map<string, NativeResultEntry>();
	for (const entry of data) {
		if (isNativeResultEntry(entry) && isTFileLike(entry.file)) byPath.set(entry.file.path, entry);
	}
	ENTRY_INDEX.set(data, { length: data.length, byPath });
	return byPath;
}

/**
 * Return the files represented by the current native result in rendered order.
 * Grouped results are preferred because the table renders those groups rather
 * than the ungrouped `data` array.
 */
export function getNativeResultFiles(app: App, scope: HTMLElement): TFile[] {
	const result = findNativeTableView(app, scope)?.data;
	if (!result) return [];
	let entries: unknown[] = Array.isArray(result.data) ? result.data : [];
	try {
		if (Array.isArray(result.groupedData)) {
			const groupedEntries = result.groupedData.flatMap((group) =>
				isNativeResultGroup(group) && Array.isArray(group.entries) ? group.entries : []);
			if (groupedEntries.length > 0) entries = groupedEntries;
		}
	} catch {
		// Some Obsidian builds expose groupedData through a getter. The plain
		// result remains a safe fallback if that getter is temporarily unavailable.
	}
	const files = entries.flatMap((entry) => {
		if (!isNativeResultEntry(entry) || !isTFileLike(entry.file)) return [];
		return [entry.file];
	});
	return [...new Map(files.map((file) => [file.path, file])).values()];
}

export function getNativeColumnAppearance(
	app: App,
	scope: HTMLElement,
	propertyId: string,
	baseAppearances?: Record<string, unknown>,
	viewAppearances?: Record<string, unknown>,
): NativeColumnAppearance {
	const stored = viewAppearances ?? studioViewAppearances(nativeViewBlock(findNativeTableView(app, scope)?.config));
	return resolveColumnAppearance(propertyId, baseAppearances, stored).appearance;
}

export function hasNativeColumnAppearance(
	app: App,
	scope: HTMLElement,
	propertyId: string,
	viewAppearances?: Record<string, unknown>,
): boolean {
	const stored = viewAppearances ?? studioViewAppearances(nativeViewBlock(findNativeTableView(app, scope)?.config));
	return Object.prototype.hasOwnProperty.call(stored, propertyId);
}

/**
 * Finds the native table view that owns `scope`.
 *
 * Searching a leaf's object graph is slow (seconds for a large Live Preview note), so it is a last
 * resort: views found once are remembered and matched by their container element, only leaves
 * whose DOM holds `scope` are searched, and a failed search is remembered until the layout changes.
 */
export function findNativeTableView(app: App, scope: HTMLElement): NativeTableView | null {
	const cached = VIEW_CACHE.get(scope);
	if (cached?.containerEl.isConnected && elementsOverlap(cached.containerEl, scope)) return cached;
	VIEW_CACHE.delete(scope);

	const known = findKnownView(scope);
	if (known) {
		VIEW_CACHE.set(scope, known);
		return known;
	}
	if (MISSED_SCOPES.has(scope)) return null;

	const leaves = [
		...app.workspace.getLeavesOfType('bases'),
		...app.workspace.getLeavesOfType('markdown'),
	].filter((leaf) => leafHolds(leaf, scope));
	for (const leaf of leaves) {
		const candidate = findInLeaf(leaf, scope);
		if (candidate) {
			KNOWN_VIEWS.add(candidate);
			VIEW_CACHE.set(scope, candidate);
			return candidate;
		}
	}
	MISSED_SCOPES.add(scope);
	return null;
}

/** Forgets failed lookups, so the next one searches again. Call it when the workspace layout changes. */
export function forgetNativeTableViewMisses(): void {
	MISSED_SCOPES = new WeakSet<HTMLElement>();
	BASE_FILE_CACHE = new WeakMap<NativeTableView, BaseFileAssociation>();
}

const KNOWN_VIEWS = new Set<NativeTableView>();
let MISSED_SCOPES = new WeakSet<HTMLElement>();

function findKnownView(scope: HTMLElement): NativeTableView | null {
	for (const view of KNOWN_VIEWS) {
		if (!view.containerEl.isConnected) {
			KNOWN_VIEWS.delete(view);
			continue;
		}
		if (elementsOverlap(view.containerEl, scope)) return view;
	}
	return null;
}

function leafHolds(leaf: WorkspaceLeaf, scope: HTMLElement): boolean {
	const container = (leaf.view as typeof leaf.view & { containerEl?: unknown }).containerEl;
	// Without a container to compare, the leaf cannot be ruled out.
	return !isHTMLElement(container) || elementsOverlap(container, scope);
}

export function getNativeViewConfig(app: App, scope: HTMLElement): NativeViewConfig | null {
	return findNativeTableView(app, scope)?.config ?? null;
}

export function getNativeBaseFile(app: App, scope: HTMLElement): TFile | null {
	const nativeView = findNativeTableView(app, scope);
	if (nativeView) {
		// Keep the bounded graph cache only while this native view still represents the same target.
		const identity = { config: nativeView.config, path: nativeView.path, ...nativeViewIdentity(nativeView.config) };
		let associated = BASE_FILE_CACHE.get(nativeView);
		if (!associated || associated.config !== identity.config || associated.path !== identity.path ||
			associated.name !== identity.name || associated.type !== identity.type) {
			associated = { ...identity, file: findBaseFileInGraph(nativeView, app) };
			BASE_FILE_CACHE.set(nativeView, associated);
		}
		if (associated.file) return associated.file;
	}
	const leaves = [...app.workspace.getLeavesOfType('bases'), ...app.workspace.getLeavesOfType('markdown')];
	for (const leaf of leaves) {
		const view = leaf.view as typeof leaf.view & { containerEl?: HTMLElement; file?: TFile };
		if (!view.containerEl || !elementsOverlap(view.containerEl, scope)) continue;
		if (view.file?.extension === 'base') return view.file;
	}
	return null;
}

interface BaseFileAssociation {
	file: TFile | null;
	config: NativeViewConfig;
	path: unknown;
	name: unknown;
	type: unknown;
}
let BASE_FILE_CACHE = new WeakMap<NativeTableView, BaseFileAssociation>();

function findBaseFileInGraph(root: object, app: App): TFile | null {
	const queue: Array<{ value: unknown; depth: number }> = [{ value: root, depth: 0 }];
	const visited = new WeakSet<object>();
	let inspected = 0;
	while (queue.length && inspected < 1500) {
		const entry = queue.shift();
		if (!entry || !isObject(entry.value) || visited.has(entry.value)) continue;
		visited.add(entry.value);
		inspected += 1;
		const path = typeof entry.value.path === 'string' ? entry.value.path : '';
		if (path.endsWith('.base')) {
			const file = app.vault.getFileByPath?.(path);
			if (file) return file;
		}
		if (entry.depth >= 8 || isDomNode(entry.value)) continue;
		for (const [key, child] of Object.entries(entry.value)) {
			if (SKIPPED_GRAPH_KEYS.has(key) || typeof child === 'function') continue;
			if (isObject(child)) queue.push({ value: child, depth: entry.depth + 1 });
		}
	}
	return null;
}

function findInLeaf(leaf: WorkspaceLeaf, scope: HTMLElement): NativeTableView | null {
	const queue: Array<{ value: unknown; depth: number }> = [{ value: leaf.view, depth: 0 }];
	const visited = new WeakSet<object>();
	let inspected = 0;

	while (queue.length && inspected < 1500) {
		const entry = queue.shift();
		if (!entry || !isObject(entry.value) || visited.has(entry.value)) continue;
		visited.add(entry.value);
		inspected += 1;
		if (isNativeTableView(entry.value) && elementsOverlap(entry.value.containerEl, scope)) {
			return entry.value;
		}
		if (entry.depth >= 7 || isDomNode(entry.value)) continue;
		for (const [key, child] of Object.entries(entry.value)) {
			if (SKIPPED_GRAPH_KEYS.has(key) || typeof child === 'function') continue;
			if (isObject(child)) queue.push({ value: child, depth: entry.depth + 1 });
		}
	}
	return null;
}

const SKIPPED_GRAPH_KEYS = new Set([
	'app', 'workspace', 'vault', 'metadataCache', 'fileManager', 'keymap',
	'ownerDocument', 'win', 'doc', 'parentElement', 'parentNode',
]);

function isNativeTableView(value: object): value is NativeTableView {
	const candidate = value as Partial<NativeTableView>;
	return candidate.type === 'table' && isHTMLElement(candidate.containerEl) &&
		isObject(candidate.config) && typeof candidate.config.get === 'function' &&
		typeof candidate.config.set === 'function';
}

function elementsOverlap(first: HTMLElement, second: HTMLElement): boolean {
	return first === second || first.contains(second) || second.contains(first);
}

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

function writableNotePropertyName(propertyId: string): string | null {
	try {
		const property = parsePropertyId(propertyId as BasesPropertyId);
		return property.type === 'note' && property.name ? property.name : null;
	} catch {
		return null;
	}
}

function isDomNode(value: object): boolean {
	return 'nodeType' in value && typeof value.nodeType === 'number';
}

function isHTMLElement(value: unknown): value is HTMLElement {
	return isObject(value) && value.nodeType === 1 &&
		typeof value.contains === 'function' && typeof value.querySelector === 'function';
}

function cssNumber(element: HTMLElement, property: string, fallback: number): number {
	const value = Number.parseFloat(element.ownerDocument.defaultView?.getComputedStyle(element)
		.getPropertyValue(property) ?? '');
	return Number.isFinite(value) ? value : fallback;
}

function finiteOr(value: unknown, fallback: number): number {
	return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function nativeProperties(view: NativeTableView | null): string[] {
	return view?.data?.properties?.filter((property): property is string =>
		typeof property === 'string') ?? [];
}

function nativeOrder(view: NativeTableView | null): string[] {
	return view?.config.getOrder?.().flatMap((entry) => {
		if (typeof entry === 'string') return [entry.trim()];
		if (!isObject(entry)) return [];
		const id = typeof entry.id === 'string' ? entry.id : typeof entry.property === 'string' ? entry.property : '';
		return id.trim() ? [id.trim()] : [];
	}) ?? [];
}

function resolvePropertyId(
	view: NativeTableView | null,
	rawValue: string,
	element?: Element,
): string | null {
	const raw = rawValue.trim();
	if (!view || !raw) return raw || null;
	const actual = nativeProperties(view).map((property) => property.trim()).filter(Boolean);
	if (actual.includes(raw)) return raw;
	const nativeAlias = uniqueNormalizedPropertyMatch(actual, raw);
	if (nativeAlias) return nativeAlias;

	const displayMatches = actual.filter((propertyId) => {
		const displayName = view.config.getDisplayName?.(propertyId);
		return typeof displayName === 'string' &&
			normalizePropertyToken(displayName) === normalizePropertyToken(raw);
	});
	if (displayMatches.length === 1) return displayMatches[0] ?? null;
	const familyAlias = uniquePrefixedPropertyMatch(actual, raw);
	if (familyAlias) return familyAlias;

	const cell = element?.closest<HTMLElement>('.bases-td, .bases-table-cell, .bases-table-header');
	const headerCells = view.header?.cells ?? [];
	let index = cell ? headerCells.findIndex((header) =>
		header.el === cell || header.el.contains(cell) || cell.contains(header.el)) : -1;
	if (index < 0 && cell && !cell.closest('.bases-thead')) {
		const row = cell.closest('.bases-tr');
		if (row) index = [...row.querySelectorAll(':scope > .bases-td, :scope > .bases-table-cell')].indexOf(cell);
	}
	if (index >= 0) {
		const ordered = nativeOrder(view);
		const orderedValue = ordered[index];
		if (orderedValue && actual.includes(orderedValue)) return orderedValue;
		const actualValue = actual[index];
		if (actualValue) return actualValue;
	}

	const orderMatch = nativeOrder(view).find((property) => property === raw);
	if (orderMatch && actual.includes(orderMatch)) return orderMatch;
	const normalizedOrderMatch = uniqueNormalizedPropertyMatch(nativeOrder(view), raw);
	if (normalizedOrderMatch) {
		return uniqueNormalizedPropertyMatch(actual, normalizedOrderMatch) ?? normalizedOrderMatch;
	}
	return raw;
}

function uniqueNormalizedPropertyMatch(properties: readonly string[], value: string): string | null {
	const token = normalizePropertyToken(value);
	if (!token) return null;
	const matches = [...new Set(properties.filter((property) => normalizePropertyToken(property) === token))];
	return matches.length === 1 ? matches[0] ?? null : null;
}

function uniquePrefixedPropertyMatch(properties: readonly string[], value: string): string | null {
	const token = normalizePropertyWords(value);
	if (!token || token.includes(' ')) return null;
	const matches = [...new Set(properties.filter((property) =>
		normalizePropertyWords(property).startsWith(`${token} `)))];
	return matches.length === 1 ? matches[0] ?? null : null;
}

function normalizePropertyToken(value: string): string {
	return value.trim().replace(/^(?:note|file|formula)\./i, '').toLocaleLowerCase();
}

function normalizePropertyWords(value: string): string {
	return normalizePropertyToken(value).replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function valueTexts(value: unknown): string[] {
	if (isListLikeValue(value)) {
		const length = value.length();
		if (typeof length !== 'number' || !Number.isSafeInteger(length) || length < 0) return [];
		const values: string[] = [];
		for (let index = 0; index < length; index += 1) values.push(...valueTexts(value.get(index)));
		return values;
	}
	if (!isTextLikeValue(value)) return [];
	const text = value.toString().trim();
	return text ? [text] : [];
}

function isNativeResultEntry(value: unknown): value is NativeResultEntry {
	return isObject(value) && typeof value.getValue === 'function';
}

function isNativeResultGroup(value: unknown): value is NativeResultGroup {
	return isObject(value);
}

function isTFileLike(value: unknown): value is TFile {
	return isObject(value) && typeof value.path === 'string' &&
		typeof value.name === 'string' && typeof value.basename === 'string';
}

function isListLikeValue(value: unknown): value is ListLikeValue {
	return isObject(value) && typeof value.length === 'function' && typeof value.get === 'function';
}

function isTextLikeValue(value: unknown): value is TextLikeValue {
	return isObject(value) && typeof value.toString === 'function' && value.toString !== Object.prototype.toString;
}

function saveNativeColumnSizes(
	view: NativeTableView,
	properties: string[],
): void {
	if (view.saveColumnSizes) {
		view.saveColumnSizes();
		return;
	}
	const widths: Record<string, number> = {};
	for (const property of properties) {
		const customWidth = view.columnInfo?.[property]?.customWidth ?? 0;
		if (customWidth > 0) widths[property] = customWidth;
	}
	view.config.set('columnSize', widths);
}
