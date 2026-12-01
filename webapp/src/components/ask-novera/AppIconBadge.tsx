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

import { createElement, type ComponentType, type CSSProperties, type JSX } from "react";
import { Box } from "@wso2/oxygen-ui";
import { appMark } from "@components/app-marks/appMarkRegistry";
import { perspectiveHue } from "@config/perspectiveHues";

/**
 * An app's icon exactly as Switch app draws it (components/waffle/WaffleOverlay):
 * the app's own mark when it has one, otherwise its line icon on the app's
 * colour wash, in a rounded square. Same sources (appMark, perspectiveHue), so
 * the search's Best Match and the Switch app tile always look the same.
 */
export default function AppIconBadge({
  appKey,
  icon: Icon,
  size = 40,
}: {
  /** PerspectiveDef.key, e.g. "legal". */
  appKey: string;
  /** The app's line icon, used when it has no mark. */
  icon: ComponentType<{ size?: number; style?: CSSProperties }>;
  size?: number;
}): JSX.Element {
  const Mark = appMark(appKey);
  const tint = perspectiveHue(appKey);
  return (
    <Box
      aria-hidden
      sx={(theme) => ({
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: "30%",
        display: "grid",
        placeItems: "center",
        // As in Switch app: a mark carries its own colour, so no wash behind it.
        ...(Mark
          ? { bgcolor: "transparent" }
          : {
              bgcolor: tint?.light.bg ?? "action.hover",
              color: tint?.light.fg ?? "text.primary",
              ...theme.applyStyles("dark", {
                bgcolor: tint?.dark.bg ?? theme.palette.action.hover,
                color: tint?.dark.fg ?? theme.palette.text.primary,
              }),
            }),
      })}
    >
      {/* createElement: the mark is a module-level component looked up by key
          (appMark), not one created during render. */}
      {Mark ? createElement(Mark, { size }) : <Icon size={Math.round(size / 2)} />}
    </Box>
  );
}
