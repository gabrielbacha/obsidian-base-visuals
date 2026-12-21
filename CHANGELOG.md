# Changelog

All notable changes to Bases Visuals are documented here.

## 0.21.0 — 2026-12-21

- **Color scales.** A number column can now be shaded by value, like the color scales of a spreadsheet. Choose **Low → high**, **Low → middle → high**, or **Around a target** (the target gets one color and values fade to another the further away they are), pick the colors and the strength, and each stop can sit at the lowest, middle or highest value or at a fixed number. The lowest and highest come from every row the view shows, so scrolling does not change a color, and a change to one note updates the rest of the column. A matching rule still wins over the scale. Scales are saved with the rules in the Base file; older versions of the plugin keep them unchanged. ([#1](https://github.com/gabrielbacha/obsidian-base-visuals/issues/1))
- **Pills keep their own text colour in formatted rows and cells.** A rule's text colour was forced onto every pill in the row or cell, so a solid pill under a rule of the same hue was unreadable (blue on blue). Pills now keep their colours; with **Override pill colors** on, they take the rule's background and text colour as before.
- **The rule editor follows the Property you choose.** After a rule's Property changed, the Value field still suggested the old property's values. In a Base whose file the plugin had just written, the open editor also stopped updating: Obsidian reads the file again after each save and gives the view a new config, and the plugin then dropped the settings the editor was showing. A view is now known by its file, name and type, so it keeps the same settings across these reloads, and changes made to the view elsewhere still come in.
- **View rules save in a Base with several views.** The plugin read a view's name in a way that always came back empty, so in a Base with more than one view it could not tell which view to save to, and a new rule (which applies to the current view) was not saved.

## 0.20.2 — 2026-11-14

- **Changes always go to the right Base.** A colour or rule change that was saved after a short delay could reach another Base when you switched notes or panes before the save. The save now stays with the file and view where you made the change.
- **The plugin reads a Base file again when a pane opens another Base.** Before, it could use cached settings from the Base that the pane showed before.
- Plugin links now go to Mindful Apps.

## 0.20.1 — 2026-11-05

- **No more freezes with embedded Bases.** Finding the table a cell belongs to could search every open note's internals for each cell and column, and a failed search was never remembered. With a Base embedded in a note, this blocked Obsidian for 10–50 seconds on a tab switch. A table found once is now matched by its element, only the note that holds the cell is searched, and a failed search is remembered until the layout changes. Class changes outside a Base no longer trigger any work. ([#2](https://github.com/gabrielbacha/obsidian-base-visuals/issues/2))
- **Row rules hold when their column is scrolled out of view.** A Base renders only the columns in view, so a row rule lost its colour as soon as the column it tests scrolled away. The value now comes from the row's note in the Base's results (found through its name column, or by position when every row is shown), or failing that from what the row last showed. ([#5](https://github.com/gabrielbacha/obsidian-base-visuals/issues/5))
- **Empty cells stay empty in formatted rows and cells.** A rule's text colour also coloured the hidden placeholder of an empty cell, so “No value” appeared once the rule matched. ([#4](https://github.com/gabrielbacha/obsidian-base-visuals/issues/4))

## 0.20.0 — 2026-10-04

- **Select columns declared in the Base's own `properties` block show as pills.** Options written there as a map (`done: green`) or as a list (`[low, { value: high, color: orange }]`) now give select cells, list pills and group headings their colour. Before, only options in `basesStudio` were read, so these columns showed plain text and their groups took a strategy colour. A colour set on a value in the plugin still wins. Nothing is written back to the file.
- Select pills are as wide as their text, not the whole cell, and a column's custom or muted text colour no longer paints over the pill's own text colour.
- **URLs inside text cells open on a click or a tap.** A text value such as `see https://example.com` showed the address as plain text, and a click on it started editing. Each URL is now underlined in the link colour and opens in the browser; a click or tap on the rest of the text still edits it, and the text is never changed. On touch screens, a tap on a URL does not open the keyboard.

## 0.19.0 — 2026-09-29

- **Large grouped tables no longer lag.** A change in one cell restyled the whole table, so a render that touched every cell took time that grew with the square of the rows (100 rows: about 14 s in tests, now under 0.1 s). A value or property seen for the first time no longer restyles the table either, since it changes no colour.
- A click on a file name opens the note again; a click on the empty part of the cell renames it. Obsidian shows the name as a `span.internal-link`, which the plugin did not treat as a link. The main column's link style now applies to it too.
- The toolbar buttons can no longer be moved without end when the toolbar has no Sort button.
- **Status marks** (`@gabrielbacha/bases-contract` 2.1.0). A select option that BaseStudio gives a workflow category (`todo`, `active`, `done`) shows the same mark as in BaseStudio: a dashed circle, a dotted circle or a check, on its pills and group headings. Filters never use the category.

## 0.18.0 — 2026-09-28

- **One block for everything both apps add to a Base: `basesStudio`** (`@gabrielbacha/bases-contract` 2.0.0). At the root it holds the palette, each property's record (type, options with their colours, pill strategy, column style, default value), the Base rules, detail layouts and toolbar settings. Inside each view it holds that view's settings, its columns' wrap and style, and its rules.
- Bases saved by older releases (`basesVisuals`, `basesVisualsView`, `basesVisualsColumnAppearance`, `basesVisualsBase`, and BaseStudio's `basesEditor` and `basesEditorView`) are read as before. Opening a Base never changes it; the first intentional edit moves the whole file into `basesStudio` and removes the old blocks. **Older releases of the plugin do not read `basesStudio`: update the plugin on every device.**
- A value has one colour, stored on its option (`color`: a palette preset, a hex, or `none`), whether BaseStudio declares the option or not. The separate declared-colour path is gone.
- Share one contract with BaseStudio: YAML patching, rule matching, colours, strategies, the block merge, names and row heights are no longer kept as a separate copy in the plugin.
- A rule's background opacity means the same in both apps: 0–100, where a missing value means 100. Older blocks keep the tint they showed (12%, or 3% for Muted); the move into `basesStudio` writes it explicitly. Rules no longer store `scope`: the block they are in gives it.
- Single-value select columns declared by BaseStudio show as pills in Obsidian, with their option labels.
- Edits made to an open Base in another app are picked up without reopening it.
- Inline rename repairs the typed name the way BaseStudio does, and numbers a name already used (“Existing 2”), in place of refusing it.
- A block saved by a newer version is read but never rewritten.
- Column style is read by the shared contract, so BaseStudio shows the same tones, colours, bold and alignment (Auto, Left, Center, Right). A custom colour is adjusted per theme so it stays readable in dark mode, and the rule colours are offered as one-click swatches.

## 0.17.0 — 2026-09-22

- Preserve unknown `basesVisuals` and `basesVisualsView` fields, nested fields, malformed entries, and newer schema versions when saving recognized settings.
- Rebase compatible writes onto the latest `.base` contents and report same-setting conflicts instead of overwriting another editor's changes.
- Stop pruning configuration merely because a property is temporarily absent; cleanup remains an explicit, confirmed action.
- Show Obsidian notices when `.base` persistence fails instead of silently continuing with only in-memory state.
- Patch YAML/JSON extension records through source ranges so comments, quoted keys, formatting, and unrelated Base data survive saves.
- Store view-scoped column appearance in `basesVisualsView` schema 2 and migrate the legacy view key only after an intentional edit.
- Merge concurrent changes at field granularity, detect duplicate rule identities, and keep future option and strategy variants opaque.
- Keep opening and hydrating a Base read-only; alias normalization and legacy migration become durable only with a user edit.

## 0.16.0 — 2026-09-16

- Add direct in-cell filename editing to Base table rows without interfering with the filename link.
- Preserve the file's folder and extension, reject invalid or duplicate names, and report failures through Obsidian notices.
- Resolve each row through its native Bases entry so renaming remains reliable in grouped and virtualized tables.

## 0.15.0 — 2026-09-15

- Add an accessible **+** button to writable list-property group headings.
- Open Obsidian's native new-note prompt with the clicked group value already assigned while preserving Base creation defaults.
- Add a per-property **Wrap pills** option for flowing long list values onto additional lines.
- Make new column-appearance changes Base-wide by default while preserving explicit view overrides.
- Require Obsidian 1.10.2 for the supported Bases file-creation API.

## 0.14.0 — 2026-09-02

- Store Base-wide visual choices once in a sparse, portable top-level `basesVisuals` block instead of copying a complete registry into every view.
- Keep automatically discovered properties and values in memory so opening or scrolling a Base no longer grows its file.
- Migrate legacy `basesVisualsBase` blocks while discarding default-only values and settings unrelated to the current Base.
- Scope **Clean unused** to the current Base result set instead of treating values elsewhere in the vault as locally used.

## 0.13.2 — 2026-08-31

- Add collapsible property categories to the Pill colors manager with clear chevrons and keyboard-accessible title controls.
- Save collapsed categories by canonical property ID across manager and Obsidian reloads while temporarily expanding search results.
- Prevent theme button hover and focus styles from turning disclosure headers into oversized gray controls.

## 0.13.1 — 2026-08-31

- Rework conditional-formatting treatments so long actions no longer overlap or clip.
- Give Override pill colors a dedicated full-width setting row with supporting text.
- Truncate long color summaries cleanly and remove intrusive field-group tooltips.
- Allocate more room to formatting controls while retaining the responsive stacked layout.

## 0.13.0 — 2026-08-31

- Make new conditional-formatting rules visually empty until a treatment is selected.
- Add a true No background action and rename the conditional neutral treatment to Muted.
- Replace browser datalist value completion with Obsidian's native suggestion menu.
- Restore direct keyboard editing, selection, copying, and pasting in custom hex inputs.
- Add an optional Override pill colors treatment for conditional backgrounds.

## 0.12.0 — 2026-08-31

- Redesign conditional-formatting cards into a responsive When/Then layout without horizontal scrolling.
- Restrict conditional-formatting properties to the current Base and add native value autocomplete.
- Add independent background and exact text colors, including a permanent light Neutral treatment.
- Add optional Bold and Strikethrough text treatments to formatting rules.
- Add per-rule background tint strength from 0–100%, with synchronized controls and a stronger hover state.
- Keep pill appearance changes responsive and persistent across live views and rerendered Base configuration objects.
- Improve compact pill-style and color-strategy controls throughout the full manager and column popovers.
- Preserve backward compatibility by safely discarding the unsupported conditional row-height experiment from saved rules.

## 0.11.0 — 2026-08-31

- Convert Pill style and Color strategy settings into space-efficient live preview dropdown triggers.
- Support continuous live previewing with dropdowns remaining open during option selection.
- Reduce pill preview rounding to 4px to match Obsidian's native multi-select pill styling.
- Streamline Color strategy choices to Smart, Distinct values, Single color, Neutral, and Off.
- Remove redundant single-color swatch palette from Smart mode so automatic heuristics apply cleanly.
- Fix dropdown menu overflow clipping in popovers and modals with fixed body-mounted positioning and auto-flip collision handling.
- Fix right-click column context menu popover interaction and live updates.
- Keep the Reset property button permanently visible in the format manager to eliminate layout shifts.
- Fix column bolding in tables where some rows contain empty cells.

## 0.10.1 — 2026-08-31

- Preserve Solid and Outline pill styles when they are attached to the default Smart color strategy.
- Merge Base-wide visual changes from separate live views instead of letting stale complete records overwrite one another.
- Propagate merged pill settings immediately across every open view of the same `.base` file.
- Serialize `.base` synchronization so an older save cannot finish after and undo a newer change.
- Preserve local edits made while sibling Base settings and canonical property identities are still hydrating.
- Add regression coverage for simultaneous `note.priority_todo` and `note.workstream_todo` style changes.

## 0.10.0 — 2026-08-30

- Add complete arrow, Home, and End keyboard behavior with roving focus to custom row-height, width-scope, and column-tone radio groups.
- Centralize native pill removal for the hover ×, Delete/Backspace, and the right-click manager.
- Prevent active-pill deletion from falling through to Obsidian's cell-level delete behavior when native removal is unavailable.
- Detect unavailable or non-responsive native pill controls and show a throttled compatibility notice instead of failing silently.
- Batch and deduplicate Base DOM mutations with one discovery traversal per changed subtree, including virtualized table updates.
- Clean detached leaves from tracked collections instead of rescanning their complete DOM during teardown.
- Add desktop drag-and-drop ordering for conditional-formatting rules with clear insertion indicators and exact positioning.
- Preserve Move up/down buttons and Alt+Arrow ordering, and announce successful moves to assistive technology.
- Disable ambiguous drag ordering while rule search is filtering the visible list.
- Expand Smart property recognition for suffixed status and priority fields and support more common semantic value aliases.
- Normalize ordered and parenthetical values such as `2.In Progress`, `3.Waiting (for a dependency)`, and `1.P0` before semantic color matching.

## 0.8.0 — 2026-08-29

- Add Soft, Solid, and Outline pill styles per property, independently of its color strategy.
- Use white text for Solid pills and darken bright accents only as much as needed for readable contrast.
- Apply pill styles consistently to live tables, previews, contextual managers, and grouped-value badges.
- Add a confirmed **Clean unused** action that removes stale saved pill settings without changing notes.
- Sort numbered values naturally, so `2` appears before `10` and `17`.
- Assign leading-numbered Distinct values predictably across the nine-color palette.
- Rework grouped-value badges into a flush U shape with square top corners and rounded bottom corners.
- Normalize native pill spacing to remove inconsistent left padding across property types.
- Refresh pill styles immediately after settings changes and recover them when Obsidian rewrites rendered classes.

## 0.7.0 — 2026-08-28

- Add Smart, Distinct, Status, Priority, Single color, Neutral, and Off strategies for each property.
- Infer restrained defaults from property IDs and display names while keeping exact value overrides authoritative.
- Add semantic Status and Priority mappings, including ordered labels such as `1. In Progress` and `2. Done`.
- Replace the legacy palette with nine stable named accents and migrate existing preset overrides automatically.
- Generate WCAG AA pill text colors separately for light and dark themes over softer 12% backgrounds.
- Add property-strategy controls to the Format manager and the column-focused pill manager.
- Replace full-width group color banners with neutral headings and accessible colored value badges.
- Render main-column links neutrally at rest, revealing Obsidian's accent on hover and keyboard focus.
- Apply the same contrast system to custom colors, previews, group badges, and conditional formatting.
- Persist explicit property strategies with Base-wide visual data while leaving derived Smart choices unstored.

## 0.6.0 — 2026-08-14

- Store pill colors with each Base and share them across that Base's views.
- Add per-rule **This view** and **All views** scopes for conditional formatting.
- Add an **All views in this base** toggle for column text color and emphasis.
- Copy existing global pill colors and rules into each Base on first use, then let Bases evolve independently.
- Synchronize Base-wide visual settings to newly created views while keeping view-specific rules isolated.
- Move Base-specific visual management to the native **Format** toolbar manager.
- Keep reusable layout presets and manager preferences global.
- Preserve normal Obsidian behavior when the plugin is disabled by using namespaced Base view configuration.

## 0.5.0 — 2026-08-14

- Color grouped table headings with the same property/value color as their matching pills.
- Remove the native gray gap between colored group headings and their rows.
- Add a native **Column appearance** entry to column-header context menus.
- Add view-specific Default, Muted, Faint, and custom text colors for column body cells.
- Add an independent Bold column control that combines with every text treatment.
- Preserve semantic pill colors while gently reducing their prominence in muted or faint columns.
- Open Column appearance as a hoverable, keyboard-accessible submenu beside the native menu.
- Keep column headers unchanged when applying body-cell appearance.
- Display the full author name, Gabriel Bacha, in Obsidian.

## 0.4.0 — 2026-08-13

- Add a native **Layout** toolbar control beside **Format** for Base tables.
- Expose Obsidian's Short, Medium, Tall, and Extra tall row-height settings directly in Layout.
- Add Compact, Standard, Wide, and Maximum column-width presets with **Unset only** and confirmed **All columns** scopes.
- Keep the Layout popover open while testing widths and make its toolbar button toggle the popover closed.
- Add temporary column-header indicators showing which columns match or will change with the selected width.
- Add named saved-layout presets that restore row height, column width, and width scope together.
- Add confirmed column-width reset and confirmation before every operation that overwrites all column widths.
- Add a subtle Base header tint and bold the first configured visible column.
- Persist and validate layout presets through settings schema version 3.

## 0.3.0 — 2026-08-06

- Add an intent-first pill menu with separate color and column-manager views plus native-backed removal from the current row.
- Show column search only for larger value sets and highlight the originally clicked value.
- Refine pill menus with native icons, compact swatches, clearer focus states, and confirmation before removing a value.
- Make conditional-formatting rule fields horizontally scrollable in narrow manager windows.
- Match the Base toolbar with a transparent, compact palette + Format control.
- Add a unified Bases Visuals modal with Pill colors and Conditional formatting tabs.
- Reuse the searchable, property-grouped pill color manager in both the modal and settings.

## 0.2.2

- Match the native two-level Base toolbar item structure.
- Remove the oversized filled appearance from the Conditional formatting action.

## 0.2.1

- Fix the Conditional formatting toolbar button in native Base file views.
- Match Obsidian's current sibling `.bases-header` and `.bases-view` structure.

## 0.2.0

Initial public release.

- Add deterministic Notion-inspired colors for list-property pills.
- Add preset, custom, automatic, and disabled color states.
- Add conditional formatting for matching cells and entire rows.
- Add a native-style Conditional formatting action to Base table toolbars.
- Support native and embedded Base tables, virtualized rows, and pop-out windows.
- Preserve Obsidian's native list editor without modifying notes or Base definitions.
