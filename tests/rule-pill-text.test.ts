import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

// Which declarations of styles.css reach a pill inside a row or cell that a rule formats.
const STYLES = readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');

/** The top-level style rules of a stylesheet: each selector with its declarations. */
function styleRules(css: string): Array<{ selector: string; declarations: Map<string, string> }> {
	const rules: Array<{ selector: string; declarations: Map<string, string> }> = [];
	const source = css.replace(/\/\*[\s\S]*?\*\//g, '');
	let depth = 0;
	let start = 0;
	let selector = '';
	for (let index = 0; index < source.length; index++) {
		const character = source[index];
		if (character === '{') {
			if (depth === 0) {
				selector = source.slice(start, index).trim();
				start = index + 1;
			}
			depth++;
		} else if (character === '}') {
			depth--;
			if (depth === 0) {
				// At-rules (@media, @keyframes) hold no rule that reaches a pill in a formatted row.
				if (!selector.startsWith('@')) {
					const declarations = new Map<string, string>();
					for (const declaration of source.slice(start, index).split(';')) {
						const colon = declaration.indexOf(':');
						if (colon > 0) declarations.set(declaration.slice(0, colon).trim(), declaration.slice(colon + 1).trim());
					}
					rules.push({ selector, declarations });
				}
				start = index + 1;
			}
		}
	}
	return rules;
}

const RULES = styleRules(STYLES);

afterEach(() => {
	document.body.replaceChildren();
	document.body.classList.remove('theme-dark');
});

function pillIn(target: 'row' | 'cell', classes: string[]): HTMLElement {
	const row = document.body.createDiv('bases-view').createDiv('bases-tr');
	const cell = row.createDiv('bases-td');
	const formatted = target === 'row' ? row : cell;
	formatted.classList.add(target === 'row' ? 'bpc-rule-row' : 'bpc-rule-cell', ...classes);
	return cell.createDiv('metadata-property-value')
		.createDiv('multi-select-pill bpc-pill bpc-pill--colored bpc-pill-style-solid');
}

function matches(element: HTMLElement, selector: string): boolean {
	try {
		return element.matches(selector);
	} catch {
		// A selector jsdom cannot read, such as `::highlight()`, styles a pseudo-element, never the pill.
		return false;
	}
}

/** The value each matching rule declares for `property` on `element`, in stylesheet order. */
function declared(element: HTMLElement, property: string): string[] {
	const values: string[] = [];
	for (const rule of RULES) {
		const value = rule.declarations.get(property);
		if (value && matches(element, rule.selector)) values.push(value.replace(/\s*!important$/, ''));
	}
	return values;
}

describe('rule text colour on pills', () => {
	for (const target of ['row', 'cell'] as const) {
		for (const theme of ['light', 'dark'] as const) {
			it(`leaves pills their own text colour in a ${target} rule (${theme})`, () => {
				document.body.classList.toggle('theme-dark', theme === 'dark');
				const pill = pillIn(target, ['bpc-rule-has-background', 'bpc-rule-has-foreground']);

				expect(declared(pill, 'color').some((value) => value.includes('--bpc-rule-fg'))).toBe(false);
				// The rule's forced fill on the cell's value is inherited; the pill resets it.
				expect(declared(pill, '-webkit-text-fill-color').map((value) => value.toLowerCase())).toEqual(['currentcolor']);
			});

			it(`gives pills the rule's text colour when the ${target} rule overrides pill colours (${theme})`, () => {
				document.body.classList.toggle('theme-dark', theme === 'dark');
				const pill = pillIn(target, ['bpc-rule-has-background', 'bpc-rule-has-foreground', 'bpc-rule-override-pills']);

				expect(declared(pill, 'color')).toContain(`var(--bpc-rule-fg-${theme})`);
				expect(declared(pill, '-webkit-text-fill-color').at(-1)).toBe(`var(--bpc-rule-fg-${theme})`);
				expect(declared(pill, 'background-color')).toContain('var(--bpc-rule-bg)');
			});
		}
	}
});
