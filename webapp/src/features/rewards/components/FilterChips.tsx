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

import type { JSX } from "react";
import { alpha, Box, Chip } from "@wso2/oxygen-ui";

/** One choice of a {@link FilterChips} group. */
export interface FilterChipOption<T> {
  /**
   * Tells the chip apart from the others in its group, for React. It comes from what the chip stands for, never from
   * its label: labels can repeat (the backend does not keep sub-category names unique), and a key must not.
   */
  readonly key: string;
  /** What choosing it selects, handed to `onSelect` and compared with `selected`. May be undefined: "All" or "Open". */
  readonly value: T;
  readonly label: string;
  /** A count or a range shown in a small badge after the label. Zero is shown; undefined shows none. */
  readonly badge?: string | number;
}

interface FilterChipsProps<T> {
  readonly options: readonly FilterChipOption<T>[];
  /** The value that is chosen now. Its chip is pressed. */
  readonly selected: T;
  readonly onSelect: (value: T) => void;
  /** Names the group when it has no visible label. */
  readonly "aria-label"?: string;
  /** Names the group by the id of its visible label. */
  readonly "aria-labelledby"?: string;
}

/**
 * A row of toggle chips, each with an optional badge: the one filter group of My Claims, of Payments and of the
 * Activities page's sub-categories. The chosen chip is `aria-pressed`, outlined and tinted in the primary colour.
 */
export default function FilterChips<T>({
  options,
  selected,
  onSelect,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledby,
}: FilterChipsProps<T>): JSX.Element {
  return (
    <Box
      role="group"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledby}
      sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}
    >
      {options.map(({ key, value, label, badge }) => {
        const pressed = value === selected;
        return (
          <Chip
            key={key}
            variant="outlined"
            color={pressed ? "primary" : "default"}
            aria-pressed={pressed}
            onClick={() => onSelect(value)}
            label={
              <>
                {label}
                {badge !== undefined ? (
                  <>
                    {" "}
                    <Box
                      component="span"
                      sx={(theme) => ({
                        ml: 0.5,
                        px: 0.75,
                        py: 0.125,
                        borderRadius: 1,
                        border: 1,
                        borderColor: "divider",
                        bgcolor: alpha(theme.palette.primary.main, 0.1),
                        fontSize: "0.75rem",
                        fontWeight: 600,
                      })}
                    >
                      {badge}
                    </Box>
                  </>
                ) : null}
              </>
            }
            sx={(theme) => ({
              bgcolor: pressed ? alpha(theme.palette.primary.main, 0.1) : "transparent",
              // Primary on its own tint is too faint for text; the border carries the colour.
              color: "text.primary",
              fontWeight: pressed ? 600 : 400,
            })}
          />
        );
      })}
    </Box>
  );
}
