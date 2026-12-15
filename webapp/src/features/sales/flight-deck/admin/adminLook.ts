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

/** How the admin-only buttons and boxes look on the Flight Deck pages: round pills on a dark rounded panel. */
export const ADMIN_LINE = "var(--fd-line)";
export const ADMIN_PANEL = "var(--fd-panel)";
export const ADMIN_INK = "var(--fd-ink)";

const pill = { minHeight: 40, px: 2, borderRadius: "999px", border: `1px solid ${ADMIN_LINE}`, color: ADMIN_INK, fontSize: 13, fontWeight: 500, textTransform: "none", letterSpacing: "normal", boxShadow: "none", background: ADMIN_PANEL, "&:hover": { background: "var(--fd-panel-hover)", borderColor: "var(--fd-line-strong)" }, "&.Mui-disabled": { opacity: 0.5, color: ADMIN_INK } } as const;

const ERR = "var(--oxygen-palette-error-main, #E5484D)";
const danger = { ...pill, color: ERR, borderColor: `color-mix(in srgb, ${ERR} 45%, transparent)`, "&:hover": { background: `color-mix(in srgb, ${ERR} 10%, var(--fd-panel))`, borderColor: ERR }, "&.Mui-disabled": { opacity: 0.5, color: ERR } } as const;

// The page's own button style is also two classes deep, so the pill repeats its class to win over it.
export const adminPillSx = { "&&&": pill } as const;

export const adminDangerPillSx = { "&&&": danger } as const;
