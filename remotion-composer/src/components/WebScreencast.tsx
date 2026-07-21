import React from "react";
import {
  AbsoluteFill,
  Img,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { loadFont as loadInter } from "@remotion/google-fonts/Inter";
import { loadFont as loadJetBrainsMono } from "@remotion/google-fonts/JetBrainsMono";

/**
 * WebScreencast — synthetic BROWSER screen recording, the web-app sibling of
 * TerminalScene. Turns a list of static SCREENSHOTS into a simulated screen
 * recording: persistent browser chrome with a URL bar that changes per page, a
 * custom cursor that eases along a path and ripples on click, page navigation as
 * a hard cut (URL path changes) vs an in-page filter as a short crossfade (URL
 * query changes), smooth scroll, a slow ken-burns zoom onto the payoff, and a
 * constant "alive" drift so it never looks like a slideshow.
 *
 * Deterministic, privacy-safe, pixel-perfect — the fake-screencast alternative
 * to real capture (playwright-recording), exactly as TerminalScene is to a real
 * terminal recording. Ported from hassancs91/claude-youtube-editor
 * (remotion/src/lib/{screencast,browser}.tsx), made self-contained (no
 * lucide-react, no external brand/font modules).
 *
 * Coordinate convention — everything is FRACTIONS so it survives any resize:
 *   cursor x/y  -> fraction (0..1) of the VIEWPORT (page area under the URL bar)
 *   zoom fx/fy  -> fraction (0..1) of the IMAGE (transform-origin of the push)
 * Frame-based only (no useState/useEffect) so renders are reproducible.
 *
 * See .agents/skills/synthetic-browser-screencast/SKILL.md for authoring guidance.
 */

// ---------- local constants (replaces the source's brand/fonts modules) ----------

const CLAMP = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const EASE_IN_OUT = (t: number) => 0.5 * (1 - Math.cos(Math.PI * t)); // cosine ease
const EASE_OUT = (t: number) => 1 - Math.pow(1 - t, 3); // cubic ease-out

// Load the tab/URL fonts so they render real glyphs in Remotion's headless
// Chrome (a bare "Inter" string falls back to a glyph-less font -> tofu boxes).
const FONT_BODY = loadInter("normal", {
  weights: ["400", "600"],
  subsets: ["latin"],
}).fontFamily;
const FONT_MONO = loadJetBrainsMono("normal", {
  weights: ["400"],
  subsets: ["latin"],
}).fontFamily;

const COLORS = {
  accent: "#2563EB",
  signal: "#22D3EE",
  line: "rgba(0,0,0,0.10)",
} as const;

// chrome heights inside the browser frame (tab strip + nav/URL bar)
const CHROME = { tab: 46, nav: 56 } as const;
const CHROME_H = CHROME.tab + CHROME.nav;
const DRIFT = 0.02; // default constant slow push per page (never perfectly static)

// ---------- inline SVG icons (replaces lucide-react) ----------

type IconProps = { size?: number; color?: string };
const stroke = (color: string) => ({
  fill: "none" as const,
  stroke: color,
  strokeWidth: 2.2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
});
const Svg: React.FC<{ size: number; children: React.ReactNode }> = ({ size, children }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" style={{ display: "block", flex: "0 0 auto" }}>
    {children}
  </svg>
);
const IconArrowLeft: React.FC<IconProps> = ({ size = 20, color = "#3c4043" }) => (
  <Svg size={size}><path d="M19 12H5M12 19l-7-7 7-7" {...stroke(color)} /></Svg>
);
const IconArrowRight: React.FC<IconProps> = ({ size = 20, color = "#b9bdc4" }) => (
  <Svg size={size}><path d="M5 12h14M12 5l7 7-7 7" {...stroke(color)} /></Svg>
);
const IconReload: React.FC<IconProps> = ({ size = 18, color = "#3c4043" }) => (
  <Svg size={size}><path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6" {...stroke(color)} /></Svg>
);
const IconLock: React.FC<IconProps> = ({ size = 15, color = "#5f6368" }) => (
  <Svg size={size}>
    <rect x="5" y="11" width="14" height="9" rx="2" {...stroke(color)} />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" {...stroke(color)} />
  </Svg>
);

// classic macOS-style arrow pointer; hotspot (tip) ~ (0.16, 0.10) of the box
const CursorPointer: React.FC<{ size?: number; press?: number }> = ({ size = 30, press = 1 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    style={{
      transform: `scale(${press})`,
      transformOrigin: "16% 10%",
      filter: "drop-shadow(0 2px 3px rgba(0,0,0,0.35))",
      display: "block",
    }}
  >
    <path
      d="M4.2 2.6 L4.2 18.9 L8.7 14.7 L11.9 21.6 L14.6 20.3 L11.4 13.6 L17.6 13.6 Z"
      fill="#111318"
      stroke="#ffffff"
      strokeWidth={1.4}
      strokeLinejoin="round"
    />
  </svg>
);

// neutral "alive" backdrop behind the browser window (replaces the source's BrandBg)
const Backdrop: React.FC<{ glow: string }> = ({ glow }) => (
  <AbsoluteFill
    style={{
      background: `radial-gradient(120% 120% at 50% -10%, ${glow}22 0%, #0b1120 55%, #060911 100%)`,
    }}
  />
);

// ---------- the browser frame ----------

const BR = {
  chrome: "#dee1e6",
  tabActive: "#f7f8fa",
  urlBar: "#eff1f4",
  text: "#3c4043",
  dim: "#5f6368",
} as const;

const WebBrowserFrame: React.FC<{
  url: string;
  tabTitle: string;
  favicon?: React.ReactNode;
  box: { x: number; y: number; w: number; h: number };
  appearAt: number;
  children?: React.ReactNode;
}> = ({ url, tabTitle, favicon, box, appearAt, children }) => {
  const frame = useCurrentFrame();
  const op = interpolate(frame, [appearAt, appearAt + 14], [0, 1], { ...CLAMP });
  const y = interpolate(frame, [appearAt, appearAt + 16], [28, 0], { ...CLAMP });
  return (
    <div
      style={{
        position: "absolute",
        left: box.x,
        top: box.y,
        width: box.w,
        height: box.h,
        borderRadius: 14,
        overflow: "hidden",
        border: `1px solid ${COLORS.line}`,
        boxShadow: "0 40px 90px rgba(0,0,0,0.45)",
        opacity: op,
        transform: `translateY(${y}px)`,
        fontFamily: FONT_BODY,
        background: "#ffffff",
      }}
    >
      {/* tab strip */}
      <div
        style={{
          position: "relative",
          zIndex: 2,
          height: CHROME.tab,
          background: BR.chrome,
          display: "flex",
          alignItems: "flex-end",
          paddingLeft: 14,
        }}
      >
        <div style={{ display: "flex", gap: 9, alignItems: "center", paddingBottom: 15, paddingRight: 16 }}>
          <span style={{ width: 13, height: 13, borderRadius: "50%", background: "#ff5f57" }} />
          <span style={{ width: 13, height: 13, borderRadius: "50%", background: "#febc2e" }} />
          <span style={{ width: 13, height: 13, borderRadius: "50%", background: "#28c840" }} />
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            background: BR.tabActive,
            borderRadius: "10px 10px 0 0",
            padding: "9px 16px",
            minWidth: 260,
            maxWidth: 420,
          }}
        >
          {favicon ?? <span style={{ width: 17, height: 17, borderRadius: 4, background: COLORS.accent }} />}
          <span style={{ fontSize: 17, color: BR.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", flex: 1 }}>
            {tabTitle}
          </span>
        </div>
      </div>
      {/* nav / URL bar */}
      <div
        style={{
          position: "relative",
          zIndex: 2,
          height: CHROME.nav,
          background: BR.tabActive,
          display: "flex",
          alignItems: "center",
          gap: 14,
          padding: "0 18px",
          borderBottom: `1px solid ${BR.chrome}`,
        }}
      >
        <IconArrowLeft color={BR.text} />
        <IconArrowRight color="#b9bdc4" />
        <IconReload color={BR.text} />
        <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 10, background: BR.urlBar, borderRadius: 999, padding: "8px 18px" }}>
          <IconLock color={BR.dim} />
          <span style={{ fontFamily: FONT_MONO, fontSize: 17, color: BR.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {url}
          </span>
        </div>
      </div>
      {/* page region */}
      <div style={{ position: "absolute", top: CHROME_H, left: 0, right: 0, bottom: 0, overflow: "hidden", background: "#ffffff" }}>
        {children}
      </div>
    </div>
  );
};

// ---------- public types ----------

export type WebScreencastPage = {
  img: string; // staticFile-relative path, e.g. 'webscreencast-example/dashboard.png'
  url: string; // URL bar text for this page
  tabTitle: string; // browser tab label for this page
  enterAt: number; // absolute frame this page becomes the active/top layer
  transition?: "cut" | "crossfade"; // how we ARRIVE at this page (default 'cut')
  transitionFrames?: number; // crossfade length in frames (default 5)
  scroll?: { to: number; range: [number, number]; from?: number }; // image px translateY
  zoom?: { from: number; to: number; fx: number; fy: number; range: [number, number] }; // ken-burns
  drift?: number; // constant slow "alive" zoom amplitude; default DRIFT
};

export type CursorKey = { frame: number; x: number; y: number }; // x,y = viewport fraction

export interface WebScreencastProps {
  pages: WebScreencastPage[];
  cursor?: CursorKey[];
  clicks?: number[];
  box?: { x: number; y: number; w: number; h: number };
  glow?: string;
  appearAt?: number;
  favicon?: React.ReactNode;
}

// sample a piecewise cursor path (eased per segment) at `frame`
const sampleCursor = (frame: number, keys: CursorKey[]) => {
  if (!keys.length) return { x: 0.5, y: 0.5 };
  if (frame <= keys[0].frame) return { x: keys[0].x, y: keys[0].y };
  const last = keys[keys.length - 1];
  if (frame >= last.frame) return { x: last.x, y: last.y };
  let i = 0;
  while (i < keys.length - 1 && keys[i + 1].frame <= frame) i++;
  const a = keys[i];
  const b = keys[i + 1];
  const t = EASE_IN_OUT(interpolate(frame, [a.frame, b.frame], [0, 1], { ...CLAMP }));
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
};

export const WebScreencast: React.FC<WebScreencastProps> = ({
  pages,
  cursor = [],
  clicks = [],
  glow = COLORS.signal,
  appearAt = 0,
  favicon,
  box = { x: 60, y: 63, w: 1800, h: 954 },
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  // viewport (page area under the chrome), in absolute canvas px
  const region = { x: box.x, y: box.y + CHROME_H, w: box.w, h: box.h - CHROME_H };

  // active (top) page = last one whose enterAt <= frame -> drives the URL bar
  let activeIdx = 0;
  for (let i = 0; i < pages.length; i++) if (frame >= pages[i].enterAt) activeIdx = i;
  const active = pages[activeIdx];

  const cur = sampleCursor(frame, cursor);
  // brief pointer press around each click
  const press = clicks.reduce((p, cf) => {
    if (frame < cf - 4 || frame > cf + 8) return p;
    return interpolate(frame, [cf - 4, cf, cf + 8], [1, 0.8, 1], { ...CLAMP });
  }, 1);

  return (
    <AbsoluteFill style={{ fontFamily: FONT_BODY }}>
      <Backdrop glow={glow} />
      <WebBrowserFrame url={active.url} tabTitle={active.tabTitle} favicon={favicon} box={box} appearAt={appearAt}>
        {pages.map((p, i) => {
          const start = p.enterAt;
          const end = pages[i + 1]?.enterAt ?? durationInFrames;
          // appearance opacity (painter's order lets later pages cover earlier ones)
          const tf = p.transitionFrames ?? 5;
          const op =
            i === 0
              ? 1
              : p.transition === "crossfade"
                ? interpolate(frame, [start, start + tf], [0, 1], { ...CLAMP })
                : frame >= start
                  ? 1
                  : 0;
          if (op <= 0) return null;

          // constant slow "alive" drift for the page's whole life
          const driftAmt = p.drift ?? DRIFT;
          const driftScale = interpolate(frame, [start, end], [1, 1 + driftAmt], { ...CLAMP });
          // ken-burns push (multiplies the drift)
          let scale = driftScale;
          let origin = "50% 46%";
          if (p.zoom) {
            const z = interpolate(
              EASE_IN_OUT(interpolate(frame, p.zoom.range, [0, 1], { ...CLAMP })),
              [0, 1],
              [p.zoom.from, p.zoom.to],
            );
            scale = z * driftScale;
            origin = `${p.zoom.fx * 100}% ${p.zoom.fy * 100}%`;
          }
          const scrollY = p.scroll
            ? interpolate(
                EASE_IN_OUT(interpolate(frame, p.scroll.range, [0, 1], { ...CLAMP })),
                [0, 1],
                [p.scroll.from ?? 0, p.scroll.to],
              )
            : 0;

          return (
            // explicit region dims: the page-region wrapper is a transformed
            // (zero-height) containing block, so inset:0 would collapse
            <div
              key={p.img}
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: region.w,
                height: region.h,
                opacity: op,
                overflow: "hidden",
                background: "#ffffff",
              }}
            >
              <div
                style={{
                  width: "100%",
                  height: "100%",
                  transform: `translateY(${-scrollY}px) scale(${scale})`,
                  transformOrigin: origin,
                }}
              >
                <Img src={staticFile(p.img)} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
              </div>
            </div>
          );
        })}
      </WebBrowserFrame>

      {/* click ripples (drawn at the cursor position at each click frame) */}
      {clicks.map((cf) => {
        if (frame < cf || frame > cf + 18) return null;
        const at = sampleCursor(cf, cursor);
        const cx = region.x + at.x * region.w;
        const cy = region.y + at.y * region.h;
        const sc = interpolate(EASE_OUT(interpolate(frame, [cf, cf + 18], [0, 1], { ...CLAMP })), [0, 1], [0, 2.4]);
        const ro = interpolate(frame, [cf, cf + 18], [0.5, 0], { ...CLAMP });
        return (
          <div
            key={cf}
            style={{
              position: "absolute",
              left: cx,
              top: cy,
              width: 34,
              height: 34,
              marginLeft: -17,
              marginTop: -17,
              borderRadius: "50%",
              border: `2px solid ${COLORS.accent}`,
              opacity: ro,
              transform: `scale(${sc})`,
              pointerEvents: "none",
            }}
          />
        );
      })}

      {/* the pointer */}
      {cursor.length > 0 && (
        <div
          style={{
            position: "absolute",
            left: region.x + cur.x * region.w,
            top: region.y + cur.y * region.h,
            transform: "translate(-4px, -3px)",
          }}
        >
          <CursorPointer press={press} />
        </div>
      )}
    </AbsoluteFill>
  );
};
