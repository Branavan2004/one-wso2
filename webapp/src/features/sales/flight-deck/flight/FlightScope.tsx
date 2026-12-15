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

import { useMemo, type ComponentType, type ReactNode } from "react";
import { ThemeProvider, useTheme } from "@wso2/oxygen-ui";
import { SURFACE_STYLES } from "./primitives";

type Overrides = Record<string, unknown> | ((props: unknown) => Record<string, unknown>) | undefined;
type Components = Record<string, { styleOverrides?: Record<string, Overrides> } | undefined>;

const slotStyle = (current: Overrides, props: unknown): Record<string, unknown> => (typeof current === "function" ? current(props) : (current ?? {}));

/** The theme in use, plus the Flight Deck look for dialogs, drawers, menus and tooltips. Its place in the page tree decides where it applies. */
function flightTheme(outer: unknown): Record<string, unknown> {
  const base = (outer ?? {}) as { components?: Components };
  const components: Components = { ...base.components };
  const add = (component: string, slot: string, style: Record<string, unknown>) => {
    const current = components[component];
    const before = current?.styleOverrides?.[slot];
    components[component] = { ...current, styleOverrides: { ...current?.styleOverrides, [slot]: (props: unknown) => ({ ...slotStyle(before, props), ...style }) } };
  };
  add("MuiDialog", "paper", SURFACE_STYLES.dialogPaper);
  add("MuiDialogTitle", "root", SURFACE_STYLES.dialogTitle);
  add("MuiDrawer", "paper", SURFACE_STYLES.drawerPaper);
  add("MuiDrawer", "paperAnchorRight", SURFACE_STYLES.drawerPaperAnchorRight);
  add("MuiPopover", "paper", SURFACE_STYLES.popoverPaper);
  add("MuiAutocomplete", "paper", SURFACE_STYLES.popoverPaper);
  add("MuiTooltip", "tooltip", SURFACE_STYLES.tooltip);
  return { ...base, components };
}

/**
 * Dialogs, drawers and menus are drawn outside the page, so a rule on the page can't reach them. A theme does reach them, because it
 * follows the components that open them: everything below this uses the Flight Deck look, and nothing else in the app does.
 */
export default function FlightScope({ children }: { children: ReactNode }) {
  const outer = useTheme();
  const theme = useMemo(() => flightTheme(outer), [outer]);
  return <ThemeProvider theme={theme as never}>{children}</ThemeProvider>;
}

/** A Flight Deck page, with its dialogs, drawers and menus in the Flight Deck look. */
export function withFlightScope<P extends object>(Page: ComponentType<P>): ComponentType<P> {
  const Scoped = (props: P) => <FlightScope><Page {...props} /></FlightScope>;
  Scoped.displayName = `FlightScope(${Page.displayName ?? Page.name})`;
  return Scoped;
}
