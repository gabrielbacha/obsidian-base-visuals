/**
 * Write the Bases Visuals demo clip from the recording: `index.html`, `compositions/captions.html`
 * and `compositions/end.html`. The captions land at the marks the recorder wrote
 * (`assets/clips/visuals.json`, from `npm run demo-clip` in the repo root), so a new recording
 * needs only a new build.
 *
 * Run: node scripts/build-clip.mjs
 */
import { readFile, writeFile } from "node:fs/promises";

const here = new URL("..", import.meta.url);
const { marks: M } = JSON.parse(await readFile(new URL("assets/clips/visuals.json", here), "utf8"));

const BAND = 180; // caption band height; the app fills the 1920 × 900 below it
const END = 3.2; // end card length
const VIDEO = +M.end.toFixed(3);
const TOTAL = +(VIDEO - 0.3 + END).toFixed(3);
const ACCENT = "#7f6df2"; // Obsidian's default accent (the "Add rule" button in the recording)

/** Caption groups: a main line, then an optional second line that lands later. */
const CAPTIONS = [
  { id: "c1", from: 0, to: M.recolor, main: "Bases Visuals for Obsidian", sub: "The pills in your Base get colors automatically", subAt: 0.6 },
  { id: "c2", from: M.recolor, to: M.format, main: "Right-click a pill to change its color", sub: "Every “In progress” pill changes with it", subAt: M.recolored },
  { id: "c3", from: M.format, to: M.tinted, main: "Format: add a conditional formatting rule", sub: "When priority equals High, tint the entire row", subAt: M.rule + 0.4 },
  { id: "c4", from: M.tinted, to: VIDEO - 0.3, main: "Every High-priority row is tinted", sub: "The pills keep their own colors on top", subAt: M.result + 0.2 },
];
const t = (n) => +n.toFixed(3);

const FONT = `@font-face {
      font-family: "Inter Variable";
      src: url("assets/fonts/inter-latin.woff2") format("woff2");
      font-weight: 100 900;
      font-style: normal;
      font-display: swap;
    }`;

const index = `<!doctype html>
<html
  lang="en"
  data-composition-variables='[
    {"id":"color-band","type":"color","label":"Caption band","default":"#161616"},
    {"id":"color-accent","type":"color","label":"Accent","default":"${ACCENT}"}
  ]'
>
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <title>Bases Visuals for Obsidian: demo</title>
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      :root {
        --color-band: #161616;
        --color-accent: ${ACCENT};
      }
      * {
        margin: 0;
        padding: 0;
        box-sizing: border-box;
      }
      html,
      body {
        margin: 0;
        width: 1920px;
        height: 1080px;
        overflow: hidden;
        background: var(--color-band);
      }
      #root {
        position: relative;
        width: 1920px;
        height: 1080px;
        overflow: hidden;
      }
      #rec {
        position: absolute;
        left: 0;
        top: ${BAND}px;
        width: 1920px;
        height: ${1080 - BAND}px;
        object-fit: cover;
      }
      .scene-host {
        position: absolute;
        inset: 0;
        width: 1920px;
        height: 1080px;
      }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="${TOTAL}" data-width="1920" data-height="1080">
      <!-- The real Obsidian recording (tests/demo-clip.mjs), under the caption band. -->
      <video
        id="rec"
        class="clip"
        src="assets/clips/visuals.mp4"
        muted
        playsinline
        data-start="0"
        data-duration="${VIDEO}"
        data-track-index="0"
        style="z-index: 0"
      ></video>
      <!-- Every caption, at the recorder's marks. -->
      <div
        id="captions"
        class="clip scene-host"
        data-composition-id="captions"
        data-composition-src="compositions/captions.html"
        data-start="0"
        data-duration="${t(VIDEO - 0.3)}"
        data-track-index="1"
        data-track-kind="captions"
        data-width="1920"
        data-height="1080"
        style="z-index: 1"
      ></div>
      <!-- Name and where to get it. -->
      <div
        id="end"
        class="clip scene-host"
        data-composition-id="end"
        data-composition-src="compositions/end.html"
        data-start="${t(VIDEO - 0.3)}"
        data-duration="${END}"
        data-track-index="2"
        data-track-kind="graphics"
        data-width="1920"
        data-height="1080"
        style="z-index: 2"
      ></div>
    </div>
    <script>
      const mainTl = gsap.timeline({ paused: true });
      window.__timelines["main"] = mainTl;
    </script>
  </body>
</html>
`;

const groups = CAPTIONS.map(
  (c) => `    <div id="${c.id}" class="clip cap" data-start="${t(c.from)}" data-duration="${t(c.to - c.from)}" data-track-index="0">
      <div class="main" id="${c.id}-main" data-var-text="${c.id}-main">${c.main}</div>
      <div class="sub" id="${c.id}-sub" data-var-text="${c.id}-sub">${c.sub}</div>
    </div>`,
).join("\n");
const tweens = CAPTIONS.map(
  (c) => `    tl.fromTo("#${c.id}-main", { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.28, ease: "power3.out" }, ${t(c.from + 0.05)});
    tl.fromTo("#${c.id}-sub", { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.28, ease: "power3.out" }, ${t(Math.max(c.subAt, c.from + 0.35))});`,
).join("\n");

const captions = `<template>
  <style>
    ${FONT}
    #root {
      position: absolute;
      inset: 0;
      font-family: "Inter Variable", "Inter", sans-serif;
    }
    #band {
      position: absolute;
      left: 0;
      top: 0;
      width: 1920px;
      height: ${BAND}px;
      background: var(--color-band, #161616);
    }
    .cap {
      position: absolute;
      left: 0;
      top: 0;
      width: 1920px;
      height: ${BAND}px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 6px;
    }
    .main {
      font-size: 64px;
      font-weight: 700;
      letter-spacing: -0.03em;
      line-height: 76px;
      color: #f4f4f4;
      white-space: nowrap;
    }
    .sub {
      font-size: 42px;
      font-weight: 500;
      letter-spacing: -0.02em;
      line-height: 52px;
      color: #c4b9ff;
      white-space: nowrap;
    }
  </style>
  <div id="root" data-composition-id="captions" data-width="1920" data-height="1080">
    <div id="band"></div>
${groups}
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
${tweens}
    window.__timelines["captions"] = tl;
  </script>
</template>
`;

const end = `<template>
  <style>
    ${FONT}
    #root {
      position: absolute;
      inset: 0;
      font-family: "Inter Variable", "Inter", sans-serif;
    }
    #en-ground {
      position: absolute;
      inset: 0;
      background: #f6f6f4;
    }
    #en-card {
      position: absolute;
      left: 0;
      right: 0;
      top: 300px;
      display: flex;
      flex-direction: column;
      align-items: center;
      color: #1f1f1f;
    }
    #en-name {
      font-size: 140px;
      font-weight: 750;
      letter-spacing: -0.05em;
      line-height: 1;
      white-space: nowrap;
    }
    #en-line {
      margin-top: 44px;
      font-size: 56px;
      font-weight: 600;
      letter-spacing: -0.03em;
      line-height: 68px;
      color: #3a3a3a;
      white-space: nowrap;
    }
    #en-cta {
      margin-top: 64px;
      padding: 24px 54px;
      border-radius: 22px;
      background: var(--color-accent, ${ACCENT});
      color: #ffffff;
      font-size: 50px;
      font-weight: 700;
      letter-spacing: -0.025em;
      line-height: 62px;
      white-space: nowrap;
    }
  </style>
  <div id="root" data-composition-id="end" data-width="1920" data-height="1080">
    <div id="en-ground"></div>
    <div id="en-card">
      <div id="en-name" data-var-text="end-name">Bases Visuals</div>
      <div id="en-line" data-var-text="end-line">Free in Obsidian’s Community plugins</div>
      <div id="en-cta" data-var-text="end-cta">mindfulapps.xyz/bases-visuals</div>
    </div>
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    tl.fromTo("#en-ground", { opacity: 0 }, { opacity: 1, duration: 0.3, ease: "power2.out" }, 0);
    tl.fromTo("#en-name", { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.4, ease: "power3.out" }, 0.2);
    tl.fromTo("#en-line", { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.35, ease: "power3.out" }, 0.5);
    tl.fromTo("#en-cta", { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.35, ease: "power3.out" }, 0.75);
    window.__timelines["end"] = tl;
  </script>
</template>
`;

await writeFile(new URL("index.html", here), index);
await writeFile(new URL("compositions/captions.html", here), captions);
await writeFile(new URL("compositions/end.html", here), end);
console.log(`Wrote the clip: ${TOTAL} s (recording ${VIDEO} s + end card).`);
