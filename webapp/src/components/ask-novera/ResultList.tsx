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

import { Box, Chip, Typography } from "@wso2/oxygen-ui";
import type { JSX, ReactNode } from "react";
import type { DirectoryEntry } from "./directoryCatalog";

/** One row list for the panel under the Best Match card: related results. */
export default function ResultList<T extends DirectoryEntry>({
  id,
  heading,
  label,
  items,
  onOpen,
  showCategory = true,
  trailing,
}: {
  /** The list's id, e.g. for a button that expands it (aria-controls). */
  id?: string;
  /** The small heading over the list; none when the section already has a title. */
  heading?: string;
  label: string;
  items: readonly T[];
  onOpen: (item: T) => void;
  /** Off for related apps: the heading already names their category. */
  showCategory?: boolean;
  /** Shown at the right end of a row, e.g. the app a feature belongs to. */
  trailing?: (item: T) => ReactNode;
}): JSX.Element {
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
      {heading ? (
        <Typography variant="overline" sx={{ color: "text.secondary", fontWeight: 600, letterSpacing: 0.5 }}>
          {heading}
        </Typography>
      ) : null}
      <Box
        component="ul"
        id={id}
        aria-label={label}
        sx={{
          listStyle: "none",
          m: 0,
          p: 0,
          border: 1,
          borderColor: "divider",
          borderRadius: 1,
          overflow: "hidden",
        }}
      >
        {items.map((item, index) => (
          <Box component="li" key={item.id} sx={{ borderTop: index === 0 ? 0 : 1, borderColor: "divider" }}>
            <Box
              component="button"
              type="button"
              onClick={() => {
                onOpen(item);
              }}
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1.5,
                width: "100%",
                px: 2,
                py: 1.25,
                border: 0,
                bgcolor: "transparent",
                color: "inherit",
                font: "inherit",
                textAlign: "left",
                cursor: "pointer",
                "&:hover, &:focus-visible": { bgcolor: "action.hover", outline: "none" },
              }}
            >
              <Box sx={{ display: "grid", placeItems: "center", flexShrink: 0, color: "primary.main" }}>
                <item.icon size={18} />
              </Box>
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                  <Typography
                    data-testid="result-title"
                    sx={{ fontSize: 13.5, fontWeight: 600, lineHeight: 1.3, color: "text.primary" }}
                  >
                    {item.title}
                  </Typography>
                  {showCategory ? (
                    <Chip
                      label={item.category}
                      size="small"
                      sx={{ height: 18, fontSize: 10.5, fontWeight: 500, borderRadius: 0.5 }}
                    />
                  ) : null}
                </Box>
                <Typography variant="body2" noWrap sx={{ fontSize: 12, color: "text.secondary", lineHeight: 1.35 }}>
                  {item.hint}
                </Typography>
              </Box>
              {trailing ? (
                <Box data-testid="result-trailing" sx={{ flexShrink: 0, ml: 1 }}>
                  {trailing(item)}
                </Box>
              ) : null}
            </Box>
          </Box>
        ))}
      </Box>
    </Box>
  );
}
