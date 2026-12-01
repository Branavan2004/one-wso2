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

import { Box, ButtonBase, Skeleton, Tooltip, Typography } from "@wso2/oxygen-ui";
import { ChevronRight } from "@wso2/oxygen-ui-icons-react";
import { Fragment } from "react";
import type { IsacFunnelStage } from "../api/isacTypes";
import { STAGE_ORDER, stageMeta, stagePaletteColor } from "./leadStages";

// The lead funnel: one card per stage with its count. Picking a card filters the
// list to that stage; picking it again clears the filter.
export default function LeadFunnel({
  stages,
  loading,
  selected,
  onSelect,
}: {
  stages: IsacFunnelStage[] | undefined;
  loading: boolean;
  selected: string;
  onSelect: (stage: string) => void;
}) {
  const ordered = STAGE_ORDER.map((s) => stages?.find((f) => f.stage === s)).filter(
    (f): f is IsacFunnelStage => Boolean(f),
  );
  const total = ordered.reduce((sum, f) => sum + f.count, 0);

  return (
    <Box sx={{ mb: 2 }}>
      <Box sx={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", mb: 1 }}>
        <Typography component="h2" variant="subtitle2">
          Lead funnel
        </Typography>
        {!loading && (
          <Typography variant="caption" color="text.secondary" sx={{ fontVariantNumeric: "tabular-nums" }}>
            {total.toLocaleString()} leads
          </Typography>
        )}
      </Box>
      {/* Scrolls sideways on a narrow screen rather than squeezing six cards. */}
      <Box sx={{ display: "flex", alignItems: "stretch", gap: 0.5, overflowX: "auto", pb: 0.5 }}>
        {loading && !stages
          ? STAGE_ORDER.map((s) => (
              <Skeleton key={s} variant="rounded" height={72} sx={{ flex: "1 0 110px" }} />
            ))
          : ordered.map((f, i) => {
              const meta = stageMeta(f.stage);
              const isSelected = selected === f.stage;
              const accent = stagePaletteColor(meta.color);
              return (
                <Fragment key={f.stage}>
                  {i > 0 && (
                    <Box sx={{ display: "flex", alignItems: "center", color: "text.disabled" }}>
                      <ChevronRight size={14} aria-hidden />
                    </Box>
                  )}
                  <Tooltip title={meta.tip} arrow>
                    <ButtonBase
                      onClick={() => onSelect(f.stage)}
                      aria-pressed={isSelected}
                      aria-label={`${meta.label}: ${f.count.toLocaleString()} leads`}
                      sx={{
                        flex: "1 0 110px",
                        flexDirection: "column",
                        py: 1.25,
                        px: 1,
                        borderRadius: 1.5,
                        border: 1.5,
                        borderStyle: "solid",
                        borderColor: isSelected ? accent : "divider",
                        bgcolor: "background.paper",
                        transition: "border-color 0.15s",
                        "&:hover": { borderColor: accent },
                      }}
                    >
                      <Typography
                        variant="h6"
                        sx={{
                          lineHeight: 1,
                          fontVariantNumeric: "tabular-nums",
                          color: isSelected ? accent : "text.primary",
                        }}
                      >
                        {f.count.toLocaleString()}
                      </Typography>
                      <Typography variant="caption" sx={{ fontWeight: 600, mt: 0.5 }} noWrap>
                        {meta.label}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" noWrap>
                        {meta.action}
                      </Typography>
                    </ButtonBase>
                  </Tooltip>
                </Fragment>
              );
            })}
      </Box>
    </Box>
  );
}
