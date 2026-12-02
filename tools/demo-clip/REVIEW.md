# Review: Bases Visuals demo clip (3 December 2026)

19.6 s, 1920 × 1080, 30 fps, silent. `out/bases-visuals-demo.mp4` (1.4 MB) and `out/bases-visuals-demo.gif` (960 px, 12 fps, 1.2 MB; copied to the repo root as `demo.gif` for the README). `out/` is not in git.

## How it was made

- `npm run demo-clip` (repo root) started the installed Obsidian hidden, with a throwaway profile, Obsidian 1.15.1 (`OBSIDIAN_ASAR`) and the made-up vault, loaded the freshly built plugin (SHA-256 of `main.js`, `manifest.json` and `styles.css` checked against the build), and recorded the window through the DevTools screencast. No visible window, no system pointer, no person.
- The run printed its final state, and fails when it differs from what the captions say:
  - `"In progress" pill accents: #8E44AD, #8E44AD, #8E44AD` (Wisteria; it was `#3498DB`).
  - `Tinted rows: Customer interviews (High) | Website redesign (High) | Mobile app beta (High)`; the five Low and Medium rows untinted.
  - `Project tracker.base` now holds `basesStudio.properties.note.status.options: [{ value: In progress, color: wisteria }]` and the view rule `propertyId: note.priority, operator: equals, operand: "High", target: row, color: pomegranate, backgroundOpacity: 12`.
  - `Loaded plugin instances (settings tabs): 1`.

## Fixes made on the way (in this repo's test code)

- `tests/obsidian-harness.mjs` wrote `.obsidian/window.app.json`, which Obsidian ignores; it now writes `app.json`.
- The same harness loaded the plugin twice (two settings tabs in 3 of 3 runs): the trust button already enables community plugins, and the harness enabled them again. It now enables only when they are off, and waits for the trust click's load before enabling anything missing. After the fix: one instance in 3 of 3 runs.
- The pointer moves in the page (`glide` in `tests/demo-clip.mjs`): driving each step with `page.mouse.move` waits on the hidden window's renderer and stretched the clip to 23–36 s. `tests/screencast.mjs` is unchanged from its BaseStudio source.

## Plugin bug found (not fixed here)

After the rule's **Property** changes, the card is not rendered again (0 re-renders observed), so the **Value** field keeps the suggestions of the previous property: change "file name" to "priority", click Value, and it lists file names. Cause: `RuleManagerView.renderRule` (`src/ui/rule-manager.ts`) builds the `RuleValueSuggest` list once, from `rule.propertyId` at render time, and the property `change` handler only calls `store.updateRule`. The clip types the value before choosing the property, so the list it shows (file names, while typing "High") is the correct list for that moment.

## What was measured

- `hyperframes check --json`: 0 errors. 2 warnings, both accepted: `film_silent` (silent by design: feeds autoplay muted) and `timeline_track_too_dense` (four caption groups in one file).
- Snapshots at every beat (1.6, 3.7, 5.8, 7.7, 10.8, 13.4, 15.6, 18.0 s), the review set and a 1 fps contact sheet of the rendered MP4: each caption lands with the action it names; the recording's own frames at `recolored` + 0.05 s and `tinted` + 0.05 s already show the purple pills and the tinted rows; no clipped text.
- 390 px phone width: every caption is readable. Obsidian's own text (cells, panel) is not readable at that width; the captions carry the meaning there.
- Repo checks: `npm test` (22 files, 148 tests) and `npm run build` pass. `npm run lint` has 0 errors in this clip's files; its one error is in `tests/listing-screenshots.mjs`, which this clip does not touch.

## What nobody checked

- Nobody watched it at full speed with human eyes.
- For about half a second, while "High" is typed, the Value field shows a short list of file names (see the bug above). Whether a viewer reads that as a glitch.
- The row tint is 12% (the plugin's default). It is clear on a monitor; nobody checked it on a dim phone screen.
- `npm run demo-clip` was run with Obsidian 1.15.1 only; `tests/native-acceptance.mjs` (which uses the same harness) was not run after the harness fix, because it hard-codes `obsidian-1.15.0.asar`, which is not on this Mac.
- How the GIF looks on the Obsidian community listing page.

## Commands

```bash
node scripts/build-clip.mjs
npx hyperframes check --json
npx hyperframes snapshot --review
npx hyperframes render -q delivery --video-frame-format png -o out/bases-visuals-demo.mp4
ffmpeg -y -i out/bases-visuals-demo.mp4 -vf "fps=12,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=sierra2_4a:diff_mode=rectangle" -loop 0 out/bases-visuals-demo.gif
cp out/bases-visuals-demo.gif ../../demo.gif
```

(`npx hyperframes` here means the hyperframes skill's launcher.)
