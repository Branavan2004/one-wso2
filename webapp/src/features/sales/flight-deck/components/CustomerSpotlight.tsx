// Copyright (c) 2026 WSO2 LLC. (https://www.wso2.com).
//
// WSO2 LLC. licenses this file to you under the Apache License,
// Version 2.0 (the "License"); you may not use this file except
// in compliance with the License.
// You may obtain a copy of the License at
//
// http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing,
// software distributed under the License is distributed on an
// "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
// KIND, either express or implied.  See the License for the
// specific language governing permissions and limitations

import { useEffect, useLayoutEffect, useRef, useState, type MutableRefObject } from "react";
import { Box, Chip, keyframes, Skeleton, Stack, Typography } from "@wso2/oxygen-ui";
import { ChevronLeftIcon, ChevronRightIcon, ExternalLinkIcon } from "@wso2/oxygen-ui-icons-react";
import { reducedMotion } from "../flight/bold";
import { riseIn } from "../flight/motion";
import { useTestimonials } from "../api/useFlightDeckHome";
import type { FlightDeckTestimonial } from "../api/flightDeckTypes";
import { initialsOf, siteOf } from "../util/spotlight";

const SPOTLIGHT_MAX = 12;

const LINE = "var(--fd-line)";
const PANEL = "var(--fd-panel)";
const INK = "var(--fd-ink)";
const CARD_SHADOW = "var(--fd-shadow)";

function Logo({ t }: { t: FlightDeckTestimonial }) {
  // The address that failed, so a new logo address for the same customer is tried.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = Boolean(t.logoUrl?.trim()) && failedUrl !== t.logoUrl;
  return (
    <Box sx={{ position: "relative", height: 130, display: "grid", placeItems: "center", overflow: "hidden", background: "linear-gradient(135deg, color-mix(in srgb, var(--fd-accent) 6%, #fff) 0%, color-mix(in srgb, var(--fd-accent) 14%, #fff) 50%, color-mix(in srgb, var(--fd-accent) 26%, #fff) 100%)" }}>
      {showImage ? (
        <>
          {/* A blurred copy fills the box, and the sharp picture sits on top whole, so no logo is cropped or stretched. */}
          <Box component="img" src={t.logoUrl} alt="" aria-hidden loading="lazy" referrerPolicy="no-referrer" sx={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", filter: "blur(14px)", transform: "scale(1.15)", opacity: 0.55 }} />
          <Box component="img" src={t.logoUrl} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailedUrl(t.logoUrl ?? null)} sx={{ position: "relative", maxWidth: "100%", maxHeight: "100%", objectFit: "contain", p: 1.5, boxSizing: "border-box" }} />
        </>
      ) : (
        <Box aria-hidden sx={{ fontSize: 30, fontWeight: 800, letterSpacing: "-0.02em", color: "var(--fd-accent)" }}>{initialsOf(t.name)}</Box>
      )}
      {!showImage && <Box aria-hidden sx={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 28, background: "linear-gradient(to top, rgba(255,255,255,.9), transparent)" }} />}
    </Box>
  );
}

/** `reserveSubtitle`: some card in the row has a subtitle, so every card keeps its place, and the names and links line up across the row. */
/** `copy` is the loop's second set: its link works with the pointer but is not a keyboard stop, so there are no duplicates to tab through. */
export function SpotlightCard({ t, index, reserveSubtitle = false, copy = false }: { t: FlightDeckTestimonial; index: number; reserveSubtitle?: boolean; copy?: boolean }) {
  const href = siteOf(t);
  const label = t.linkLabel?.trim() || "Visit Website";
  const shareable = Boolean(t.isShareable);
  // A subtitle of only spaces is none, as the row counts it.
  const subTitle = t.subTitle?.trim();
  return (
    <Box sx={{ position: "relative", display: "flex", flexDirection: "column", width: 240, height: "100%", borderRadius: "18px", overflow: "hidden", bgcolor: PANEL, border: `1px solid ${LINE}`, color: INK, boxShadow: CARD_SHADOW, ...riseIn(index), transition: "transform .22s cubic-bezier(.4,0,.2,1)", "&:hover": { transform: "translateY(-3px)" }, "@media (prefers-reduced-motion: reduce)": { transition: "none", "&:hover": { transform: "none" } } }}>
      {/* The tag has its own dark backing, so its colours are fixed light ones: the theme's darker ones would be hard to read on it in light mode. */}
      <Chip label={shareable ? "Can share externally" : "Internal only"} size="small" variant="outlined" color={shareable ? "success" : "error"} sx={{ position: "absolute", top: 8, left: 8, zIndex: 3, height: 22, borderRadius: "10px", bgcolor: "rgba(5, 10, 28, 0.82)", backdropFilter: "blur(4px)", fontSize: "0.625rem", fontWeight: 700, pointerEvents: "none", ...(shareable ? { color: "#86efac", borderColor: "#4ade80" } : { color: "#fca5a5", borderColor: "#f87171" }) }} />
      <Logo t={t} />
      <Stack sx={{ flex: 1, alignItems: "center", textAlign: "center", px: 1.5, py: 1.25, gap: 0.25 }}>
        <Typography sx={{ fontWeight: 700, fontSize: "0.95rem", lineHeight: 1.3, overflowWrap: "anywhere" }}>{t.name}</Typography>
        {(subTitle || reserveSubtitle) && <Typography variant="caption" color="text.secondary" sx={{ minHeight: "1.5em", overflowWrap: "anywhere" }}>{subTitle}</Typography>}
        {href && (
          // The link sits at the bottom in a slot of two lines, so the first line of every link starts at the same height whether it takes one line or two.
          <Box sx={{ mt: "auto", pt: 0.5, minHeight: "2.9em", display: "flex", alignItems: "flex-start", justifyContent: "center" }}>
            <Box component="a" href={href} target="_blank" rel="noopener noreferrer" tabIndex={copy ? -1 : undefined} aria-label={`${t.name}: ${label} (opens in a new tab)`} sx={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 0.5, color: "var(--fd-accent-text)", fontSize: "0.78rem", fontWeight: 600, lineHeight: 1.35, textDecoration: "none", overflowWrap: "anywhere", "&:hover": { textDecoration: "underline" } }}>
              {label}
              <ExternalLinkIcon size={13} aria-hidden />
            </Box>
          </Box>
        )}
      </Stack>
    </Box>
  );
}

export function SpotlightFrame({ onScroll, children }: { onScroll: (direction: number) => void; children: React.ReactNode }) {
  const round = { width: 44, height: 44, borderRadius: "999px", display: "grid", placeItems: "center", cursor: "pointer", p: 0 } as const;
  return (
    <Box component="section" aria-labelledby="home-spotlight" sx={{ mb: 5 }}>
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", gap: 1, flexWrap: "wrap", mb: "20px" }}>
        <Box>
          <Typography id="home-spotlight" component="h2" sx={{ m: 0, display: "flex", alignItems: "center", gap: "14px", fontSize: 26, fontWeight: 600, letterSpacing: "-0.4px" }}>
            <Box component="span" aria-hidden sx={{ width: 4, height: 24, bgcolor: "var(--fd-accent)" }} />
            Customer Spotlight
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, ml: "18px" }}>Trusted by the world’s most demanding enterprises</Typography>
        </Box>
        <Stack direction="row" spacing={1.25}>
          <Box component="button" type="button" aria-label="Scroll customers back" onClick={() => onScroll(-1)} sx={{ ...round, border: `1px solid ${LINE}`, bgcolor: PANEL, color: INK }}><ChevronLeftIcon size={18} strokeWidth={1.8} /></Box>
          <Box component="button" type="button" aria-label="Scroll customers on" onClick={() => onScroll(1)} sx={{ ...round, border: 0, bgcolor: "var(--fd-ink)", color: "var(--fd-selected-ink)" }}><ChevronRightIcon size={18} strokeWidth={1.8} /></Box>
        </Stack>
      </Stack>
      {children}
    </Box>
  );
}

const SLIDE_SPEED = 40; // pixels a second: slow enough to read the cards
const SLIDE_GAP = 20;
const SLIDE_STEP = 520; // what an arrow moves, about two cards
const slide = keyframes`
  from { transform: translate3d(0, 0, 0); }
  to { transform: translate3d(calc(-1 * var(--spot-w)), 0, 0); }
`;

/**
 * The customers in a row. When they are wider than the row they slide slowly from right to left, and loop; the slide uses only a CSS
 * transform, so it costs the page almost nothing. It stops when the pointer or the keyboard is on it, when it is off screen and when the
 * tab is hidden, and it is left out with reduced motion (the row scrolls by hand then). When they all fit, they sit still in the middle.
 * `controlRef` is given the function the arrows call.
 */
export function SpotlightRow({ list, controlRef }: { list: readonly FlightDeckTestimonial[]; controlRef?: MutableRefObject<((direction: number) => void) | null> }) {
  const reserveSubtitle = list.some((t) => Boolean(t.subTitle?.trim()));
  const [outer, setOuter] = useState<HTMLDivElement | null>(null);
  const [first, setFirst] = useState<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ outer: 0, set: 0 });
  const [inView, setInView] = useState(true);
  const [tabShown, setTabShown] = useState(true);
  const [held, setHeld] = useState(false);
  const [skip, setSkip] = useState(0);
  // The card the keyboard is on: while there is one the row stands still at its start, so the card can be scrolled into the frame.
  const [keyFocus, setKeyFocus] = useState<HTMLElement | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useLayoutEffect(() => {
    if (!outer || !first) return;
    const read = () => setSize({ outer: outer.clientWidth, set: first.offsetWidth });
    read();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(read);
    observer.observe(outer);
    observer.observe(first);
    return () => observer.disconnect();
  }, [outer, first]);

  useEffect(() => {
    if (!outer || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting));
    observer.observe(outer);
    return () => observer.disconnect();
  }, [outer]);

  useEffect(() => {
    const onChange = () => setTabShown(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);

  useEffect(() => () => clearTimeout(holdTimer.current), []);

  const sliding = list.length > 1 && !reducedMotion() && size.set > size.outer + 1;
  const period = size.set + SLIDE_GAP;
  const seconds = Math.max(period / SLIDE_SPEED, 1);
  const delay = ((skip % seconds) + seconds) % seconds;

  useEffect(() => {
    if (!controlRef) return;
    controlRef.current = (direction: number) => {
      if (!sliding) {
        outer?.scrollBy({ left: direction * SLIDE_STEP, behavior: "smooth" });
        return;
      }
      // Jump on by two cards, then rest a few seconds so the customer can be read. With two customers two cards is a whole loop, which
      // would look like nothing moved, so the jump is half a loop (about one card).
      const step = list.length === 2 ? period / 2 : SLIDE_STEP;
      setSkip((v) => v + (direction * step) / SLIDE_SPEED);
      setHeld(true);
      clearTimeout(holdTimer.current);
      holdTimer.current = setTimeout(() => setHeld(false), 4000);
    };
    return () => {
      controlRef.current = null;
    };
  }, [controlRef, sliding, outer, list.length, period]);

  const setOf = (copy: boolean) => (
    <Box
      ref={copy ? undefined : setFirst}
      role={copy ? undefined : "list"}
      aria-label={copy ? undefined : "Customer Spotlight"}
      aria-hidden={copy ? true : undefined}
      sx={{ display: "flex", gap: `${SLIDE_GAP}px`, flex: "none", ...(copy ? {} : { scrollSnapType: "x mandatory", "& > *": { scrollSnapAlign: "start" } }), "& > *": { flexShrink: 0 } }}
    >
      {list.map((t, i) => <Box key={t.id} role={copy ? undefined : "listitem"} sx={{ display: "flex" }}><SpotlightCard t={t} index={i} reserveSubtitle={reserveSubtitle} copy={copy} /></Box>)}
    </Box>
  );

  const stopped = held || !inView || !tabShown;

  useLayoutEffect(() => {
    keyFocus?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [keyFocus]);
  return (
    <Box
      ref={setOuter}
      sx={{
        display: "flex", justifyContent: list.length >= 3 ? "safe center" : "flex-start", overflowX: sliding ? "hidden" : "auto", pb: 2, pt: 1, px: 0.5, mx: -0.5,
        ...(sliding ? { maskImage: "linear-gradient(90deg, transparent 0, #000 32px, #000 calc(100% - 32px), transparent 100%)", WebkitMaskImage: "linear-gradient(90deg, transparent 0, #000 32px, #000 calc(100% - 32px), transparent 100%)" } : {}),
        "&:hover .spot-track, &:focus-within .spot-track": { animationPlayState: "paused" },
      }}
    >
      <Box
        className="spot-track"
        data-resting={keyFocus ? "true" : undefined}
        // A card reached with the keyboard stops the slide, and is brought into the frame (a paused slide keeps its shift, which can hide the card).
        onFocus={(e: React.FocusEvent<HTMLElement>) => {
          let keyboard = true;
          try { keyboard = e.target.matches(":focus-visible"); } catch { /* an old browser: treat it as the keyboard */ }
          if (keyboard) setKeyFocus(e.target);
        }}
        onBlur={(e: React.FocusEvent<HTMLElement>) => {
          if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
          setKeyFocus(null);
          outer?.scrollTo?.({ left: 0 });
        }}
        sx={{
          display: "flex", gap: `${SLIDE_GAP}px`, flex: "none",
          ...(sliding ? { "--spot-w": `${period}px`, willChange: "transform", animation: keyFocus ? "none" : `${slide} ${seconds}s linear infinite`, animationDelay: `${-delay}s`, animationPlayState: stopped ? "paused" : "running" } : {}),
        }}
      >
        {setOf(false)}
        {sliding && setOf(true)}
      </Box>
    </Box>
  );
}

export default function CustomerSpotlight() {
  const { data, isPending } = useTestimonials();
  const control = useRef<((direction: number) => void) | null>(null);
  const list = (data ?? []).slice(0, SPOTLIGHT_MAX);
  if (!isPending && list.length === 0) return null;
  const scroll = (dir: number) => control.current?.(dir);
  return (
    <SpotlightFrame onScroll={scroll}>
      {isPending ? (
        <Box aria-busy="true" aria-label="Loading customers" sx={{ display: "flex", gap: 2, overflow: "hidden" }}>
          {[0, 1, 2, 3, 4].map((k) => <Skeleton key={k} variant="rectangular" width={240} height={215} sx={{ flexShrink: 0, borderRadius: "18px" }} />)}
        </Box>
      ) : (
        <SpotlightRow list={list} controlRef={control} />
      )}
    </SpotlightFrame>
  );
}
