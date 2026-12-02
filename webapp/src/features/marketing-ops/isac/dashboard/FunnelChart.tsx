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

import { useId } from "react";
import { useTheme } from "@wso2/oxygen-ui";

export interface FunnelStage {
  label: string;
  /** null while the data isn't there, drawn as a dash rather than a zero. */
  value: number | null;
  sub?: string;
}

const W = 960;
const H = 200;
const PAD_TOP = 48;
const PAD_BOTTOM = 16;

/** A smooth band that narrows with each stage's count (square root, so small stages stay visible). */
function bandPath(values: (number | null)[]): { band: string; top: string; centerY: number; lastX: number; firstX: number } {
  const chartH = H - PAD_TOP - PAD_BOTTOM;
  const centerY = PAD_TOP + chartH / 2;
  const max = Math.max(...values.map((v) => v ?? 0), 1);
  const minH = chartH * 0.14;
  const maxH = chartH * 0.9;
  const heights = values.map((v) => minH + (v === null ? 0.5 : Math.sqrt(v / max)) * (maxH - minH));
  const secW = W / values.length;

  const pts: { x: number; top: number; bottom: number }[] = [];
  heights.forEach((h, i) => {
    const next = i < heights.length - 1 ? heights[i + 1] : h * 0.65;
    const x0 = i * secW;
    if (i === 0) pts.push({ x: x0, top: centerY - h / 2, bottom: centerY + h / 2 });
    pts.push({ x: x0 + secW * 0.4, top: centerY - h / 2, bottom: centerY + h / 2 });
    pts.push({ x: x0 + secW * 0.82, top: centerY - (h + next) / 4, bottom: centerY + (h + next) / 4 });
    pts.push({ x: x0 + secW, top: centerY - next / 2, bottom: centerY + next / 2 });
  });

  const curve = (p: { x: number; y: number }[]) =>
    p.slice(1).reduce((d, cur, i) => {
      const cx = (p[i].x + cur.x) / 2;
      return `${d} C ${cx} ${p[i].y}, ${cx} ${cur.y}, ${cur.x} ${cur.y}`;
    }, `M ${p[0].x} ${p[0].y}`);

  const top = curve(pts.map((p) => ({ x: p.x, y: p.top })));
  const bottom = curve([...pts].reverse().map((p) => ({ x: p.x, y: p.bottom })));
  const last = pts[pts.length - 1];
  return {
    band: `${top} L ${last.x} ${last.bottom} ${bottom.replace("M", "L")} Z`,
    top,
    centerY,
    lastX: last.x,
    firstX: pts[0].x,
  };
}

// Colours come from the theme's CSS variables (theme.vars) and are set as styles,
// not SVG attributes, so every theme and light/dark mode applies; text uses text
// colours only, so it stays readable whatever the band's tint.
export default function FunnelChart({ stages }: { stages: FunnelStage[] }) {
  const theme = useTheme();
  const palette = (theme.vars ?? theme).palette;
  const id = useId();
  const tints = [palette.primary.main, palette.secondary.main, palette.info.main];
  const { band, top, centerY, lastX, firstX } = bandPath(stages.map((s) => s.value));
  const secW = W / stages.length;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      style={{ width: "100%", height: "auto", display: "block", fontFamily: theme.typography.fontFamily }}
      role="img"
      aria-label={stages.map((s) => `${s.label}: ${s.value ?? "unknown"}`).join(", ")}
    >
      <defs>
        <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="1" y2="0">
          {stages.map((_, i) => (
            <stop
              key={i}
              offset={`${(i / Math.max(stages.length - 1, 1)) * 100}%`}
              style={{ stopColor: tints[i % tints.length], stopOpacity: 0.25 }}
            />
          ))}
        </linearGradient>
        <linearGradient id={`${id}-shine`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" style={{ stopColor: palette.text.primary, stopOpacity: 0.04 }} />
          <stop offset="100%" style={{ stopColor: palette.text.primary, stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      <path d={band} fill={`url(#${id}-fill)`} />
      <path d={`${top} L ${lastX} ${centerY} L ${firstX} ${centerY} Z`} fill={`url(#${id}-shine)`} />
      {stages.slice(1).map((_, i) => (
        <line
          key={i}
          x1={(i + 1) * secW}
          y1={PAD_TOP - 4}
          x2={(i + 1) * secW}
          y2={H - PAD_BOTTOM + 4}
          style={{ stroke: palette.divider, strokeWidth: 0.5 }}
        />
      ))}
      {stages.map((s, i) => {
        const x = i * secW + 16;
        return (
          <g key={s.label}>
            <text
              x={x}
              y={18}
              fontSize={20}
              fontWeight={700}
              style={{ fill: s.value === null ? palette.text.disabled : palette.text.primary }}
            >
              {s.value === null ? "—" : s.value.toLocaleString()}
            </text>
            <text x={x} y={34} fontSize={9.5} fontWeight={700} letterSpacing="0.4" style={{ fill: palette.text.primary }}>
              {s.label}
            </text>
            {s.sub && (
              <text x={x} y={46} fontSize={8.5} style={{ fill: palette.text.secondary }}>
                {s.sub}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
