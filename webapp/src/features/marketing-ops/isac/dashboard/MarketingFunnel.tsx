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

import { useState } from "react";
import { Box, MenuItem, TextField, Typography } from "@wso2/oxygen-ui";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { useIsacTrends } from "../api/useIsac";
import { isacErrorMessage } from "../lib/isacError";
import { Section } from "./DashboardParts";
import { funnelFor, monthLabel } from "./dashboardFormat";
import FunnelChart, { type FunnelStage } from "./FunnelChart";

const PLACEHOLDER: FunnelStage[] = ["TOTAL REACH", "SHOWING INTENT", "QUALIFIED"].map((label) => ({
  label,
  value: null,
  sub: "Loading…",
}));

export default function MarketingFunnel() {
  const trends = useIsacTrends();
  const [picked, setPicked] = useState("");
  const months = trends.data ?? [];
  const funnel = funnelFor(months, picked);

  const monthPicker = months.length > 1 && funnel && (
    <TextField
      select
      size="small"
      label="Month"
      value={funnel.month}
      onChange={(e) => setPicked(e.target.value)}
      sx={{ minWidth: 140 }}
    >
      {[...months].reverse().map((m) => (
        <MenuItem key={m.month} value={m.month}>
          {monthLabel(m.month)}
        </MenuItem>
      ))}
    </TextField>
  );

  return (
    <Section title={`Marketing Funnel${funnel ? ` — ${monthLabel(funnel.month)}` : ""}`} action={monthPicker}>
      {trends.isError && (
        <ErrorNotice onRetry={() => void trends.refetch()} retrying={trends.isFetching} sx={{ mb: trends.data ? 1.5 : 0 }}>
          Couldn't {trends.data ? "refresh" : "load"} the funnel. {isacErrorMessage(trends.error)}
        </ErrorNotice>
      )}
      {trends.isError && !trends.data ? null : (
        <Box sx={{ overflowX: "auto", opacity: trends.isPending ? 0.6 : 1 }}>
          {funnel || trends.isPending ? (
            <Box sx={{ minWidth: 640 }}>
              <FunnelChart stages={funnel?.cards ?? PLACEHOLDER} />
            </Box>
          ) : (
            <Typography variant="body2" color="text.secondary">
              No trend data yet.
            </Typography>
          )}
        </Box>
      )}
    </Section>
  );
}
