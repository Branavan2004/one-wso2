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
import { alpha, Box, FormControl, FormHelperText, FormLabel, Radio, RadioGroup, Typography } from "@wso2/oxygen-ui";
import type { LucideIcon } from "@wso2/oxygen-ui-icons-react";
import FieldHelp from "@features/rewards/components/FieldHelp";
import {
  CATEGORY_ICONS,
  DEFAULT_CATEGORY_ICON,
  categoryIconLabel,
  type CategoryIconOption,
} from "@features/rewards/util/categoryIcons";

/** Default first, then the set in its order. */
const OPTIONS: readonly CategoryIconOption[] = [DEFAULT_CATEGORY_ICON, ...CATEGORY_ICONS];

/**
 * The radio value of Default: the default icon's own name, which the set does not hold. The form holds null for it,
 * and a move to it sends null.
 */
const DEFAULT_VALUE = DEFAULT_CATEGORY_ICON.name;

const TILE = 40;

interface CategoryIconFieldProps {
  /** The icon picked: a name of the set, or null for Default. */
  readonly value: string | null;
  readonly onChange: (icon: string | null) => void;
  /** Held while the request is in flight. */
  readonly disabled: boolean;
  /** The refusal to show under the icons, if the backend refused the icon. */
  readonly error?: string;
  /** The `ref` of the checked option's input, so a refusal can take focus to it. */
  readonly inputRef: (element: HTMLInputElement | null) => void;
}

/** An option as a tile: the icon alone, outlined, and filled with the primary tint when it is the one checked. */
function Tile({ Icon, checked }: { readonly Icon: LucideIcon; readonly checked: boolean }): JSX.Element {
  return (
    <Box
      component="span"
      sx={(theme) => ({
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: TILE,
        height: TILE,
        borderRadius: 1.5,
        border: 1,
        borderColor: checked ? "primary.main" : "divider",
        // A second pixel of border without moving the tiles beside it, as the category cards do.
        boxShadow: checked ? `0 0 0 1px ${theme.palette.primary.main}` : "none",
        bgcolor: checked ? alpha(theme.palette.primary.main, 0.1) : "transparent",
        color: checked ? "primary.main" : "text.secondary",
        // Forced colours drop the tint and the shadow and recolour the border, which would leave the checked tile
        // like the rest: its border thickens instead, inwards, so the tile stays 40px and the grid does not move.
        ...(checked ? { "@media (forced-colors: active)": { borderWidth: 3, boxSizing: "border-box" } } : {}),
      })}
    >
      <Icon size={20} aria-hidden="true" focusable="false" />
    </Box>
  );
}

/**
 * A category's Icon: a labelled radio group of small tiles, Default (the award) first and then the set. Exactly one
 * is checked; Tab reaches the checked one and the arrow keys move the choice, as in any radio group. Each option is
 * named by its label, and the label of the one checked shows beside the field's own, for the eye: the icons alone
 * can be hard to tell apart.
 */
export default function CategoryIconField({
  value,
  onChange,
  disabled,
  error,
  inputRef,
}: CategoryIconFieldProps): JSX.Element {
  const labelId = useId();
  const helpId = useId();
  const checked = value ?? DEFAULT_VALUE;
  // Full width: a shrink-wrapped field would leave the auto-fill grid below one tile wide.
  return (
    <FormControl fullWidth error={Boolean(error)} disabled={disabled}>
      <Box sx={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 2, mb: 1 }}>
        <FormLabel id={labelId}>Icon</FormLabel>
        {/* The checked option already says it to assistive tech. */}
        <Typography variant="body2" color="text.secondary" aria-hidden="true">
          {categoryIconLabel(value)}
        </Typography>
      </Box>
      <RadioGroup
        aria-labelledby={labelId}
        aria-describedby={error ? helpId : undefined}
        aria-invalid={error ? true : undefined}
        value={checked}
        onChange={(_, next) => onChange(next === DEFAULT_VALUE ? null : next)}
        sx={{ display: "grid", gridTemplateColumns: `repeat(auto-fill, ${TILE}px)`, gap: 1 }}
      >
        {OPTIONS.map(({ name, label, Icon }) => (
          <Radio
            key={name}
            value={name}
            disabled={disabled}
            disableRipple
            icon={<Tile Icon={Icon} checked={false} />}
            checkedIcon={<Tile Icon={Icon} checked />}
            slotProps={{ input: { "aria-label": label, ref: name === checked ? inputRef : undefined } }}
            sx={{
              p: 0,
              borderRadius: 1.5,
              "&.Mui-focusVisible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: 2 },
              "&.Mui-disabled": { opacity: 0.5 },
            }}
          />
        ))}
      </RadioGroup>
      {error ? (
        <FormHelperText id={helpId}>
          <FieldHelp error={error} />
        </FormHelperText>
      ) : null}
    </FormControl>
  );
}
