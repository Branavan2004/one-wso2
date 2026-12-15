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
import { Box, MenuItem, TextField } from "@wso2/oxygen-ui";
import type { RewardsCatalog } from "@features/rewards/api/rewardsTypes";
import { activitiesIn, claimableCategories } from "@features/rewards/util/catalogView";
import type { ApprovalFilters } from "../api/useApprovals";

interface ApprovalFilterBarProps {
  /** The catalog the options come from. */
  readonly catalog: RewardsCatalog;
  /** The filters in force, already resolved against the catalog: what is shown picked is what the list is asked for. */
  readonly value: ApprovalFilters;
  readonly onChange: (filters: ApprovalFilters) => void;
}

/** Both selects keep their label above their text, so "All categories" reads beside it rather than in its place. */
const SELECT_SLOTS = { inputLabel: { shrink: true }, select: { displayEmpty: true } } as const;

/**
 * Category and Activity, for My Approvals and All Waiting. Only what a claim can be for is offered (automatic
 * activities left out), and Activity lists the picked category's activities, or every claimable one while no
 * category is picked. Picking a category drops an activity that is not in it.
 */
export default function ApprovalFilterBar({ catalog, value, onChange }: ApprovalFilterBarProps): JSX.Element {
  const categories = claimableCategories(catalog);
  const category = categories.find((c) => c.id === value.categoryId);
  const activities = activitiesIn(category ? [category] : categories);

  const pickCategory = (id: string) => {
    const next = categories.find((c) => c.id === id);
    const stays = activitiesIn(next ? [next] : categories).some((a) => a.id === value.activityId);
    onChange({
      ...(next && { categoryId: next.id }),
      ...(stays && value.activityId && { activityId: value.activityId }),
    });
  };
  const pickActivity = (id: string) =>
    onChange({ ...(value.categoryId && { categoryId: value.categoryId }), ...(id && { activityId: id }) });

  return (
    <Box role="group" aria-label="Filter claims" sx={{ display: "flex", flexWrap: "wrap", gap: 1.5 }}>
      <TextField
        select
        size="small"
        label="Category"
        value={category?.id ?? ""}
        onChange={(e) => pickCategory(e.target.value)}
        slotProps={SELECT_SLOTS}
        sx={{ minWidth: 220 }}
      >
        <MenuItem value="">All categories</MenuItem>
        {categories.map((c) => (
          <MenuItem key={c.id} value={c.id}>
            {c.name}
          </MenuItem>
        ))}
      </TextField>
      <TextField
        select
        size="small"
        label="Activity"
        value={activities.some((a) => a.id === value.activityId) ? value.activityId : ""}
        onChange={(e) => pickActivity(e.target.value)}
        slotProps={SELECT_SLOTS}
        sx={{ minWidth: 220, maxWidth: "100%" }}
      >
        <MenuItem value="">All activities</MenuItem>
        {activities.map((a) => (
          <MenuItem key={a.id} value={a.id}>
            {a.name}
          </MenuItem>
        ))}
      </TextField>
    </Box>
  );
}
