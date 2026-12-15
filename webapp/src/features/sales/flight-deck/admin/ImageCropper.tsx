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
// under the License.

import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Box, Button, Slider, Stack, Typography } from "@wso2/oxygen-ui";
import type { CropSizing } from "../api/flightDeckTypes";
import { clampView, cropOf, fractionOfCrop, frameHeightOf, isWholePicture, MIN_FRAME_ASPECT, scaleOf, validCrop, validFrame, viewOf, ZOOM_MAX, ZOOM_MIN, type Frame, type View } from "../util/cropImage";

// The window the picture is shown in is as tall as the whole picture needs, within these limits, with room above and below the frame.
const VIEW_MIN = 240;
const VIEW_MAX = 600;
const VIEW_MARGIN = 40;
const VIEW_START = 300;

export default function ImageCropper({ src, value, onChange }: { src: string; value: CropSizing | null; onChange: (crop: CropSizing | null) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [boxWidth, setBoxWidth] = useState(0);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [view, setView] = useState<View>({ zoom: ZOOM_MIN, dx: 0, dy: 0 });
  // How tall the frame is, from a thin strip (0) to the whole picture (1, where it starts).
  const [fraction, setFraction] = useState(1);
  // The frame shape of a crop saved before (its height as a part of its width), when that is not one the Height slider can make (a very wide
  // picture that was zoomed in): kept so the editor opens with the frame the page shows, until the slider is moved. A part of the width,
  // not pixels, so it still holds when the editor is made wider or narrower.
  const [shape, setShape] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const drag = useRef<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const placed = useRef(false);

  useEffect(() => {
    setSize(null);
    setFailed(false);
    placed.current = false;
    setView({ zoom: ZOOM_MIN, dx: 0, dy: 0 });
    setFraction(1);
    setShape(null);
  }, [src]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setBoxWidth(el.clientWidth);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const ready = size !== null && boxWidth > 0;
  // The frame is as wide as the box, unless the picture is so tall that the whole of it would not fit the window: the frame is then
  // narrower, centred, so that "the whole picture" is always something the frame can be.
  const frameWidth = ready ? Math.min(boxWidth, ((VIEW_MAX - VIEW_MARGIN) * size.w) / size.h) : boxWidth;
  const wholeHeight = ready ? (frameWidth * size.h) / size.w : 0;
  const viewHeight = ready ? Math.min(VIEW_MAX, Math.max(VIEW_MIN, wholeHeight + VIEW_MARGIN)) : VIEW_START;
  const thinHeight = Math.min(wholeHeight, frameWidth / MIN_FRAME_ASPECT);
  const frameFor = (fr: number, ownShape: number | null = shape): Frame | null =>
    ready ? { boxWidth: frameWidth, boxHeight: ownShape !== null ? Math.min(ownShape * frameWidth, viewHeight - VIEW_MARGIN) : frameHeightOf(frameWidth, size.w, size.h, fr), imageWidth: size.w, imageHeight: size.h } : null;
  const frame = frameFor(fraction);
  // Where the slider stands: for a kept frame, as near as the slider can show it.
  const sliderAt = shape !== null && wholeHeight > thinHeight ? Math.min(1, Math.max(0, (shape * frameWidth - thinHeight) / (wholeHeight - thinHeight))) : fraction;

  useEffect(() => {
    if (!ready || placed.current) return;
    placed.current = true;
    const start = fractionOfCrop(value, frameWidth, size.w, size.h);
    setFraction(start);
    // A saved crop keeps its own shape when the slider could not make it.
    const savedShape = value && validCrop(value, size.w, size.h) ? value.height / value.width : null;
    const own = savedShape !== null && Math.abs(savedShape * frameWidth - frameHeightOf(frameWidth, size.w, size.h, start)) > 0.5 ? savedShape : null;
    setShape(own);
    const f = frameFor(start, own);
    if (f) setView(viewOf(f, value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boxWidth, size?.w, size?.h]);

  // Keeping the whole picture is no crop at all: the page then shows the picture as it is.
  const apply = (next: View, nextFraction: number = fraction, ownShape: number | null = shape) => {
    const f = frameFor(nextFraction, ownShape);
    if (!f || !validFrame(f)) return;
    const clamped = clampView(f, next);
    setView(clamped);
    const crop = cropOf(f, clamped);
    onChange(isWholePicture(crop, f.imageWidth, f.imageHeight) ? null : crop);
  };

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    drag.current = { x: e.clientX, y: e.clientY, dx: view.dx, dy: view.dy };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (d) apply({ zoom: view.zoom, dx: d.dx + e.clientX - d.x, dy: d.dy + e.clientY - d.y });
  };
  const onUp = () => { drag.current = null; };
  // The arrow keys move the picture, ten pixels at a time (forty with Shift), through the same clamped path as dragging.
  const onKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 40 : 10;
    const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!move) return;
    e.preventDefault();
    apply({ zoom: view.zoom, dx: view.dx + move[0], dy: view.dy + move[1] });
  };

  const s = frame ? scaleOf(frame, view.zoom) : 0;
  const boxHeight = frame?.boxHeight ?? 0;
  const top = (viewHeight - boxHeight) / 2;
  return (
    <Box>
      <Typography variant="body2" sx={{ fontWeight: 700, mb: 1 }}>Image preview &amp; crop</Typography>
      <Box
        ref={box}
        role="group"
        tabIndex={0}
        aria-label="The banner picture: drag to move it, or use the arrow keys"
        onKeyDown={onKey}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        sx={{ position: "relative", width: "100%", height: viewHeight, overflow: "hidden", borderRadius: "14px", border: 1, borderColor: "divider", bgcolor: "action.hover", cursor: "grab", touchAction: "none", userSelect: "none" }}
      >
        <Box
          component="img"
          src={src}
          alt=""
          draggable={false}
          referrerPolicy="no-referrer"
          onLoad={(e) => setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
          onError={() => setFailed(true)}
          sx={frame ? { position: "absolute", maxWidth: "none", width: frame.imageWidth * s, height: frame.imageHeight * s, left: boxWidth / 2 + view.dx - (frame.imageWidth * s) / 2, top: viewHeight / 2 + view.dy - (frame.imageHeight * s) / 2 } : { position: "absolute", visibility: "hidden" }}
        />
        <Box
          aria-hidden
          sx={{
            position: "absolute",
            left: (boxWidth - (frame?.boxWidth ?? boxWidth)) / 2,
            width: frame?.boxWidth ?? boxWidth,
            top,
            height: boxHeight,
            border: "1px solid rgba(255,255,255,.85)",
            boxShadow: "0 0 0 9999px rgba(0,0,0,.5)",
            pointerEvents: "none",
            backgroundImage: "linear-gradient(to right, transparent 33.2%, rgba(255,255,255,.5) 33.3%, transparent 33.5%, transparent 66.5%, rgba(255,255,255,.5) 66.6%, transparent 66.8%), linear-gradient(to bottom, transparent 33.2%, rgba(255,255,255,.5) 33.3%, transparent 33.5%, transparent 66.5%, rgba(255,255,255,.5) 66.6%, transparent 66.8%)",
          }}
        />
      </Box>
      {failed && <Typography variant="caption" color="error">The picture could not be loaded here, so it can&apos;t be cropped.</Typography>}
      <Stack direction="row" spacing={2} sx={{ alignItems: "center", mt: 1 }}>
        <Typography variant="body2" sx={{ minWidth: 48 }}>Zoom</Typography>
        <Slider size="small" min={ZOOM_MIN} max={ZOOM_MAX} step={0.05} value={view.zoom} disabled={!frame} onChange={(_, z) => apply({ ...view, zoom: Number(z) })} aria-label="Zoom the picture" />
        <Button size="small" sx={{ flexShrink: 0, whiteSpace: "nowrap" }} disabled={value === null} onClick={() => { setView({ zoom: ZOOM_MIN, dx: 0, dy: 0 }); setFraction(1); setShape(null); onChange(null); }}>Reset crop</Button>
      </Stack>
      <Stack direction="row" spacing={2} sx={{ alignItems: "center" }}>
        <Typography variant="body2" sx={{ minWidth: 48 }}>Height</Typography>
        <Slider size="small" min={0} max={1} step={0.01} value={sliderAt} disabled={!frame} onChange={(_, h) => { const next = Number(h); setShape(null); setFraction(next); apply(view, next, null); }} aria-label="Height of the banner" />
      </Stack>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.5 }}>The banner shows exactly what is inside the frame. It starts as the whole picture; lower the height for a thinner strip, and zoom or drag to choose the part.</Typography>
    </Box>
  );
}
