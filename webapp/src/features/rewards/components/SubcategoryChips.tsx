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
import { Box, Typography } from "@wso2/oxygen-ui";
import type { RewardsCatalogCategory } from "../api/rewardsTypes";
import { coinRange, coinsLabel } from "../util/catalogView";
import FilterChips from "./FilterChips";

interface SubcategoryChipsProps {
  /** The category whose sub-categories are offered. */
  readonly category: RewardsCatalogCategory;
  /** The id of the selected sub-category, or empty for All. */
  readonly selectedId: string;
  readonly onSelect: (id: string) => void;
}

/** "All" and one chip per sub-category with its coin range ("8–10 coins"). The selected one is pressed. */
export default function SubcategoryChips({ category, selectedId, onSelect }: SubcategoryChipsProps): JSX.Element {
  const labelId = useId();
  // Keyed by id, and All by a key no id can be: names repeat, and a sub-category may be named "All" (id "all").
  const options = [
    { key: "all", value: "", label: "All", badge: undefined },
    ...category.subcategories.map((s) => {
      const range = coinRange(s.activities);
      return { key: `sub:${s.id}`, value: s.id, label: s.name, badge: range ? coinsLabel(range) : undefined };
    }),
  ];
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
      <Typography id={labelId} component="div" variant="overline" color="text.secondary" sx={{ lineHeight: 1.5 }}>
        Sub-category in {category.name}
      </Typography>
      <FilterChips aria-labelledby={labelId} options={options} selected={selectedId} onSelect={onSelect} />
    </Box>
  );
}
