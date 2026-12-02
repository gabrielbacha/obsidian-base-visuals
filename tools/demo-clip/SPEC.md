# Spec: Bases Visuals demo clip (~19.6 s, silent)

## Strategy

- **Reader:** an Obsidian user who scrolls past a README, a forum showcase thread, r/ObsidianMD or X, usually with the sound off.
- **Problem:** a Base table shows every list value as the same grey pill, and Bases has no way to highlight the rows that matter.
- **Lead proof:** a project tracker whose pills are coloured with no setup; one right-click recolours every matching pill; one rule tints every High-priority row.
- **One action:** install Bases Visuals from Community plugins (end card: `mindfulapps.xyz/bases-visuals`).
- **Uses:** README top GIF, forum showcase, native video on Reddit and X, newsletter pitches.

## Beat sheet

Times come from the recorder's marks (`assets/clips/visuals.json`); `scripts/build-clip.mjs` places the captions at them.

| Mark | Picture (real recording) | Caption / second line |
|---|---|---|
| `start` → `recolor` | The "Project tracker" Base: 8 projects, status, priority and tags as coloured pills | Bases Visuals for Obsidian / The pills in your Base get colors automatically |
| `recolor` → `format` | Right-click "In progress" (Website redesign) → Change color → Wisteria; all three "In progress" pills turn purple (`recolored`) | Right-click a pill to change its color / Every "In progress" pill changes with it |
| `format` → `tinted` | Format in the toolbar → Conditional formatting → Add rule; Value "High", Property priority, Apply to Entire row, Background Pomegranate | Format: add a conditional formatting rule / When priority equals High, tint the entire row |
| `tinted` → `end` | The three High rows tint (visible left of the panel); the panel closes (`result`) | Every High-priority row is tinted / The pills keep their own colors on top |
| end card, 3.2 s | `#f6f6f4` ground | Bases Visuals / Free in Obsidian's Community plugins / mindfulapps.xyz/bases-visuals |

## Look

- 1920 × 1080, 30 fps. Caption band `#161616`, 180 px, at the top; the recording fills the 1920 × 900 below it (window 1280 × 600 CSS px, recorded at 1.5×, so one recorded pixel per film pixel and Obsidian's text shows at 1.5×).
- Inter Variable: main line 700, 64 px, `#f4f4f4`; second line 500, 42 px, `#c4b9ff`. Accent `#7f6df2` (Obsidian's default accent) only on the end card's link.
- Default Obsidian theme, left sidebar collapsed, the made-up vault in `tests/demo-vault.mjs`. The pointer and the "Right-click" hint are drawn by `tests/screencast.mjs`; nothing else is drawn over the app.

## Rules

- Every caption describes what the recording shows at that moment. No speed claims, no comparison with other plugins.
- The vault stores no colour and no rule (`basesStudio: { version: 1 }` only), so the first shot's colours are the plugin's automatic ones.
- The `recolored` and `tinted` marks are taken after the change is on screen (the recorder waits for the tint), so a caption never names a change before it shows.
- The Value field is filled before the Property: see the plugin bug in `REVIEW.md`.

## Rebuild

```bash
npm run build                                                                                 # repo root
OBSIDIAN_EXECUTABLE=/Applications/Obsidian.app/Contents/MacOS/Obsidian \
  OBSIDIAN_ASAR="$HOME/Library/Application Support/obsidian/obsidian-1.15.1.asar" npm run demo-clip   # repo root: new recording
node scripts/build-clip.mjs                                                                   # here: captions at the new marks
```

Then check, render to `out/bases-visuals-demo.mp4` and make the GIF (commands in `REVIEW.md`).
