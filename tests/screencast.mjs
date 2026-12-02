// Copied from BaseStudio-Electron/apps/obsidian-plugin/scripts/demo-video/screencast.mjs (2026-12-02).
// Keep the two copies in step by hand; a cross-repo import would break in a fresh checkout.
/* eslint-disable no-await-in-loop -- Pointer steps and frames are written one after another. */
/**
 * Record a Chromium page (Obsidian, the desktop app or a phone browser) as a video clip, through
 * the DevTools screencast, and drive it at a pace a viewer can follow.
 *
 * The screencast sends a frame each time the page paints. Each frame lasts until the next one, so
 * the clip keeps real time. `mark(name)` notes the time of a moment in the clip (a shot's start);
 * the assembly cuts the shots at the marks.
 */
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const now = () => performance.timeOrigin / 1000 + performance.now() / 1000;
/** A pause for the viewer: the state is already there, the viewer needs time to see it. */
export const pause = (ms) => new Promise((done) => setTimeout(done, ms));

/**
 * Start recording `page` through `session` (a CDP session of the page). Frames are at most
 * `width` × `height` device pixels.
 */
export async function startScreencast(session, { width, height, quality = 92 }) {
  const frames = [];
  const marks = [];
  let recording = true;
  session.on("Page.screencastFrame", ({ data, sessionId }) => {
    if (recording) frames.push({ data: Buffer.from(data, "base64"), time: now() });
    session.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  await session.send("Page.startScreencast", {
    format: "jpeg",
    quality,
    maxWidth: width,
    maxHeight: height,
    everyNthFrame: 1,
  });
  return {
    mark(name) {
      marks.push({ name, time: now() });
    },
    /** Stop, and write the clip as a constant 30 fps H.264 file with its marks beside it (`.json`). */
    async stop(file, { outWidth = width, outHeight = height } = {}) {
      const end = now();
      recording = false;
      await session.send("Page.stopScreencast").catch(() => {});
      if (!frames.length) throw new Error(`No frames were recorded for ${file}.`);
      const folder = await mkdtemp(join(tmpdir(), "demo-frames-"));
      try {
        const lines = ["ffconcat version 1.0"];
        for (const [index, frame] of frames.entries()) {
          const name = `${String(index).padStart(6, "0")}.jpg`;
          await writeFile(join(folder, name), frame.data);
          const next = frames[index + 1]?.time ?? end;
          lines.push(`file ${name}`, `duration ${Math.max(0.001, next - frame.time).toFixed(4)}`);
        }
        // The concat format needs the last file again to keep the last duration.
        lines.push(`file ${String(frames.length - 1).padStart(6, "0")}.jpg`);
        await writeFile(join(folder, "frames.txt"), `${lines.join("\n")}\n`);
        await mkdir(dirname(file), { recursive: true });
        await run("ffmpeg", [
          "-y",
          "-loglevel",
          "error",
          "-f",
          "concat",
          "-safe",
          "0",
          "-i",
          join(folder, "frames.txt"),
          "-vf",
          `fps=30,scale=${outWidth}:${outHeight}:force_original_aspect_ratio=decrease:flags=lanczos,` +
            `pad=${outWidth}:${outHeight}:(ow-iw)/2:(oh-ih)/2,format=yuv420p`,
          "-c:v",
          "libx264",
          "-preset",
          "medium",
          "-crf",
          "14",
          file,
        ]);
        const start = frames[0].time;
        const clip = {
          duration: end - start,
          marks: Object.fromEntries(marks.map((mark) => [mark.name, Math.max(0, mark.time - start)])),
        };
        await writeFile(file.replace(/\.mp4$/, ".json"), `${JSON.stringify(clip, null, 2)}\n`);
        return clip;
      } finally {
        await rm(folder, { recursive: true, force: true });
      }
    },
  };
}

/**
 * A pointer and a key hint drawn over the page, for the viewer only: automation moves no visible
 * system pointer. It sits in the top layer, above dialogs, and ignores the pointer.
 */
const OVERLAY = String.raw`(() => {
  if (globalThis.demoOverlay) return;
  const root = document.createElement("div");
  root.setAttribute("popover", "manual");
  root.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;max-width:none;max-height:none;margin:0;padding:0;border:0;background:transparent;pointer-events:none;overflow:visible;color:initial";
  root.innerHTML = '<div data-demo="pointer" style="position:absolute;left:-40px;top:-40px;width:26px;height:26px;transform:translate(-3px,-2px);transition:transform .12s ease;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))"><svg width="26" height="26" viewBox="0 0 26 26"><path d="M3 2 L3 21 L8 16.5 L11.5 24 L15 22.4 L11.6 15 L18.5 15 Z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg></div><div data-demo="ring" style="position:absolute;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;border:3px solid rgba(124,92,255,.85);opacity:0;transform:scale(.4)"></div><div data-demo="key" style="position:absolute;right:28px;top:22px;padding:10px 18px;border-radius:12px;background:rgba(24,20,45,.88);color:#fff;font:600 22px/1.2 -apple-system,BlinkMacSystemFont,system-ui,sans-serif;letter-spacing:.02em;box-shadow:0 6px 24px rgba(0,0,0,.25);opacity:0;transition:opacity .18s ease"></div>';
  const pointer = root.querySelector('[data-demo="pointer"]');
  const ring = root.querySelector('[data-demo="ring"]');
  const key = root.querySelector('[data-demo="key"]');
  const raise = () => {
    if (!root.isConnected) document.documentElement.append(root);
    try { if (root.matches(":popover-open")) root.hidePopover(); root.showPopover(); } catch {}
  };
  let raised = 0;
  addEventListener("pointermove", (event) => {
    pointer.style.left = event.clientX + "px";
    pointer.style.top = event.clientY + "px";
    if (performance.now() - raised > 120) { raised = performance.now(); raise(); }
  }, true);
  addEventListener("pointerdown", (event) => {
    raise();
    pointer.style.transform = "translate(-3px,-2px) scale(.86)";
    ring.style.left = event.clientX + "px";
    ring.style.top = event.clientY + "px";
    ring.animate([{ opacity: 0.9, transform: "scale(.4)" }, { opacity: 0, transform: "scale(1.15)" }], { duration: 420, easing: "ease-out" });
  }, true);
  addEventListener("pointerup", () => { pointer.style.transform = "translate(-3px,-2px)"; }, true);
  let timer;
  globalThis.demoOverlay = {
    raise,
    key(text, ms = 1100) {
      raise();
      key.textContent = text;
      key.style.opacity = "1";
      clearTimeout(timer);
      timer = setTimeout(() => { key.style.opacity = "0"; }, ms);
    },
  };
  document.documentElement.append(root);
  raise();
})()`;

/** Add the pointer and key hint to `page`, now and after each load. */
export async function addOverlay(page) {
  await page.addInitScript(OVERLAY).catch(() => {});
  await page.evaluate(OVERLAY);
}

const center = async (locator, offset) => {
  await locator.waitFor({ state: "visible" });
  await locator.scrollIntoViewIfNeeded().catch(() => {});
  const box = await locator.boundingBox();
  if (!box) throw new Error(`No box for ${locator}`);
  return offset
    ? { x: box.x + offset.x, y: box.y + offset.y }
    : { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** Pointer and keys at a human pace. Every target is waited for before the pointer moves to it. */
export function human(page, start = { x: 600, y: 400 }) {
  const position = { ...start };
  const move = async (x, y, ms) => {
    const distance = Math.hypot(x - position.x, y - position.y);
    const duration = ms ?? Math.min(650, 200 + distance * 0.45);
    const steps = Math.max(6, Math.round(duration / 16));
    const from = { ...position };
    for (let step = 1; step <= steps; step++) {
      const t = ease(step / steps);
      await page.mouse.move(from.x + (x - from.x) * t, from.y + (y - from.y) * t);
      await pause(duration / steps);
    }
    position.x = x;
    position.y = y;
  };
  /** Move to the target, and follow it if it moved meanwhile (a list that filters, a dialog that opens). */
  const approach = async (locator, options) => {
    let point = await center(locator, options.offset);
    await move(point.x, point.y, options.ms);
    for (let tries = 0; tries < 4; tries++) {
      await pause(options.settle ?? 90);
      const current = await center(locator, options.offset);
      if (Math.hypot(current.x - point.x, current.y - point.y) < 2) break;
      point = current;
      await move(point.x, point.y, 160);
    }
    return point;
  };
  return {
    position,
    move,
    async hover(locator, options = {}) {
      await approach(locator, options);
    },
    async click(locator, options = {}) {
      const point = await approach(locator, options);
      if (options.modifiers) for (const name of options.modifiers) await page.keyboard.down(name);
      if (options.double) await page.mouse.dblclick(point.x, point.y);
      else await page.mouse.click(point.x, point.y, { delay: 70 });
      if (options.modifiers) for (const name of options.modifiers) await page.keyboard.up(name);
      await pause(options.after ?? 120);
    },
    /** Press, move along at a drag's pace, and release. */
    async drag(fromLocator, toLocator, options = {}) {
      const from = await center(fromLocator, options.fromOffset);
      await move(from.x, from.y);
      await pause(160);
      await page.mouse.down();
      const to = await center(toLocator, options.toOffset);
      await move(to.x, to.y, options.ms ?? 900);
      await pause(150);
      await page.mouse.up();
      await pause(200);
    },
    async type(text, delay = 55) {
      await page.keyboard.type(text, { delay });
    },
    /** Press a key, with a hint on screen when `hint` is set. */
    async press(key, hint) {
      if (hint) await page.evaluate((text) => globalThis.demoOverlay?.key(text), hint);
      await page.keyboard.press(key);
    },
    async hint(text, ms) {
      await page.evaluate(([value, time]) => globalThis.demoOverlay?.key(value, time), [text, ms]);
    },
  };
}

/** Wait two frames, so the last change is painted. */
export async function painted(page) {
  await page.evaluate(
    () => new Promise((settled) => requestAnimationFrame(() => requestAnimationFrame(() => settled()))),
  );
}
