import { managePopover, positionBoundedPopover } from './popover-lifecycle';
import { AbstractInputSuggest, App, Modal, setIcon } from 'obsidian';
import { normalizeHex, palettePresetName, paletteTemplate, resolvePreset, resolveRuleColor } from '@gabrielbacha/bases-contract';
import { defaultRuleBackgroundOpacity, effectiveRuleBackgroundOpacity, OPERATOR_LABELS, operatorNeedsOperand } from '@gabrielbacha/bases-contract';
import { DEFAULT_SCALE_OPACITY, ruleColorVariables, type ColorScaleRule, type ScaleAnchor, type ScaleStop } from '@gabrielbacha/bases-contract';
import { SettingsStore } from '../core/settings-store';
import {
	ConditionalRule,
	RULE_OPERATORS,
	RuleColor,
} from '../core/types';
import { displayPropertyName } from './color-popover';
import { getNativePropertyDisplayName, getNativeResultNumberRange, getNativeResultPropertyValues } from '../core/native-table-view';

export class RuleManagerModal extends Modal {
	private view: RuleManagerView | null = null;

	constructor(
		app: App,
		private readonly store: SettingsStore,
		private readonly priorityProperties: string[] = [],
	) {
		super(app);
	}

	onOpen(): void {
		this.modalEl.addClass('bpc-rule-modal');
		this.setTitle('Conditional formatting');
		this.view = new RuleManagerView(this.app, this.store, this.priorityProperties);
		this.view.mount(this.contentEl);
	}

	onClose(): void {
		this.view?.unmount();
		this.view = null;
		this.contentEl.empty();
	}
}

export class RuleManagerView {
	private container: HTMLElement | null = null;
	private unsubscribe: (() => void) | null = null;
	private popover: RuleColorPopover | null = null;
	private readonly valueSuggests = new Set<RuleValueSuggest>();
	private draggedRuleId: string | null = null;
	private fieldGroupSequence = 0;

	constructor(
		private readonly app: App,
		private readonly store: SettingsStore,
		private readonly priorityProperties: string[] = [],
		private readonly reactive = true,
		private readonly allowedProperties?: ReadonlySet<string>,
		private readonly tableScope?: HTMLElement,
	) {}

	mount(container: HTMLElement): void {
		this.container = container;
		if (this.reactive) this.unsubscribe = this.store.subscribe(() => this.render());
		this.render();
	}

	unmount(): void {
		this.unsubscribe?.();
		this.unsubscribe = null;
		this.popover?.close();
		this.popover = null;
		this.closeValueSuggests();
		this.clearRuleDragState();
		this.container = null;
	}

	private render(): void {
		if (!this.container) return;
		this.closeValueSuggests();
		this.fieldGroupSequence = 0;
		this.container.empty();
		this.container.addClass('bpc-rule-manager');
		this.container.createEl('p', {
			text: 'Apply soft color to a matching cell or its entire row. Rules run from top to bottom; the first matching rule for each target wins. Color scales shade the number cells no rule matched.',
			cls: 'setting-item-description bpc-rule-manager__intro',
		});

		const toolbar = this.container.createDiv('bpc-rule-manager__toolbar');
		const search = toolbar.createEl('input', {
			type: 'search',
			placeholder: 'Search rules…',
			attr: { 'aria-label': 'Search conditional formatting rules', autocomplete: 'off', name: 'bpc-rule-search' },
		});
		search.value = this.store.settings.ruleManagerSearch;
		const add = toolbar.createEl('button', { text: 'Add rule', cls: 'mod-cta', attr: { type: 'button' } });
		add.disabled = this.properties().length === 0;
		if (add.disabled) add.title = 'Open a base table first so its properties can be discovered.';
		add.addEventListener('click', () => {
			const property = this.properties()[0] ?? '';
			const rule = this.store.addRule(property);
			queueMicrotask(() => this.container?.querySelector<HTMLElement>(`[data-rule-id="${CSS.escape(rule.id)}"] input`)?.focus());
		});

		const list = this.container.createDiv('bpc-rule-list');
		const reorderStatus = this.container.createDiv('bpc-rule-reorder-status');
		reorderStatus.setAttribute('aria-live', 'polite');
		reorderStatus.setAttribute('aria-atomic', 'true');
		const renderList = () => {
			list.empty();
			const query = search.value.trim().toLocaleLowerCase();
			const rules = this.store.settings.rules.filter((rule) =>
				!query || `${rule.name} ${rule.propertyId} ${OPERATOR_LABELS[rule.operator]}`.toLocaleLowerCase().includes(query));
			if (!this.store.settings.rules.length) {
				const empty = list.createDiv('bpc-empty-state');
				empty.createEl('strong', { text: 'No formatting rules yet' });
				empty.createEl('p', { text: 'Add a rule to highlight matching cells or rows in every visible base table.' });
				return;
			}
			if (!rules.length) {
				list.createDiv({ cls: 'bpc-empty-state', text: 'No matching rules.' });
				return;
			}
			for (const rule of rules) this.renderRule(list, rule, query.length === 0);
		};

		const scales = this.container.createDiv('bpc-scale-section');
		const scalesHeader = scales.createDiv('bpc-scale-section__header');
		const scalesText = scalesHeader.createDiv('bpc-scale-section__text');
		scalesText.createEl('strong', { text: 'Color scales' });
		scalesText.createSpan({
			text: 'Shade number cells by value, from the lowest to the highest in the view. A matching rule takes precedence.',
			cls: 'setting-item-description',
		});
		const addScale = scalesHeader.createEl('button', { text: 'Add color scale', attr: { type: 'button' } });
		addScale.disabled = add.disabled;
		if (addScale.disabled) addScale.title = add.title;
		addScale.addEventListener('click', () => {
			const property = this.numberProperties()[0] ?? this.properties()[0] ?? '';
			const scale = this.store.addScaleRule(property);
			queueMicrotask(() => this.container?.querySelector<HTMLElement>(`[data-rule-id="${CSS.escape(scale.id)}"] input`)?.focus());
		});
		const scaleList = scales.createDiv('bpc-rule-list');
		const renderScales = () => {
			scaleList.empty();
			const query = search.value.trim().toLocaleLowerCase();
			for (const scale of this.store.settings.scaleRules) {
				if (query && !`${scale.name} ${scale.propertyId} ${this.propertyLabel(scale.propertyId)}`.toLocaleLowerCase().includes(query)) continue;
				this.renderScale(scaleList, scale);
			}
		};

		search.addEventListener('input', () => {
			this.store.setRuleManagerSearch(search.value);
			renderList();
			renderScales();
		});
		renderList();
		renderScales();
	}

	private renderScale(container: HTMLElement, scale: ColorScaleRule): void {
		const card = container.createEl('section', { cls: 'bpc-rule-card bpc-scale-card' });
		card.dataset.ruleId = scale.id;
		card.classList.toggle('is-disabled', !scale.enabled);
		const update = (patch: Partial<Omit<ColorScaleRule, 'id'>>): void => this.store.updateScaleRule(scale.id, patch);
		const palette = this.store.getPaletteTemplateId();
		const range = this.tableScope ? getNativeResultNumberRange(this.app, this.tableScope, scale.propertyId) : null;

		const header = card.createDiv('bpc-rule-card__header');
		const enabled = header.createEl('input', { type: 'checkbox', attr: { 'aria-label': `Enable ${scale.name}`, name: `bpc-scale-enabled-${scale.id}` } });
		enabled.checked = scale.enabled;
		enabled.addEventListener('change', () => update({ enabled: enabled.checked }));
		const name = header.createEl('input', {
			type: 'text',
			cls: 'bpc-rule-card__name',
			attr: { 'aria-label': 'Color scale name', autocomplete: 'off', name: `bpc-scale-name-${scale.id}` },
		});
		name.value = scale.name;
		name.addEventListener('change', () => update({ name: name.value.trim() || 'Color scale' }));
		const actions = header.createDiv('bpc-rule-card__actions');
		this.iconButton(actions, 'copy', 'Duplicate color scale', false, () => this.store.duplicateScaleRule(scale.id));
		this.iconButton(actions, 'trash-2', 'Delete color scale', false, () => {
			new ConfirmDeleteRuleModal(this.app, scale.name, () => this.store.deleteScaleRule(scale.id)).open();
		});

		const body = card.createDiv('bpc-rule-card__body');
		const settingsGroup = this.fieldGroup(body, 'Color by', 'A number property');
		const settingsFields = settingsGroup.createDiv('bpc-rule-card__condition-fields bpc-scale-card__settings');
		const property = this.field(settingsFields, 'Property').createEl('select', { attr: { 'aria-label': 'Property' } });
		const properties = this.properties();
		if (!properties.includes(scale.propertyId)) {
			const unavailable = property.createEl('option', { text: `Unavailable · ${this.propertyLabel(scale.propertyId)}` });
			unavailable.value = scale.propertyId;
			unavailable.disabled = true;
		}
		for (const propertyId of properties) {
			const option = property.createEl('option', { text: this.propertyLabel(propertyId) });
			option.value = propertyId;
			option.title = propertyId;
		}
		property.value = scale.propertyId;
		property.addEventListener('change', () => update({ propertyId: property.value }));

		const scope = this.field(settingsFields, 'Available in').createEl('select', { attr: { 'aria-label': 'Color scale scope' } });
		scope.createEl('option', { text: 'This view' }).value = 'view';
		scope.createEl('option', { text: 'All views' }).value = 'base';
		scope.value = scale.scope ?? 'base';
		scope.addEventListener('change', () => update({ scope: scope.value as ColorScaleRule['scope'] }));

		const shape = scaleShape(scale.stops);
		const shapeField = this.field(settingsFields, 'Shape');
		shapeField.addClass('bpc-scale-card__wide');
		const shapeSelect = shapeField.createEl('select', { attr: { 'aria-label': 'Scale shape' } });
		for (const [value, label] of SCALE_SHAPES) {
			if (value === 'custom' && shape !== 'custom') continue;
			shapeSelect.createEl('option', { text: label }).value = value;
		}
		shapeSelect.value = shape;
		shapeSelect.addEventListener('change', () => {
			const next = shapeSelect.value as ScaleShape;
			if (next !== 'custom') update({ stops: stopsForShape(next, scale.stops, range) });
		});

		const strengthField = this.field(settingsFields, 'Strength');
		strengthField.addClass('bpc-scale-card__wide');
		const strengthRow = strengthField.createDiv('bpc-scale-strength');
		const strength = strengthRow.createEl('input', {
			type: 'range',
			attr: { min: '5', max: '100', step: '5', 'aria-label': 'Background strength', name: `bpc-scale-strength-${scale.id}` },
		});
		const opacity = scale.backgroundOpacity ?? DEFAULT_SCALE_OPACITY;
		strength.value = String(opacity);
		const strengthValue = strengthRow.createSpan({ text: `${opacity}%`, cls: 'bpc-scale-strength__value' });
		strength.addEventListener('input', () => { strengthValue.textContent = `${strength.value}%`; });
		strength.addEventListener('change', () => update({ backgroundOpacity: Number(strength.value) }));

		const colorsGroup = this.fieldGroup(body, 'Colors', shape === 'target' ? 'Nearer the target, nearer its color' : 'Blended between the stops');
		const preview = colorsGroup.createDiv('bpc-scale-preview');
		const bar = preview.createDiv('bpc-scale-preview__bar');
		bar.setAttribute('aria-hidden', 'true');
		bar.style.setProperty('--bpc-scale-gradient', `linear-gradient(to right in oklch, ${scale.stops
			.map((stop) => ruleColorVariables(stop.color, undefined, palette, opacity).background).join(', ')})`);
		const labels = preview.createDiv('bpc-scale-preview__labels');
		for (const stop of scale.stops) labels.createSpan({ text: anchorLabel(stop.at, range) });

		const setStops = (stops: ScaleStop[]): void => update({ stops });
		if (shape === 'target') {
			const [far, near] = scale.stops as [ScaleStop, ScaleStop, ScaleStop];
			const target = (near.at as number);
			const distance = target - (far.at as number);
			const fields = colorsGroup.createDiv('bpc-rule-card__format-fields');
			const targetInput = this.numberInput(this.field(fields, 'Target'), 'Target value', target);
			const distanceInput = this.numberInput(this.field(fields, 'Spread (±)'), 'Distance from the target that gets the far color', distance);
			const writeTarget = (): void => {
				const nextTarget = Number(targetInput.value);
				const nextDistance = Math.abs(Number(distanceInput.value));
				if (!Number.isFinite(nextTarget) || !Number.isFinite(nextDistance) || nextDistance === 0) return;
				setStops(targetStops(nextTarget, nextDistance, near.color, far.color));
			};
			targetInput.addEventListener('change', writeTarget);
			distanceInput.addEventListener('change', writeTarget);
			this.scaleColorButton(this.field(fields, 'At the target'), near.color, 'Color at the target', (color) =>
				setStops(targetStops(target, distance, color, far.color)));
			this.scaleColorButton(this.field(fields, 'Far from it'), far.color, 'Color far from the target', (color) =>
				setStops(targetStops(target, distance, near.color, color)));
			return;
		}

		const stopRows = colorsGroup.createDiv('bpc-scale-stops');
		scale.stops.forEach((stop, index) => {
			const row = stopRows.createDiv('bpc-scale-stop');
			const anchor = row.createEl('select', { attr: { 'aria-label': `Stop ${index + 1} position` } });
			for (const [value, label] of ANCHOR_OPTIONS) anchor.createEl('option', { text: label }).value = value;
			anchor.value = typeof stop.at === 'number' ? 'number' : stop.at;
			const number = this.numberInput(row, `Stop ${index + 1} value`, typeof stop.at === 'number' ? stop.at : undefined);
			number.hidden = typeof stop.at !== 'number';
			const replace = (at: ScaleAnchor): void => setStops(scale.stops.map((item, position) => position === index ? { ...item, at } : item));
			anchor.addEventListener('change', () => {
				if (anchor.value !== 'number') {
					replace(anchor.value as ScaleAnchor);
					return;
				}
				number.hidden = false;
				const fallback = stop.at === 'min' ? range?.min : stop.at === 'max' ? range?.max : range && (range.min + range.max) / 2;
				replace(roundNice(fallback ?? 0));
			});
			number.addEventListener('change', () => {
				const value = Number(number.value);
				if (number.value.trim() && Number.isFinite(value)) replace(value);
			});
			this.scaleColorButton(row, stop.color, `Stop ${index + 1} color`, (color) =>
				setStops(scale.stops.map((item, position) => position === index ? { ...item, color } : item)));
		});
	}

	private scaleColorButton(container: HTMLElement, color: RuleColor, label: string, onChange: (color: RuleColor) => void): void {
		const button = container.createEl('button', { cls: 'bpc-rule-color', attr: { type: 'button', 'aria-label': label } });
		this.renderRuleColorButton(button, color, 'Automatic');
		button.addEventListener('click', () => {
			this.popover?.close();
			this.popover = new RuleColorPopover(this.store.getPaletteTemplateId(), label, false, (next) => {
				if (next) onChange(next);
			});
			this.popover.open(button, color);
		});
	}

	private numberInput(container: HTMLElement, label: string, value: number | undefined): HTMLInputElement {
		const input = container.createEl('input', { type: 'number', attr: { 'aria-label': label, step: 'any', autocomplete: 'off' } });
		if (value !== undefined) input.value = String(value);
		return input;
	}

	/** Properties whose values in the open view are numbers, for a new color scale. */
	private numberProperties(): string[] {
		const scope = this.tableScope;
		if (!scope) return [];
		return this.properties().filter((propertyId) => getNativeResultNumberRange(this.app, scope, propertyId) !== null);
	}

	private renderRule(container: HTMLElement, rule: ConditionalRule, dragEnabled: boolean): void {
		const actualIndex = this.store.settings.rules.findIndex((candidate) => candidate.id === rule.id);
		const card = container.createEl('section', { cls: 'bpc-rule-card' });
		card.dataset.ruleId = rule.id;
		card.classList.toggle('is-disabled', !rule.enabled);
		card.addEventListener('keydown', (event) => {
			if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
			event.preventDefault();
			this.moveRuleAndAnnounce(rule, event.key === 'ArrowUp' ? -1 : 1);
		});
		this.bindRuleDropTarget(card, rule, dragEnabled);

		const header = card.createDiv('bpc-rule-card__header');
		const handle = header.createSpan('bpc-rule-card__drag-handle');
		setIcon(handle, 'grip-vertical');
		handle.draggable = dragEnabled;
		handle.setAttribute('aria-hidden', 'true');
		handle.title = dragEnabled ? `Drag ${rule.name} to reorder` : 'Clear rule search to drag and reorder';
		handle.addEventListener('dragstart', (event) => {
			if (!dragEnabled) {
				event.preventDefault();
				return;
			}
			this.draggedRuleId = rule.id;
			card.classList.add('is-dragging');
			if (event.dataTransfer) {
				event.dataTransfer.effectAllowed = 'move';
				event.dataTransfer.setData('text/plain', rule.id);
			}
		});
		handle.addEventListener('dragend', () => this.clearRuleDragState());
		const enabled = header.createEl('input', { type: 'checkbox', attr: { 'aria-label': `Enable ${rule.name}`, name: `bpc-rule-enabled-${rule.id}` } });
		enabled.checked = rule.enabled;
		enabled.addEventListener('change', () => this.store.updateRule(rule.id, { enabled: enabled.checked }));
		const name = header.createEl('input', {
			type: 'text',
			cls: 'bpc-rule-card__name',
			attr: { 'aria-label': 'Rule name', autocomplete: 'off', name: `bpc-rule-name-${rule.id}` },
		});
		name.value = rule.name;
		name.addEventListener('change', () => this.store.updateRule(rule.id, { name: name.value.trim() || 'Formatting rule' }));
		const actions = header.createDiv('bpc-rule-card__actions');
		this.iconButton(actions, 'arrow-up', 'Move rule up', actualIndex === 0, () => this.moveRuleAndAnnounce(rule, -1));
		this.iconButton(actions, 'arrow-down', 'Move rule down', actualIndex === this.store.settings.rules.length - 1, () => this.moveRuleAndAnnounce(rule, 1));
		this.iconButton(actions, 'copy', 'Duplicate rule', false, () => this.store.duplicateRule(rule.id));
		this.iconButton(actions, 'trash-2', 'Delete rule', false, () => {
			new ConfirmDeleteRuleModal(this.app, rule.name, () => this.store.deleteRule(rule.id)).open();
		});

		const body = card.createDiv('bpc-rule-card__body');
		const conditionGroup = this.fieldGroup(body, 'When', 'Match a value');
		const conditionFields = conditionGroup.createDiv('bpc-rule-card__condition-fields');
		const property = this.field(conditionFields, 'Property').createEl('select', { attr: { 'aria-label': 'Property' } });
		const properties = this.properties();
		if (!properties.includes(rule.propertyId)) {
			const unavailable = property.createEl('option', {
				text: `Unavailable · ${this.propertyLabel(rule.propertyId)}`,
			});
			unavailable.value = rule.propertyId;
			unavailable.disabled = true;
			unavailable.title = `${rule.propertyId} is no longer used by this Base.`;
		}
		for (const propertyId of properties) {
			const option = property.createEl('option', { text: this.propertyLabel(propertyId) });
			option.value = propertyId;
			option.title = propertyId;
		}
		property.value = rule.propertyId;

		const operator = this.field(conditionFields, 'Condition').createEl('select', { attr: { 'aria-label': 'Condition' } });
		for (const value of RULE_OPERATORS) {
			const option = operator.createEl('option', { text: OPERATOR_LABELS[value] });
			option.value = value;
		}
		operator.value = rule.operator;
		operator.addEventListener('change', () => this.store.updateRule(rule.id, { operator: operator.value as ConditionalRule['operator'] }));

		const valueField = this.field(conditionFields, 'Value');
		const operand = valueField.createEl('input', {
			type: 'text',
			attr: { 'aria-label': 'Comparison value', autocomplete: 'off', name: `bpc-rule-value-${rule.id}` },
		});
		operand.value = rule.operand ?? '';
		operand.disabled = !operatorNeedsOperand(rule.operator);
		// The values come from the property the field shows now: the card is not always drawn again
		// before the next keystroke after a Property change.
		let suggestions: { propertyId: string; values: string[] } | null = null;
		const currentSuggestions = (): string[] => {
			if (suggestions?.propertyId !== property.value) {
				suggestions = { propertyId: property.value, values: this.valueSuggestions(property.value) };
			}
			return suggestions.values;
		};
		const updatePlaceholder = (): void => {
			operand.placeholder = operand.disabled
				? 'Not required'
				: currentSuggestions().length ? 'Type or choose a value…' : 'Enter a value…';
		};
		const suggest = new RuleValueSuggest(this.app, operand, currentSuggestions, (value) => {
			this.store.updateRule(rule.id, { operand: value });
		});
		this.valueSuggests.add(suggest);
		updatePlaceholder();
		operand.addEventListener('change', () => this.store.updateRule(rule.id, { operand: operand.value }));
		property.addEventListener('change', () => {
			updatePlaceholder();
			this.store.updateRule(rule.id, { propertyId: property.value });
		});

		const formattingGroup = this.fieldGroup(body, 'Then', 'Apply this format');
		const formattingFields = formattingGroup.createDiv('bpc-rule-card__format-fields');
		const target = this.field(formattingFields, 'Apply to').createEl('select', { attr: { 'aria-label': 'Apply formatting to' } });
		const cellTarget = target.createEl('option', { text: 'Cell' });
		cellTarget.value = 'cell';
		const rowTarget = target.createEl('option', { text: 'Entire row' });
		rowTarget.value = 'row';
		target.value = rule.target;
		target.addEventListener('change', () => {
			const next = target.value as ConditionalRule['target'];
			this.store.updateRule(rule.id, { target: next });
		});

		const scope = this.field(formattingFields, 'Available in').createEl('select', { attr: { 'aria-label': 'Rule scope' } });
		const viewScope = scope.createEl('option', { text: 'This view' });
		viewScope.value = 'view';
		const baseScope = scope.createEl('option', { text: 'All views' });
		baseScope.value = 'base';
		scope.value = rule.scope ?? 'base';
		scope.addEventListener('change', () => this.store.updateRule(rule.id, { scope: scope.value as ConditionalRule['scope'] }));

		const colorField = this.field(formattingFields, 'Background');
		const color = colorField.createEl('button', { cls: 'bpc-rule-color', attr: { type: 'button', 'aria-label': 'Choose background color' } });
		if (rule.color) {
			const resolved = rule.color.kind === 'preset' ? resolvePreset(rule.color.name, this.store.getPaletteTemplateId()) : resolveRuleColor(rule.color.hex);
			color.style.setProperty('--bpc-rule-color', resolved.dot);
			color.createSpan({ cls: 'bpc-rule-color__dot' });
			const colorName = rule.color.kind === 'preset' && rule.color.name === 'default' ? 'Muted' : resolved.label;
			color.createSpan({ text: `${colorName} · ${effectiveRuleBackgroundOpacity(rule.color, rule.backgroundOpacity)}%` });
		} else {
			color.addClass('is-automatic');
			const icon = color.createSpan('bpc-rule-color__auto');
			setIcon(icon, 'minus-circle');
			color.createSpan({ text: 'None' });
		}
		color.addEventListener('click', () => {
			this.popover?.close();
			this.popover = new RuleColorPopover(
				this.store.getPaletteTemplateId(),
				'Background color',
				false,
				(next) => this.store.updateRule(rule.id, {
					color: next,
					...(next ? {} : { backgroundOpacity: undefined, overridePillColors: false }),
				}),
				{
					stored: rule.backgroundOpacity,
					onChange: (next) => this.store.updateRule(rule.id, { backgroundOpacity: next }),
				},
				true,
			);
			this.popover.open(color, rule.color);
		});

		const fontField = this.field(formattingFields, 'Text');
		const fontColor = fontField.createEl('button', {
			cls: 'bpc-rule-color bpc-rule-font-color',
			attr: { type: 'button', 'aria-label': 'Choose text color' },
		});
		this.renderRuleColorButton(fontColor, rule.fontColor, 'Automatic');
		fontColor.addEventListener('click', () => {
			this.popover?.close();
			this.popover = new RuleColorPopover(
				this.store.getPaletteTemplateId(),
				'Text color',
				true,
				(next) => this.store.updateRule(rule.id, { fontColor: next }),
			);
			this.popover.open(fontColor, rule.fontColor);
		});

		const styleField = formattingFields.createDiv('bpc-rule-field bpc-rule-text-styles');
		styleField.createSpan({ text: 'Treatments', cls: 'bpc-rule-field__label' });
		const styles = styleField.createDiv('bpc-rule-text-style-buttons');
		this.styleToggle(styles, 'bold', 'Bold', rule.bold === true, () =>
			this.store.updateRule(rule.id, { bold: !rule.bold }));
		this.styleToggle(styles, 'strikethrough', 'Strikethrough', rule.strikethrough === true, () =>
			this.store.updateRule(rule.id, { strikethrough: !rule.strikethrough }));
		const override = this.styleToggle(styles, 'paint-bucket', 'Override pill colors', rule.overridePillColors === true, () =>
			this.store.updateRule(rule.id, { overridePillColors: !rule.overridePillColors }));
		override.addClass('bpc-rule-style-toggle--pills');
		override.createSpan({
			text: 'Replace individual pill backgrounds',
			cls: 'bpc-rule-style-toggle__detail',
		});
		override.disabled = !rule.color;
		override.title = rule.color ? 'Apply the rule background to pills' : 'Choose a background first';
	}

	private bindRuleDropTarget(card: HTMLElement, targetRule: ConditionalRule, enabled: boolean): void {
		card.addEventListener('dragover', (event) => {
			if (!enabled || !this.draggedRuleId || this.draggedRuleId === targetRule.id) return;
			event.preventDefault();
			if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
			const before = event.clientY < card.getBoundingClientRect().top + card.getBoundingClientRect().height / 2;
			this.clearDropIndicators();
			card.classList.add(before ? 'is-drop-before' : 'is-drop-after');
		});
		card.addEventListener('dragleave', (event) => {
			if (event.relatedTarget instanceof Node && card.contains(event.relatedTarget)) return;
			card.classList.remove('is-drop-before', 'is-drop-after');
		});
		card.addEventListener('drop', (event) => {
			if (!enabled || !this.draggedRuleId || this.draggedRuleId === targetRule.id) return;
			event.preventDefault();
			const draggedId = this.draggedRuleId;
			const from = this.store.settings.rules.findIndex((candidate) => candidate.id === draggedId);
			const target = this.store.settings.rules.findIndex((candidate) => candidate.id === targetRule.id);
			if (from < 0 || target < 0) return this.clearRuleDragState();
			const before = card.classList.contains('is-drop-before');
			let insertion = target + (before ? 0 : 1);
			if (from < insertion) insertion -= 1;
			this.store.moveRuleTo(draggedId, insertion);
			this.announceRuleMove(draggedId);
			this.clearRuleDragState();
		});
	}

	private moveRuleAndAnnounce(rule: ConditionalRule, direction: -1 | 1): void {
		const index = this.store.settings.rules.findIndex((candidate) => candidate.id === rule.id);
		const target = index + direction;
		if (index < 0 || target < 0 || target >= this.store.settings.rules.length) return;
		this.store.moveRuleTo(rule.id, target);
		this.announceRuleMove(rule.id);
	}

	private announceRuleMove(ruleId: string): void {
		queueMicrotask(() => {
			const rule = this.store.settings.rules.find((candidate) => candidate.id === ruleId);
			const index = this.store.settings.rules.findIndex((candidate) => candidate.id === ruleId);
			const status = this.container?.querySelector<HTMLElement>('.bpc-rule-reorder-status');
			if (rule && index >= 0 && status) status.textContent = `${rule.name} moved to position ${index + 1} of ${this.store.settings.rules.length}.`;
		});
	}

	private clearDropIndicators(): void {
		this.container?.querySelectorAll('.bpc-rule-card.is-drop-before, .bpc-rule-card.is-drop-after')
			.forEach((card) => card.classList.remove('is-drop-before', 'is-drop-after'));
	}

	private clearRuleDragState(): void {
		this.draggedRuleId = null;
		this.clearDropIndicators();
		this.container?.querySelectorAll('.bpc-rule-card.is-dragging')
			.forEach((card) => card.classList.remove('is-dragging'));
	}

	private properties(): string[] {
		if (this.allowedProperties) {
			const priority = this.priorityProperties.filter((propertyId) => this.allowedProperties?.has(propertyId));
			const remaining = [...this.allowedProperties]
				.filter((propertyId) => !priority.includes(propertyId))
				.sort((first, second) => this.propertyLabel(first).localeCompare(this.propertyLabel(second), undefined, { numeric: true }));
			return [...new Set([...priority, ...remaining])];
		}
		return [...new Set([...this.priorityProperties, ...this.store.allKnownProperties()])];
	}

	private propertyLabel(propertyId: string): string {
		return this.tableScope
			? getNativePropertyDisplayName(this.app, this.tableScope, propertyId) ?? displayPropertyName(propertyId)
			: displayPropertyName(propertyId);
	}

	private valueSuggestions(propertyId: string): string[] {
		if (this.tableScope) {
			const native = getNativeResultPropertyValues(this.app, this.tableScope, [propertyId]);
			if (native.available) {
				return [...(native.values.get(propertyId) ?? [])]
					.filter((value) => value.trim().length > 0)
					.sort((first, second) => first.localeCompare(second, undefined, { numeric: true }));
			}
		}
		return this.store.allOptions()
			.filter((option) => option.propertyId === propertyId && option.value.trim())
			.map((option) => option.value)
			.sort((first, second) => first.localeCompare(second, undefined, { numeric: true }));
	}

	private closeValueSuggests(): void {
		for (const suggest of this.valueSuggests) suggest.close();
		this.valueSuggests.clear();
	}

	private field(container: HTMLElement, label: string): HTMLElement {
		const field = container.createEl('label', { cls: 'bpc-rule-field' });
		field.createSpan({ text: label, cls: 'bpc-rule-field__label' });
		return field;
	}

	private fieldGroup(container: HTMLElement, label: string, detail: string): HTMLElement {
		const group = container.createDiv('bpc-rule-field-group');
		group.setAttribute('role', 'group');
		const labelId = `bpc-rule-field-group-${this.fieldGroupSequence += 1}`;
		group.setAttribute('aria-labelledby', labelId);
		const legend = group.createDiv('bpc-rule-field-group__legend');
		legend.id = labelId;
		legend.createEl('strong', { text: label });
		legend.createSpan({ text: detail });
		return group;
	}

	private renderRuleColorButton(button: HTMLElement, color: RuleColor | undefined, fallback: string): void {
		if (!color) {
			button.addClass('is-automatic');
			const icon = button.createSpan('bpc-rule-color__auto');
			setIcon(icon, 'contrast');
			button.createSpan({ text: fallback });
			return;
		}
		const resolved = color.kind === 'preset'
			? resolvePreset(color.name, this.store.getPaletteTemplateId())
			: resolveRuleColor(color.hex);
		button.style.setProperty('--bpc-rule-color', resolved.dot);
		button.createSpan({ cls: 'bpc-rule-color__dot' });
		button.createSpan({ text: color.kind === 'preset' && color.name === 'default' ? 'Muted' : resolved.label });
	}

	private styleToggle(
		container: HTMLElement,
		icon: string,
		label: string,
		pressed: boolean,
		action: () => void,
	): HTMLButtonElement {
		const button = container.createEl('button', {
			cls: 'clickable-icon bpc-rule-style-toggle',
			attr: { type: 'button', 'aria-label': label, 'aria-pressed': String(pressed), title: label },
		});
		setIcon(button, icon);
		button.createSpan({ text: label });
		button.addEventListener('click', action);
		return button;
	}

	private iconButton(container: HTMLElement, icon: string, label: string, disabled: boolean, action: () => void): void {
		const button = container.createEl('button', { cls: 'clickable-icon', attr: { type: 'button', 'aria-label': label, title: label } });
		button.disabled = disabled;
		setIcon(button, icon);
		button.addEventListener('click', action);
	}
}

class RuleValueSuggest extends AbstractInputSuggest<string> {
	constructor(
		app: App,
		input: HTMLInputElement,
		private readonly values: () => readonly string[],
		onSelect: (value: string) => void,
	) {
		super(app, input);
		this.limit = 50;
		this.onSelect((value) => {
			this.setValue(value);
			onSelect(value);
		});
	}

	protected getSuggestions(query: string): string[] {
		const values = this.values();
		const normalized = query.trim().toLocaleLowerCase();
		if (!normalized) return [...values];
		return values.filter((value) => value.toLocaleLowerCase().includes(normalized));
	}

	renderSuggestion(value: string, element: HTMLElement): void {
		element.textContent = value;
	}
}

interface RuleOpacityControl {
	stored?: number;
	onChange(opacity: number | undefined): void;
}

class RuleColorPopover {
	private panel: HTMLElement | null = null;
	private cleanup: (() => void) | null = null;

	constructor(
		private readonly paletteId: import('../core/types').PaletteTemplateId,
		private readonly label: string,
		private readonly allowAutomatic: boolean,
		private readonly onChange: (color: RuleColor | undefined) => void,
		private readonly opacity?: RuleOpacityControl,
		private readonly allowNone = false,
	) {}

	open(anchor: HTMLElement, current?: RuleColor): void {
		this.close();
		const doc = anchor.ownerDocument;
		const panel = doc.body.createDiv('bpc-popover bpc-rule-color-popover');
		panel.setAttribute('role', 'dialog');
		panel.setAttribute('aria-label', this.label);
		panel.createDiv({ cls: 'bpc-rule-color-popover__title', text: this.label });
		let selectedColor = current;
		let refreshOpacity = (): void => undefined;
		let storedOpacity = this.opacity?.stored;
		const swatches: HTMLButtonElement[] = [];
		const chooseColor = (next: RuleColor, closeAfter = !this.opacity): void => {
			const changed = !selectedColor || ruleColorKey(next) !== ruleColorKey(selectedColor);
			selectedColor = next;
			if (changed && this.opacity) { storedOpacity = defaultRuleBackgroundOpacity(next); this.opacity.onChange(storedOpacity); }
			this.onChange(next);
			for (const swatch of swatches) {
				swatch.setAttribute('aria-pressed', String(swatch.dataset.bpcRuleColor === ruleColorKey(next)));
			}
			refreshOpacity();
			if (closeAfter) this.close();
		};
		if (this.allowNone) {
			const none = panel.createEl('button', {
				cls: 'clickable-icon bpc-rule-color-auto',
				attr: {
					type: 'button',
					'aria-pressed': String(current === undefined),
					'aria-label': 'Remove background color',
				},
			});
			const icon = none.createSpan();
			setIcon(icon, 'minus-circle');
			const copy = none.createSpan();
			copy.createEl('strong', { text: 'No background' });
			copy.createSpan({ text: 'Leave the native cell background unchanged' });
			none.addEventListener('click', () => {
				selectedColor = undefined;
				this.opacity?.onChange(undefined);
				this.onChange(undefined);
				this.close();
			});
		}
		if (this.allowAutomatic) {
			const automatic = panel.createEl('button', {
				cls: 'clickable-icon bpc-rule-color-auto',
				attr: {
					type: 'button',
					'aria-pressed': String(current === undefined),
					'aria-label': 'Use automatic accessible text color',
				},
			});
			const icon = automatic.createSpan();
			setIcon(icon, 'contrast');
			const copy = automatic.createSpan();
			copy.createEl('strong', { text: 'Automatic' });
			copy.createSpan({ text: 'Match the background with accessible contrast' });
			automatic.addEventListener('click', () => {
				this.onChange(undefined);
				this.close();
			});
		}
		const grid = panel.createDiv('bpc-swatch-grid');
		const neutral = grid.createEl('button', {
			cls: 'clickable-icon bpc-swatch bpc-swatch--neutral',
			attr: { type: 'button', 'aria-label': 'Muted', title: 'Muted' },
		});
		neutral.dataset.bpcRuleColor = 'preset:default';
		swatches.push(neutral);
		neutral.setAttribute('aria-pressed', String(current?.kind === 'preset' && current.name === 'default'));
		neutral.addEventListener('click', () => chooseColor({ kind: 'preset', name: 'default' }));
		for (const [index] of paletteTemplate(this.paletteId).colors.entries()) {
			const name = palettePresetName(this.paletteId, index);
			const resolved = resolvePreset(name, this.paletteId);
			const swatch = grid.createEl('button', { cls: 'clickable-icon bpc-swatch', attr: { type: 'button', 'aria-label': resolved.label, title: resolved.label } });
			swatch.style.setProperty('--bpc-swatch', resolved.dot);
			swatch.dataset.bpcRuleColor = `preset:${name}`;
			swatches.push(swatch);
			swatch.setAttribute('aria-pressed', String(current?.kind === 'preset' && current.name === name));
			swatch.addEventListener('click', () => chooseColor({ kind: 'preset', name }));
		}
		const custom = panel.createDiv('bpc-custom-color');
		custom.createEl('label', { text: 'Custom', cls: 'bpc-custom-color__label' });
		const inputs = custom.createDiv('bpc-custom-color__inputs');
		const initial = current?.kind === 'custom' ? current.hex : '#3498DB';
		const picker = inputs.createEl('input', { cls: 'bpc-custom-color__picker', attr: { type: 'color', 'aria-label': 'Custom color' } });
		picker.value = initial;
		const text = inputs.createEl('input', {
			cls: 'bpc-custom-color__text',
			attr: { type: 'text', 'aria-label': 'Custom hex color', autocomplete: 'off', name: 'bpc-rule-custom-color' },
		});
		text.value = initial;
		text.spellcheck = false;
		text.placeholder = 'Hex color';
		const error = custom.createDiv('bpc-custom-color__error');
		error.setAttribute('aria-live', 'polite');
		const apply = (value: string) => {
			const hex = normalizeHex(value);
			if (!hex) {
				text.setAttribute('aria-invalid', 'true');
				error.textContent = 'Use a 3 or 6 digit hex color.';
				return;
			}
			text.removeAttribute('aria-invalid');
			error.textContent = '';
			text.value = hex;
			picker.value = hex;
			chooseColor({ kind: 'custom', hex }, false);
		};
		picker.addEventListener('input', () => apply(picker.value));
		text.addEventListener('change', () => apply(text.value));
		text.addEventListener('keydown', (event) => {
			event.stopPropagation();
			if (event.key === 'Enter') apply(text.value);
		});
		text.addEventListener('pointerdown', (event) => event.stopPropagation());
		text.addEventListener('click', (event) => event.stopPropagation());
		if (this.opacity) {

			const opacitySection = panel.createDiv('bpc-rule-opacity');
			const opacityHeader = opacitySection.createDiv('bpc-rule-opacity__header');
			opacityHeader.createEl('label', { text: 'Opacity' });
			const reset = opacityHeader.createEl('button', {
				text: 'Reset',
				cls: 'clickable-icon bpc-rule-opacity__reset',
				attr: { type: 'button', 'aria-label': 'Reset background opacity' },
			});
			const opacityControls = opacitySection.createDiv('bpc-rule-opacity__controls');
			const range = opacityControls.createEl('input', {
				attr: { min: '0', max: '100', step: '1', 'aria-label': 'Background opacity percentage' },
			});
			range.type = 'range';
			const number = opacityControls.createEl('input', {
				cls: 'bpc-rule-opacity__number',
				attr: { min: '0', max: '100', step: '1', 'aria-label': 'Background opacity percentage value' },
			});
			number.type = 'number';
			opacityControls.createSpan({ text: '%', cls: 'bpc-rule-opacity__suffix' });
			const description = opacitySection.createDiv('bpc-rule-opacity__description');
			const setOpacity = (value: number): void => {
				if (!selectedColor) return;
				storedOpacity = Math.max(0, Math.min(100, Math.round(value)));
				range.value = String(storedOpacity);
				number.value = String(storedOpacity);
				this.opacity?.onChange(storedOpacity);
				refreshOpacity();
			};
			refreshOpacity = () => {
				const enabled = Boolean(selectedColor);
				opacitySection.classList.toggle('is-disabled', !enabled);
				range.disabled = !enabled;
				number.disabled = !enabled;
				if (!selectedColor) {
					range.value = '0';
					number.value = '0';
					description.textContent = 'Choose a background to adjust its tint.';
					reset.disabled = true;
					return;
				}
				const defaultValue = defaultRuleBackgroundOpacity(selectedColor);
				const effective = effectiveRuleBackgroundOpacity(selectedColor, storedOpacity);
				range.value = String(effective);
				number.value = String(effective);
				description.textContent = effective === defaultValue
					? `Using the ${defaultValue}% default for this color.`
					: `Hover uses ${Math.min(100, effective + 6)}%.`;
				reset.disabled = effective === defaultValue;
			};
			range.addEventListener('input', () => setOpacity(Number(range.value)));
			number.addEventListener('change', () => setOpacity(Number(number.value)));
			reset.addEventListener('click', () => {
				if (!selectedColor) return;
				storedOpacity = defaultRuleBackgroundOpacity(selectedColor);
				this.opacity?.onChange(storedOpacity);
				refreshOpacity();
			});
			refreshOpacity();
		}
		positionBoundedPopover(panel, {rect: anchor.getBoundingClientRect()});
		const outside = (event: PointerEvent) => { if (!panel.contains(event.target as Node) && event.target !== anchor) this.close(); };
		const keyboard = (event: KeyboardEvent) => { if (event.key === 'Escape') this.close(); };
		doc.addEventListener('pointerdown', outside, true);
		panel.addEventListener('keydown', keyboard);
		this.panel = panel;
		this.cleanup = managePopover(panel, {trigger: anchor, close: () => this.close(), cleanup: () => {doc.removeEventListener('pointerdown', outside, true); panel.removeEventListener('keydown', keyboard); panel.remove();}});
	}

	close(): void {
		this.cleanup?.();
		this.cleanup = null;
		this.panel = null;
	}
}

function ruleColorKey(color: RuleColor): string {
	return color.kind === 'preset' ? `preset:${color.name}` : `custom:${color.hex}`;
}

type ScaleShape = 'two' | 'three' | 'target' | 'custom';

const SCALE_SHAPES: ReadonlyArray<readonly [ScaleShape, string]> = [
	['two', 'Low → high'],
	['three', 'Low → middle → high'],
	['target', 'Around a target'],
	['custom', 'Custom stops'],
];

const ANCHOR_OPTIONS: ReadonlyArray<readonly [string, string]> = [
	['min', 'Lowest'],
	['mid', 'Middle'],
	['max', 'Highest'],
	['number', 'Number'],
];

/** Which of the editor's shapes a scale's stops make. */
export function scaleShape(stops: readonly ScaleStop[]): ScaleShape {
	const at = stops.map((stop) => stop.at);
	if (at.length === 2 && at[0] === 'min' && at[1] === 'max') return 'two';
	if (at.length === 3 && at[0] === 'min' && at[1] === 'mid' && at[2] === 'max') return 'three';
	const [low, middle, high] = at;
	if (
		at.length === 3 && typeof low === 'number' && typeof middle === 'number' && typeof high === 'number' &&
		low < middle && Math.abs((middle - low) - (high - middle)) < 1e-9 &&
		stops[0] !== undefined && stops[2] !== undefined && ruleColorKey(stops[0].color) === ruleColorKey(stops[2].color)
	) return 'target';
	return 'custom';
}

/** A scale's stops in another shape, keeping its low and high colors. */
export function stopsForShape(
	shape: Exclude<ScaleShape, 'custom'>,
	stops: readonly ScaleStop[],
	range: { min: number; max: number } | null,
): ScaleStop[] {
	const low = stops[0]?.color ?? { kind: 'preset', name: 'pomegranate' };
	const high = stops[stops.length - 1]?.color ?? { kind: 'preset', name: 'green-sea' };
	const middle = stops.length === 3 && stops[1] ? stops[1].color : { kind: 'preset', name: 'sun-flower' } as RuleColor;
	if (shape === 'two') return [{ at: 'min', color: low }, { at: 'max', color: high }];
	if (shape === 'three') return [{ at: 'min', color: low }, { at: 'mid', color: middle }, { at: 'max', color: high }];
	const target = range ? roundNice((range.min + range.max) / 2) : 0;
	const distance = range && range.max > range.min ? roundNice((range.max - range.min) / 2) : 1;
	return targetStops(target, distance, high, low);
}

function targetStops(target: number, distance: number, near: RuleColor, far: RuleColor): ScaleStop[] {
	return [
		{ at: target - distance, color: far },
		{ at: target, color: near },
		{ at: target + distance, color: far },
	];
}

function anchorLabel(at: ScaleAnchor, range: { min: number; max: number } | null): string {
	if (typeof at === 'number') return String(at);
	const label = at === 'min' ? 'Lowest' : at === 'max' ? 'Highest' : 'Middle';
	if (!range) return label;
	const value = at === 'min' ? range.min : at === 'max' ? range.max : (range.min + range.max) / 2;
	return `${label} · ${roundNice(value)}`;
}

function roundNice(value: number): number {
	return Number(value.toPrecision(4));
}

class ConfirmDeleteRuleModal extends Modal {
	constructor(app: App, private readonly ruleName: string, private readonly onConfirm: () => void) { super(app); }
	onOpen(): void {
		this.setTitle('Delete formatting rule?');
		this.contentEl.createEl('p', { text: `“${this.ruleName}” will be permanently removed. Your notes and Base files will not be changed.` });
		const actions = this.contentEl.createDiv('bpc-confirm-modal__actions');
		const cancel = actions.createEl('button', { text: 'Cancel', attr: { type: 'button' } });
		cancel.addEventListener('click', () => this.close());
		const remove = actions.createEl('button', { text: 'Delete rule', cls: 'mod-warning', attr: { type: 'button' } });
		remove.addEventListener('click', () => { this.onConfirm(); this.close(); });
		remove.focus();
	}
	onClose(): void { this.contentEl.empty(); }
}
