---
name: obsidian-bases-visuals
description: Read and edit Obsidian Bases (`.base` YAML files with filters, formulas, properties and views) and add Bases Visuals pill colours, conditional formatting rules, colour scales and column styles in the `basesStudio` block the plugin reads. Use when asked to colour a Base's values, highlight rows or cells that match a condition, shade a number column, mute or bold a column, or change any of these in an existing `.base` file without breaking Obsidian's own keys or settings saved by the plugin.
license: MIT
metadata:
  author: Gabriel Bacha
  homepage: https://github.com/gabrielbacha/obsidian-base-visuals
---

# Obsidian Bases Visuals

Edit `.base` files so the [Bases Visuals](https://community.obsidian.md/plugins/bases-pill-colors) Obsidian plugin ([source](https://github.com/gabrielbacha/obsidian-base-visuals)) shows the colours and formatting the user asks for. Everything the plugin reads lives in the `.base` file itself; it never changes the notes' frontmatter. Without the plugin, Obsidian ignores the extra block and the Base works as before.

## Read the Base first

A `.base` file is YAML. Obsidian owns these root keys; change them only when the request is about which notes, columns or views the Base shows:

- `filters`: which notes are records. An expression string, or one `and`, `or` or `not` list of filters, for example `file.inFolder("Projects")` or `status != "done"`.
- `formulas`: name → expression, for example `days_left: (due - today()).days`. A formula is shown as `formula.days_left`.
- `properties`: display settings per property, mostly `displayName`.
- `views`: a list. Each has `type` (`table`, `cards`, `list`, `map`), `name`, and optionally `filters`, `order` (the columns), `sort`, `groupBy`, `limit`, `rowHeight`, `columnSize` and `summaries`.

Property IDs always carry their source: `note.status` for a frontmatter key, `file.name` and `file.mtime` for file data, `formula.days_left` for a formula. Bases Visuals settings use these full IDs. A bare `status` is not matched by rules.

Bases Visuals works on table views. Its settings live in one block named `basesStudio`, which it shares with the BaseStudio app:

- at the root of the file: settings for every view of the Base;
- inside one entry of `views`: settings for that view only.

## Where each setting goes

| What | Where | Shape |
|---|---|---|
| Format version | root `basesStudio.version` | `1`. Write it when you create the block. Never raise it. |
| Palette for automatic colours | root `basesStudio.palette` | `default`, `sunset-spectrum`, `desert-coast`, `editorial`, `ocean-depth`, `ember`, `citrus-grove`, `electric-bloom` |
| Colour of one value | root `basesStudio.properties.<id>.options` | `- { value: Done, color: green-sea }` |
| How a property picks colours | root `basesStudio.properties.<id>.pills` | `mode`, `preset`, `style`, `wrap` |
| Show a one-value text property as pills | root `basesStudio.properties.<id>` | `type: select` plus `options` |
| Column text style, every view | root `basesStudio.properties.<id>.style` | `tone`, `bold`, `color`, `align` |
| Column text style, one view | view `basesStudio.columns.<id>.style` | same; wins over the Base-wide style |
| Rules and colour scales, every view | root `basesStudio.rules` | list, applied first |
| Rules and colour scales, one view | view `basesStudio.rules` | list, applied after the Base rules |

## Colours

- Palette presets: `green-sea`, `peter-river`, `wisteria`, `midnight-blue`, `raspberry`, `sun-flower`, `carrot`, `pomegranate`, `chestnut`. With a non-default palette, `slot-1` to `slot-10` name its colours.
- `default` is the theme's muted grey.
- Custom colours are `#RRGGBB`. Always quote them in YAML (`"#16A085"`), because an unquoted `#` starts a comment.
- An option colour may also be `none`: that value gets no colour.
- Preset names follow the Base's palette: with `ocean-depth`, `pomegranate` is that palette's colour in the same place. Use a hex colour when the exact colour matters.
- Old names (`red`, `green`, `blue`, `gray`, …) are still read and mapped to presets. Write the preset names.

In rules and scales a colour is a map: `{ kind: preset, name: pomegranate }` or `{ kind: custom, hex: "#C0392B" }`.

## Pill colours

List properties always show as pills. Without settings, each value gets a stable automatic colour from its property's strategy, so add settings only where the user wants something different.

- Set one value's colour in `options`. Each option needs `value`, exactly as stored in the notes (matching is exact), and may have `color`, `label` (shown as the pill's tooltip) and `category` (`todo`, `active` or `done`). Keep options that are already there.
- `pills.mode`: `smart` (the default: guess from the property name), `distinct` (a colour per value), `status` (Done green, In progress blue, Blocked red, …), `priority` (High red, Medium orange, …), `single` (every value in `pills.preset`), `neutral` (grey) or `off` (no colour).
- `pills.style`: `soft` (default), `solid` or `outline`. `pills.wrap: true` lets pills flow onto more lines.
- An option's own `color` always wins over the mode.

## Conditional formatting rules

A rule formats a cell, or a whole row, when one property matches a condition.

```yaml
- id: high-priority-rows      # unique within the Base
  name: High priority
  enabled: true
  propertyId: note.priority   # the property tested
  operator: equals
  operand: High               # always a string
  target: row                 # row, or cell (formats the propertyId column)
  color: { kind: preset, name: pomegranate }   # optional background
  backgroundOpacity: 12       # 0-100; omitted means 100 (a solid fill)
  fontColor: { kind: preset, name: default }   # optional text colour
  bold: true                  # optional
  strikethrough: true         # optional
  overridePillColors: true    # optional, needs color: pills take the rule's colours
```

- `operator`: `equals`, `not-equals`, `contains`, `not-contains`, `is-empty`, `is-not-empty`, `greater-than`, `greater-or-equal`, `less-than`, `less-or-equal`. The two `is-*` operators take no `operand`.
- Text matching ignores case and surrounding spaces. On a list, `equals` and `contains` match when any item matches; `not-equals` and `not-contains` need every item to pass.
- Number operators compare plain numbers only. Quote a number operand (`operand: "5"`): an unquoted number is not read.
- A rule needs at least one of `color`, `fontColor`, `bold` or `strikethrough`, or it does nothing. Use `backgroundOpacity` 10–20 for the plugin's light wash.
- Order matters. For each cell (and each row) the first matching enabled rule wins, Base rules before view rules. Put specific rules above general ones.
- The plugin keeps rule records it cannot read, such as a rule written with a `filters` condition instead of `propertyId`/`operator`, but does not apply them. Write the form above.

## Colour scales

A colour scale shades a number column by value. It sits in the same `rules` list, with `scale` instead of a condition. It needs a Bases Visuals release newer than 0.20.4.

```yaml
- id: estimate-scale
  name: Estimate
  enabled: true
  target: cell                # always cell
  propertyId: note.estimate
  scale:
    stops:                    # two or three
      - { at: min, color: { kind: preset, name: green-sea } }
      - { at: max, color: { kind: preset, name: pomegranate } }
  backgroundOpacity: 35       # omitted means 35
```

- `at` is `min`, `mid` or `max` (from every row the view shows) or a fixed number. Values between stops get a blended colour; values beyond the outer stops take the outer colour.
- "Further from a target is worse" is three stops: far colour, target colour at the number, far colour.
- A matching cell rule wins over the scale, and cells that do not hold a number are left alone.

## Column styles

`style` changes a column's text: `tone` is `default`, `muted`, `faint` or `custom` (then `color: "#RRGGBB"`), `bold: true`, `align` is `left`, `center` or `right`. Store only what differs from the default. A view's `columns.<id>.style` wins over the property's `style`; an empty view style (`style: {}`) turns the Base-wide style off in that view.

## Edit safely

1. Read the whole file. Keep Obsidian's keys, key order, comments and every unknown key inside `basesStudio`. Change only what the request needs.
2. If root `basesStudio.version` is higher than `1`, a newer app wrote it: do not edit the block. Report it.
3. If the file has older blocks (`basesVisuals`, `basesEditor`, or in views `basesVisualsView`, `basesVisualsBase`, `basesVisualsColumnAppearance`, `basesEditorView`) and no `basesStudio`, do not add a `basesStudio` block beside them: once it exists, the plugin stops reading the old blocks. Ask the user to change any one setting with the plugin's **Format** button first; the plugin then moves everything into `basesStudio`.
4. Give each rule and scale an `id` that is unique within the Base. Use readable IDs or UUIDs.
5. Change a value's colour by editing its existing option. Do not add a second option with the same `value`.
6. When a property is renamed, update its ID in `properties`, `rules` (`propertyId`) and view `columns`.
7. Write visual settings into `basesStudio` only. Do not edit notes' frontmatter to get a colour.

Before finishing, check that the YAML parses, every `propertyId` and property key is a full ID used by the Base, hex colours are quoted, number operands are quoted strings, each rule has a formatting field, and IDs are unique. Obsidian reloads the Base when the file changes.

To change the records themselves (note properties) rather than how they look, [BaseStudio](https://basestudio.dev/?utm_source=github&utm_medium=referral&utm_campaign=agent_skills&utm_content=bases_visuals_skill), a desktop app for Obsidian Bases, has a command-line tool and an MCP server that read views and edit records safely.

## Example

Request: "Colour the statuses, make priority pills solid, tint High-priority rows red, and in the Open view show overdue days in bold red."

Before:

```yaml
filters:
  and:
    - file.inFolder("Tasks")
formulas:
  days_left: (due - today()).days
properties:
  formula.days_left:
    displayName: Days left
views:
  - type: table
    name: All tasks
    order:
      - file.name
      - status
      - priority
      - due
  - type: table
    name: Open
    filters:
      and:
        - status != "Done"
    order:
      - file.name
      - status
      - formula.days_left
```

After (Obsidian's keys are unchanged):

```yaml
filters:
  and:
    - file.inFolder("Tasks")
formulas:
  days_left: (due - today()).days
properties:
  formula.days_left:
    displayName: Days left
views:
  - type: table
    name: All tasks
    order:
      - file.name
      - status
      - priority
      - due
  - type: table
    name: Open
    filters:
      and:
        - status != "Done"
    order:
      - file.name
      - status
      - formula.days_left
    basesStudio:
      rules:
        - id: overdue
          name: Overdue
          enabled: true
          propertyId: formula.days_left
          operator: less-than
          operand: "0"
          target: cell
          fontColor: { kind: preset, name: pomegranate }
          bold: true
basesStudio:
  version: 1
  properties:
    note.status:
      type: select
      options:
        - { value: To do, color: midnight-blue }
        - { value: Doing, color: peter-river }
        - { value: Done, color: green-sea }
    note.priority:
      pills:
        mode: priority
        style: solid
  rules:
    - id: high-priority-rows
      name: High priority
      enabled: true
      propertyId: note.priority
      operator: equals
      operand: High
      target: row
      color: { kind: preset, name: pomegranate }
      backgroundOpacity: 12
```

`type: select` makes the one-value `status` property show as coloured pills; drop it if `status` is already a list.
