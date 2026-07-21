---
name: synthetic-browser-screencast
description: Synthetic BROWSER/web-app screen recording via Remotion `WebScreencast` — turn static screenshots into a simulated screen recording with browser chrome, a per-page URL bar, an eased cursor that clicks, hard-cut navigations, crossfade filters, smooth scroll, and a ken-burns zoom. The web-app sibling of synthetic-screen-recording (which is terminal-only). Use when the demo is a dashboard / settings page / web-app walkthrough and you want a deterministic, privacy-safe alternative to real capture.
license: MIT
---

# Synthetic Browser Screencast (Remotion WebScreencast)

**Decision this skill answers:** the user wants a screen-recording-looking walkthrough of a **web app / dashboard / settings page / browser flow** — do I **capture the real browser** (`playwright-recording`) or **synthesize it in Remotion** from screenshots with the `WebScreencast` component?

> **Heuristic:** if you have (or can ask for) screenshots of each state and the walkthrough is about *where things are / the steps*, synthesize. Capture live only when the point is genuine proof (real latency, a live result appearing, unpredictable state).

This is the **browser sibling of `synthetic-screen-recording`** (that skill is terminal/CLI only, via `TerminalScene`; it deliberately routes browser demos here). Same tradeoff, same payoff: deterministic, privacy-safe, pixel-perfect at 1080p, pace-controllable to the frame, and re-render gives identical pixels.

## When to use synthetic (WebScreencast)

**YES, synthesize when:**
- The demo is a **web app / dashboard / settings / pricing page** and you can get screenshots of each state.
- You want a controlled walkthrough — cursor path, click emphasis, zoom, timing synced to narration.
- You need tight sync with narration (a click must land on a specific word/beat).
- The real UI has private data, or you can't/won't screen-record the live app.

**NO, capture real (`playwright-recording`) when:**
- The point is genuine **proof**: real latency, a live result streaming in, something you can't fake credibly.
- The behavior depends on timing you can't script.
- The user explicitly asked for a recording of *their* actual browser.

**Single static page, no navigation/cursor** (just highlight/scroll one screenshot) → use `ScreenshotScene` instead (approach-1 overlay). `WebScreencast` is for a **multi-page walkthrough** with browser chrome.

## The component — `WebScreencast`

Located at: `remotion-composer/src/components/WebScreencast.tsx`
Exported from: `remotion-composer/src/components/index.ts`
Example composition: `WebScreencast` in `remotion-composer/src/Root.tsx` (renders standalone, no footage — `npx remotion studio` then pick it, or render a still: `npx remotion still src/index.tsx WebScreencast out/f.png --frame=245`).

**Props:**
```ts
interface WebScreencastProps {
  pages: WebScreencastPage[];   // the screenshots + per-page URL/timing/motion
  cursor?: CursorKey[];         // {frame, x, y} — x,y are VIEWPORT fractions
  clicks?: number[];            // frames a click ripple fires
  box?: { x; y; w; h };         // browser window rect in canvas px (default 60,63,1800,954)
  glow?: string;                // backdrop accent
  appearAt?: number;            // frame the window animates in (default 0)
  favicon?: React.ReactNode;    // tab icon (default: blue square)
}

type WebScreencastPage = {
  img: string;          // staticFile-relative, e.g. 'projects/<p>/app/dashboard.png'
  url: string;          // URL bar text for this page
  tabTitle: string;     // browser tab label
  enterAt: number;      // absolute frame this page becomes the top layer
  transition?: 'cut' | 'crossfade';  // how we ARRIVE (default 'cut')
  transitionFrames?: number;         // crossfade length (default 5)
  scroll?: { to; range: [a,b]; from? };            // image-px translateY, eased
  zoom?: { from; to; fx; fy; range: [a,b] };       // ken-burns; fx/fy = IMAGE fraction
  drift?: number;       // constant slow "alive" push (default 0.02)
};
```

**Coordinate convention (both are FRACTIONS so they survive any resize):**
- cursor `x`/`y` and click positions → **VIEWPORT fraction** (0..1 of the page area *under* the URL bar).
- zoom `fx`/`fy` → **IMAGE fraction** (transform-origin of the push).

## Step 1 — get the screenshots (ask the user)

Tell the user the exact shot list — **one screenshot per page or state the cursor lands on** — then wait. Requirements:
- Logged-in, real data, the actual UI, captured at a consistent window size (~1920-wide ideal).
- Include intermediate states: an unfiltered list AND its filtered result are **two screenshots** (the crossfade sells "search applied").
- For a real scroll of a long page, you need a **tall** capture; a single-viewport shot can only fake a few px of drift.
- Save under Remotion's static root, `remotion-composer/public/projects/<project>/<service>/`, and reference by the `staticFile`-relative path (e.g. `staticFile('projects/<project>/<service>/dashboard.png')`). The bundled example lives at `public/webscreencast-example/`.

## Step 2 — timing + coordinates

- **Frame 0 = the shot's start.** For a narration cue at `t` seconds with the shot starting at `master_in_s`: `frame = round((t − master_in_s) × fps)`.
- Put the click / page `enterAt` a few frames **before** the spoken word so the *result* lands on the word. End a ken-burns `zoom.range` **on** the payoff word.
- **Find a click target:** element pixel position ÷ image width/height ≈ the viewport fraction (image fills the page region, fit-to-width). Set the cursor's arrival keyframe there; put the click ~2 frames after arrival. Then **render a still and look** — nudge the fraction until the pointer sits on the element.
- Sequence each page/cursor move to its cue: hold on the intro line → cursor eases to a nav item and clicks as it's named → next page appears → zoom to the payoff as the payoff word is spoken.

## The realism tells (get these right or it reads fake)

- **Navigation = hard cut + different URL path.** An in-page **search/filter = short crossfade + same path (query appended)**. Mixing these up is the #1 fake tell. (`transition: 'cut'` with a new `url` path vs `transition: 'crossfade'` with `?q=...`.)
- **Never perfectly static.** `drift` (default 0.02) keeps every page slowly alive; add a ken-burns `zoom` on the payoff.
- **Single-viewport screenshots can't truly scroll** — only use `scroll` with a tall capture; otherwise fake aliveness with drift + zoom.
- The cursor eases per segment (cosine) and presses on click; place the `clicks` frame at the arrival keyframe so the ripple fires where the pointer is.

## QA (not optional)

Render stills at the key frames — arrival, click, post-navigation, the zoom payoff — and **READ them** before declaring the shot done (same bar as every OpenMontage visual beat). Verify: the URL bar matches the page, the pointer sits on the real target, cut-vs-crossfade matches nav-vs-filter, and the zoom lands on the payoff.

## Authoring a new walkthrough

Add a `<Composition id="...">` in `Root.tsx` (or drive it as an overlay/cutaway inside `Explainer`) with your `pages` / `cursor` / `clicks`. The example composition in `Root.tsx` is the copy-paste starting point — three pages (dashboard → products [cut] → filtered [crossfade + ken-burns]), a six-key cursor path, two clicks.

## Related
- `.agents/skills/synthetic-screen-recording` — terminal/CLI synthetic recording (`TerminalScene`). Its sibling; routes browser demos here.
- `.agents/skills/playwright-recording` — **real** browser-flow capture. Use when the point is genuine proof.
- `ScreenshotScene` (`synthetic-ui-recording`) — overlays on a **single** static screenshot; use when there's no multi-page navigation.
