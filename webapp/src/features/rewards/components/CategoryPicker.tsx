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

import { useId, type JSX } from "react";
import { alpha, Box, ButtonBase, Typography } from "@wso2/oxygen-ui";
import type { RewardsCatalogCategory } from "../api/rewardsTypes";
import CategoryIcon from "./CategoryIcon";

interface CategoryPickerProps {
  readonly categories: readonly RewardsCatalogCategory[];
  /** The id of the selected category. */
  readonly selectedId: string;
  readonly onSelect: (id: string) => void;
}

/**
 * One toggle card per category: its icon beside its name, and its caption below. The selected one is pressed. The
 * icon is decoration: the card is named by its words alone.
 */
export default function CategoryPicker({ categories, selectedId, onSelect }: CategoryPickerProps): JSX.Element {
  const labelId = useId();
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
      <Typography id={labelId} component="div" variant="overline" color="text.secondary" sx={{ lineHeight: 1.5 }}>
        Category
      </Typography>
      <Box role="group" aria-labelledby={labelId} sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
        {categories.map((c) => {
          const pressed = c.id === selectedId;
          return (
            <ButtonBase
              key={c.id}
              aria-pressed={pressed}
              onClick={() => onSelect(c.id)}
              sx={(theme) => ({
                // The icon and the name on the first line, the caption under both: a grid, so no box wraps the name.
                display: "grid",
                gridTemplateColumns: "auto 1fr",
                alignItems: "center",
                // Centred in the card's height, as before the icon (a card with no caption is shorter than its box).
                alignContent: "center",
                columnGap: 0.75,
                rowGap: 0.25,
                minWidth: 150,
                minHeight: 56,
                px: 1.75,
                py: 1.25,
                borderRadius: 1.5,
                border: 1,
                borderColor: pressed ? "primary.main" : "divider",
                // A second pixel of border without moving the cards beside it.
                boxShadow: pressed ? `0 0 0 1px ${theme.palette.primary.main}` : "none",
                bgcolor: pressed ? alpha(theme.palette.primary.main, 0.1) : "background.paper",
                textAlign: "left",
                "&.Mui-focusVisible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: 2 },
                "& > svg": { color: pressed ? "primary.main" : "text.secondary" },
              })}
            >
              <CategoryIcon name={c.icon} />
              <Typography component="span" variant="subtitle2" sx={{ fontWeight: 600 }}>
                {c.name}
              </Typography>
              <Typography component="span" variant="caption" color="text.secondary" sx={{ gridColumn: "1 / -1" }}>
                {c.caption}
              </Typography>
            </ButtonBase>
          );
        })}
      </Box>
    </Box>
  );
}
