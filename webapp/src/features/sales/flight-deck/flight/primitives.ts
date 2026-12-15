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


/**
 * How the common controls look on every Flight Deck page: round pills, rounded cards, a thin border and a soft shadow, all in the theme's
 * colours (the `--fd-*` variables). Used inside the page frame and inside dialogs, drawers and menus, which sit outside it.
 */
export const SORA = '"Sora", "Sora Variable", Inter, Arial, sans-serif';

const INPUT = {
  borderRadius: "14px",
  backgroundColor: "var(--fd-panel)",
  "& .MuiOutlinedInput-notchedOutline": { borderColor: "var(--fd-line)" },
  "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: "var(--fd-line-strong)" },
  "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderColor: "var(--fd-accent)", borderWidth: "1px" },
} as const;

export const PRIMITIVES = {
  "& .MuiButton-root": { borderRadius: "999px", textTransform: "none", letterSpacing: "normal", fontWeight: 500, minHeight: 40, paddingLeft: "20px", paddingRight: "20px", boxShadow: "none" },
  "& .MuiButton-sizeSmall": { minHeight: 34, paddingLeft: "16px", paddingRight: "16px" },
  "& .MuiButton-sizeLarge": { minHeight: 48 },
  "& .MuiButton-text": { paddingLeft: "12px", paddingRight: "12px" },
  "& .MuiButton-containedPrimary": { background: "var(--fd-accent)", color: "var(--fd-accent-ink)", fontWeight: 600, "&:hover": { background: "var(--fd-accent-hover)" }, "&.Mui-disabled": { opacity: 0.5, color: "var(--fd-accent-ink)" } },
  "& .MuiButton-outlined": { borderColor: "var(--fd-line)", color: "var(--fd-ink)", background: "var(--fd-panel)", "&:hover": { background: "var(--fd-panel-hover)", borderColor: "var(--fd-line-strong)" } },
  "& .MuiChip-root": { borderRadius: "999px" },
  "& .MuiChip-outlined": { borderColor: "var(--fd-line-strong)" },
  // A chosen or highlighted chip is a soft tint of the accent with the normal text colour, not a solid block of it: easier on the eyes.
  "& .MuiChip-filledPrimary": { backgroundColor: "var(--fd-accent-tint)", color: "var(--fd-ink)", border: "1px solid var(--fd-accent)", fontWeight: 600 },
  "& .MuiToggleButtonGroup-root": { gap: "8px", flexWrap: "wrap" },
  "& .MuiToggleButtonGroup-grouped": { borderRadius: "999px !important", border: "1px solid var(--fd-line) !important", margin: "0 !important", backgroundColor: "var(--fd-panel) !important", color: "var(--fd-ink) !important", textTransform: "none", fontWeight: 500 },
  "& .MuiToggleButtonGroup-grouped.Mui-selected": { backgroundColor: "var(--fd-ink) !important", color: "var(--fd-selected-ink) !important", borderColor: "var(--fd-ink) !important", fontWeight: 600 },
  "& .MuiTabs-root": { minHeight: 0, borderBottom: "0 !important" },
  "& .MuiTabs-indicator": { display: "none" },
  "& .MuiTabs-flexContainer": { gap: "6px" },
  "& .MuiTab-root": { minHeight: 40, borderRadius: "999px", textTransform: "none", fontWeight: 500, fontSize: 14, border: "1px solid var(--fd-line)", backgroundColor: "var(--fd-panel)", color: "var(--fd-ink)", opacity: 1, paddingLeft: "20px", paddingRight: "20px" },
  "& .MuiTab-root.Mui-selected": { backgroundColor: "var(--fd-ink)", color: "var(--fd-selected-ink)", borderColor: "var(--fd-ink)", fontWeight: 600 },
  "& .MuiOutlinedInput-root": INPUT,
  "& .MuiInputBase-root.MuiOutlinedInput-root": INPUT,
  "& .MuiSelect-select": { borderRadius: "14px" },
  "& .MuiAlert-root": { borderRadius: "14px" },
  "& .MuiDivider-root": { borderColor: "var(--fd-line)" },
  "& .MuiTableContainer-root": { borderRadius: "18px", border: "1px solid var(--fd-line)", backgroundColor: "var(--fd-panel)" },
  "& .MuiTableCell-root": { borderColor: "var(--fd-line)" },
  "& .MuiTableHead-root .MuiTableCell-root": { color: "var(--fd-muted)", fontWeight: 600 },
  "& .MuiPaper-outlined": { borderRadius: "18px", border: "1px solid var(--fd-line)", backgroundColor: "var(--fd-panel)" },
  "& .MuiAccordion-root": { borderRadius: "18px !important", border: "1px solid var(--fd-line)", backgroundColor: "var(--fd-panel)", backgroundImage: "none", "&::before": { display: "none" }, "&:not(:last-child)": { marginBottom: "12px" } },
  "& .MuiLinearProgress-root": { borderRadius: "999px" },
} as const;

/** Dialogs, drawers and menus are drawn outside the page frame, so they get the surface and the same controls themselves. */
export const SURFACE_STYLES = {
  dialogPaper: { borderRadius: "22px", backgroundImage: "none", backgroundColor: "var(--fd-panel)", border: "1px solid var(--fd-line)", color: "var(--fd-ink)", ...PRIMITIVES },
  dialogTitle: { fontWeight: 600, letterSpacing: "-0.3px" },
  drawerPaper: { backgroundImage: "none", backgroundColor: "var(--fd-panel)", color: "var(--fd-ink)", ...PRIMITIVES },
  drawerPaperAnchorRight: { borderRadius: "22px 0 0 22px" },
  popoverPaper: { borderRadius: "14px", backgroundImage: "none", backgroundColor: "var(--fd-panel)", border: "1px solid var(--fd-line)", color: "var(--fd-ink)" },
  tooltip: { borderRadius: "10px" },
} as const;
