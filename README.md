# Bases Visuals

Bases Visuals adds compact, Notion-inspired pill colors and conditional formatting to Obsidian Base tables.

<div align="center">
  <h3>Made by <a href="https://www.gabrielbacha.com/?utm_source=obsidian_community&amp;utm_medium=referral&amp;utm_campaign=obsidian_assets&amp;utm_content=bases_visuals_readme_header">Gabriel Bacha</a> at <a href="https://mindfulapps.xyz/?utm_source=obsidian_community&amp;utm_medium=referral&amp;utm_campaign=obsidian_assets&amp;utm_content=bases_visuals_readme_header">Mindful Apps</a></h3>
  <p>
    <a href="https://mindfulapps.xyz/bases-visuals/?utm_source=obsidian_community&amp;utm_medium=referral&amp;utm_campaign=obsidian_assets&amp;utm_content=bases_visuals_readme_header"><strong>Plugin page</strong></a>
    &nbsp;·&nbsp;
    <a href="https://community.obsidian.md/plugins/bases-pill-colors"><strong>Obsidian Community</strong></a>
    &nbsp;·&nbsp;
    <a href="https://basestudio.dev/?utm_source=obsidian_community&amp;utm_medium=referral&amp;utm_campaign=obsidian_assets&amp;utm_content=bases_visuals_readme_header"><strong>BaseStudio</strong></a>
    &nbsp;·&nbsp;
    <a href="https://mindfulapps.xyz/obsidian/?utm_source=obsidian_community&amp;utm_medium=referral&amp;utm_campaign=obsidian_assets&amp;utm_content=bases_visuals_readme_header"><strong>More Obsidian plugins</strong></a>
    &nbsp;·&nbsp;
    <a href="https://github.com/gabrielbacha/obsidian-base-visuals/issues/new?template=feature_request.yml"><strong>Request a feature</strong></a>
  </p>
</div>

From the same developer: [BaseStudio 1.0](https://basestudio.dev/?utm_source=obsidian_community&utm_medium=referral&utm_campaign=basestudio_launch&utm_content=bases_visuals_readme_launch) is out in Obsidian's Community plugins. It's a spreadsheet-style editor for Bases with a mobile layout and standalone desktop app, and pill colours and formatting rules you set in Bases Visuals show up in BaseStudio too. Free up to 30 records per Base (advanced views show 10), then $39 once until 11 February 2027 ($49 after). Closed source; your records stay plain Markdown notes.

## Demo

![Bases Visuals: a Base table's pills are colored automatically; right-clicking an "In progress" pill and picking purple recolors every "In progress" pill; a conditional formatting rule "priority equals High, tint the entire row" tints the three High-priority rows](demo.gif)

## Screenshot

![Bases Visuals: Notion-style pill colors, conditional formatting, and table layouts in an Obsidian Base](Screenshot1.png)

## Features

- Stable automatic colors scoped by property and value
- Named presets plus custom hex colors
- Eight switchable palette templates with full live previews: Default · Bases Visuals plus Sunset spectrum, Desert coast, Editorial, Ocean depth, Ember, Citrus grove, and Electric bloom. Changing a template updates automatic and preset colors per Base while preserving custom colors.
- A centralized manager for every discovered pill color
- Searchable settings manager grouped by property
- Collapsible property categories whose state is remembered across Obsidian reloads
- Long labels stay compact with ellipsis and a full-value tooltip
- Native and embedded Base table support
- Light and dark theme-aware colors
- Ordered conditional-formatting rules for text, lists, checkboxes, inputs, and numbers
- Drag, button, and keyboard ordering for conditional-formatting rules
- Responsive, Base-scoped conditional-formatting cards with value autocomplete
- Balanced treatment controls with a dedicated pill-override row and clean truncation for long color summaries
- Independent background and exact text colors, including a permanent light Muted treatment
- Optional bold and strikethrough conditional formatting
- Per-rule background tint strength from 0–100%, with a slightly stronger hover state
- Color scales that shade number cells by value: low → high, low → middle → high, or by distance from a target
- A native-looking palette button in Base table toolbars
- A compact Layout popover for native row heights and reusable column widths
- Named layout presets that restore row height, width, and application scope together
- Temporary header indicators showing which columns match the selected width
- Subtle table-header tinting and emphasis for the first visible column
- Grouped row headings that automatically mirror the grouped value's pill color
- A compact group-heading button that creates a new note with the clicked list value already assigned
- Inline filename editing from Base tables without opening or context-clicking the note
- View-specific column appearance with muted, faint, custom-color, and bold treatments
- Keyboard-accessible layout, width-scope, and column-tone controls
- Guarded native pill removal that never lets Delete or Backspace clear the whole cell

## Usage

Open a Base table containing a list property. Values receive stable automatic colors as they appear.

- **Left-click** a cell to keep using Obsidian's native value editor.
- Hover or focus a pill to reveal its **×** control. When an individual pill is active, **Delete** or **Backspace** removes only that value rather than clearing the cell.
- **Right-click** a pill for a compact action menu. Open its palette only when changing color, manage every encountered value in that table column, or remove the clicked value from its row.
- Click **Format** in a Base table toolbar to open the Base-scoped manager directly on Pill colors; Conditional formatting remains available in its second tab.
- Click **Layout** to adjust row height, test column-width presets, reset widths, or save the current combination as a reusable layout.
- Use **Unset only** to preserve unrelated manual widths. Header indicators show which columns will change. **All columns** always asks for confirmation.
- Group a table by a colored list property to carry each value's pill color into its group heading. Use the **+** button beside a group to open Obsidian's new-note prompt with that list value already assigned.
- In a `file.name` column, click the empty area of a filename cell to rename that file in place; the filename link itself still opens the note. Press **Enter** or leave the field to save, or press **Escape** to cancel. The file stays in its current folder with its original extension, and duplicate or invalid names are rejected safely.
- Right-click a column header and choose **Column appearance** to de-emphasize, recolor, or bold that field in the current view or every view in the Base.
- For list columns, right-click the header and choose **Pill appearance** to change its color strategy and Soft, Solid, or Outline style without opening the full manager.
- Enable **Wrap pills** there to flow multiple list pills onto additional lines within the column.
- Choose **Format** in the Base toolbar to manage conditional formatting and every discovered property value for that Base.
- In Conditional formatting, choose a property from the current Base and start typing to select a value from Obsidian's suggestion menu. New rules start without a visual treatment. Choose an optional **Background** and its tint percentage, optional **Text** color, Bold or Strikethrough, and whether that background should override pill colors. Explicit text colors render exactly as selected; leave Text on **Automatic** when you want accessible contrast against the background.
- Reorder conditional-formatting rules by dragging their grip, with Move up/down buttons and **Alt+Arrow** retained for keyboard and mobile use.
- Under **Color scales**, click **Add color scale** to shade a number column by value. **Low → high** and **Low → middle → high** place their colors at the column's lowest value, its middle and its highest value, counted over every row the view shows (not only the rows on screen). **Around a target** gives the target its own color and fades to a second color at the spread you set on either side. Each stop can also sit at a fixed number. A matching conditional-formatting rule takes precedence over the scale, and cells that do not hold a number are left alone.

Pill colors are scoped to the current Base and shared by its views. Base-wide choices are stored once in a sparse top-level `basesVisuals` block, while automatic values are discovered in memory and never written. Unknown extension fields and newer schema versions are preserved so another compatible editor can safely share the same block. Concurrent edits to different fields are merged; incompatible edits to the same field are left unsaved and reported instead of being overwritten. Friendly column names are display-only: settings remain attached to the underlying note property even when a Base renames the column. Conditional-formatting rules can target only the current view or every view in the Base, remain case-insensitive, and are evaluated top-to-bottom. Color and conditional-formatting changes never modify existing note properties; the group **+** action creates a new note with the selected list value. Layout actions use Obsidian's native Base view configuration. Shared appearance lives in `basesVisuals`; view-only rules and column appearance live in `basesVisualsView`. Column appearance is shared across every view in the Base by default; turn off **All views in this base** to create a view-specific override. The explicit **Remove from row** action delegates that one list edit to Obsidian.

Smart strategies recognize common property families such as `status`, `state`, `workflow`, `phase`, `priority`, `severity`, and suffixed forms such as `status_todo` or `sprint_priority`. Ordered labels and explanatory suffixes are normalized, so values such as `2. In Progress`, `3.Waiting (for a dependency)`, and `1.P0` retain their semantic colors.

## Installation

### Community plugins

Bases Visuals is in the [Obsidian Community Plugins directory](https://community.obsidian.md/plugins/bases-pill-colors). In Obsidian, open **Settings → Community plugins → Browse**, search for **Bases Visuals**, then install and enable it.

### Manual installation

1. Download `main.js`, `manifest.json`, and `styles.css` from the latest GitHub release.
2. Place them in `<vault>/.obsidian/plugins/bases-pill-colors/`.
3. Reload Obsidian and enable **Bases Visuals** under **Community plugins**.

## Privacy and data access

- Bases Visuals works entirely offline and makes no network requests.
- It observes rendered Base tables and stores only explicit visual preferences in sparse, namespaced Base configuration.
- Visual settings do not modify note Markdown or frontmatter. The group **+** action explicitly creates a new note with the selected list value, inline filename editing renames the selected file through Obsidian, and **Remove from row** invokes Obsidian's native list-value removal control. Base-wide choices are saved once at the top level of the `.base` file; view-specific choices remain with that view.
- It includes no telemetry or analytics.

## Use with AI agents

This repo includes an [Agent Skill](skills/obsidian-bases-visuals/SKILL.md) that teaches Claude Code, Codex, Cursor and other coding agents to read and edit `.base` files and add Bases Visuals pill colors, conditional-formatting rules and color scales without breaking the Base or the settings the plugin saved. Install it with:

```bash
npx skills add gabrielbacha/obsidian-base-visuals
```

Then ask your agent for, say, "color the status values and tint every High-priority row red."

## Development

```bash
npm install
npm run dev
```

Use `npm run build`, `npm test`, and `npm run lint` before releasing.

## Support

Report bugs and request features through [GitHub Issues](https://github.com/gabrielbacha/obsidian-base-visuals/issues).

## License

[MIT](LICENSE)

## Filename helper ownership and isolated checks

`src/generated/portable-names.ts` is a compatibility copy of canonical contract v2 `src/names.ts` in [bases-contract](https://github.com/gabrielbacha/bases-contract). The normal plugin build imports this file for rename behavior; other contract imports retain the registry dependency. Run `node scripts/filename-contract.mjs --update` after validating a canonical change. The build checks the pinned SHA-256, and checks canonical drift when that checkout is present. A standalone clone can build using its checksum-pinned copy. Do not hand-edit the generated helper.

`BPC_BUILD_DIR` directs a development bundle to an isolated output folder. The native acceptance test uses the existing strict Obsidian harness with a generated vault/profile, the installed executable and code-only ASAR. It verifies artifact, user-data and vault ownership and closes only its owned processes. The supplemental source-rule layout fixture uses SDK test stubs; the ordinary plugin and real popout are loaded normally. No installed plugin, existing profile or personal vault is changed.

Clean unused checks cached Markdown note properties across the vault, which includes notes hidden by another Base filter. It keeps declared options and uncertain properties, lists the proposed removals and checks their usage again at confirmation. Unindexed notes prevent removal. A failed close-time save keeps its dirty data for retry; it is not silently discarded. The Obsidian void unload hook cannot delay operating-system application exit.

The immutable source files in `tests/baseline/` are the performance reference recorded by `provenance.json`; they are not maintained as a second implementation. Comparisons use named synthetic sizes and the same host. They do not establish a maximum supported table or an absolute response-time target.

Scoped settings capture the Base file and native view when an edit starts. If Obsidian reuses a pane for another file or view, the old store completes its queued write against the original target and a new store reads the new target. Save results belong to their store, so a late result cannot overwrite the new pane's feedback.

## More Obsidian tools by Gabriel Bacha

- **[Better Search](https://mindfulapps.xyz/better-search/?utm_source=obsidian_community&utm_medium=referral&utm_campaign=obsidian_assets&utm_content=bases_visuals_readme_crosslink)** — VS Code-style typo-tolerant fuzzy search with grouped matches and live preview.
- **[Folder Toolkit](https://mindfulapps.xyz/folder-toolkit/?utm_source=obsidian_community&utm_medium=referral&utm_campaign=obsidian_assets&utm_content=bases_visuals_readme_crosslink)** — Folder and note colors, cascading subtree borders, hiding, and temporary Focus Mode.
- **[Prose Toolkit](https://mindfulapps.xyz/prose-toolkit/?utm_source=obsidian_community&utm_medium=referral&utm_campaign=obsidian_assets&utm_content=bases_visuals_readme_crosslink)** — Sentence-level navigation, formatting, and Markdown highlight extraction.
- **[Section Variants](https://mindfulapps.xyz/section-variants/?utm_source=obsidian_community&utm_medium=referral&utm_campaign=obsidian_assets&utm_content=bases_visuals_readme_crosslink)** — Switch and compare parallel versions of Markdown sections inside one note.
- **[Run in Background](https://mindfulapps.xyz/run-in-background/?utm_source=obsidian_community&utm_medium=referral&utm_campaign=obsidian_assets&utm_content=bases_visuals_readme_crosslink)** — Keep desktop Obsidian vaults in the background or system tray so Sync continues.
- **[Trash Explorer for Sync](https://mindfulapps.xyz/trash-explorer-for-sync/?utm_source=obsidian_community&utm_medium=referral&utm_campaign=obsidian_assets&utm_content=bases_visuals_readme_crosslink)** — Search, filter, preview, and restore files deleted through Obsidian Sync.
- **[Lucy Theme](https://mindfulapps.xyz/lucy/?utm_source=obsidian_community&utm_medium=referral&utm_campaign=obsidian_assets&utm_content=bases_visuals_readme_crosslink)** — Clean, Notion-inspired writing theme for Obsidian, Typora, and Zed.
- **[BaseStudio](https://basestudio.dev/?utm_source=obsidian_community&utm_medium=referral&utm_campaign=obsidian_assets&utm_content=bases_visuals_readme_crosslink)** — Local database app (tables, boards, calendars, timelines, CLI & MCP) built on Obsidian Bases and plain Markdown.
- **[Skillroom](https://mindfulapps.xyz/skillroom/?utm_source=obsidian_community&utm_medium=referral&utm_campaign=obsidian_assets&utm_content=bases_visuals_readme_crosslink)** — Free desktop app that switches your Claude Code, Codex and Antigravity skills by task in one click, shows what each skill costs, and can undo any change.

> **Settings links disclosure:** This plugin's Settings tab includes static links to Gabriel Bacha's other Obsidian tools, BaseStudio, and GitHub. No network requests, remote ads, or telemetry are used.

---

<div align="center">
  <h3>Made by <a href="https://www.gabrielbacha.com/?utm_source=obsidian_community&amp;utm_medium=referral&amp;utm_campaign=obsidian_assets&amp;utm_content=bases_visuals_readme_footer">Gabriel Bacha</a> at <a href="https://mindfulapps.xyz/?utm_source=obsidian_community&amp;utm_medium=referral&amp;utm_campaign=obsidian_assets&amp;utm_content=bases_visuals_readme_footer">Mindful Apps</a></h3>
  <p>
    <a href="https://mindfulapps.xyz/bases-visuals/?utm_source=obsidian_community&amp;utm_medium=referral&amp;utm_campaign=obsidian_assets&amp;utm_content=bases_visuals_readme_footer"><strong>Plugin page</strong></a>
    &nbsp;·&nbsp;
    <a href="https://community.obsidian.md/plugins/bases-pill-colors"><strong>Obsidian Community</strong></a>
    &nbsp;·&nbsp;
    <a href="https://basestudio.dev/?utm_source=obsidian_community&amp;utm_medium=referral&amp;utm_campaign=obsidian_assets&amp;utm_content=bases_visuals_readme_footer"><strong>BaseStudio</strong></a>
    &nbsp;·&nbsp;
    <a href="https://mindfulapps.xyz/obsidian/?utm_source=obsidian_community&amp;utm_medium=referral&amp;utm_campaign=obsidian_assets&amp;utm_content=bases_visuals_readme_footer"><strong>More Obsidian plugins</strong></a>
    &nbsp;·&nbsp;
    <a href="https://github.com/gabrielbacha/obsidian-base-visuals/issues/new?template=feature_request.yml"><strong>Request a feature</strong></a>
  </p>
</div>
