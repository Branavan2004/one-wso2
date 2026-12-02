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

import type { ReactNode } from "react";
import { Box, Chip, Link, Paper, Tooltip, Typography } from "@wso2/oxygen-ui";
import { isacCompanyUrl } from "../lib/isacLinks";
import { BUYING_STAGES, COMPANY_STAGES } from "./dashboardFormat";

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <Paper variant="outlined" sx={{ p: 2, minWidth: 0 }}>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, mb: 1.5, flexWrap: "wrap" }}>
        <Typography component="h2" variant="subtitle2">
          {title}
        </Typography>
        {action}
      </Box>
      {children}
    </Paper>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <Typography variant="body2" color="text.secondary" sx={{ py: 2, textAlign: "center" }}>
      {children}
    </Typography>
  );
}

/** A company name that opens the company in ISAC, until One hosts company pages. */
export function CompanyName({ id, name }: { id: number; name: string }) {
  const url = isacCompanyUrl(id);
  return url ? (
    <Link href={url} target="_blank" rel="noopener noreferrer" underline="hover" variant="body2" sx={{ fontWeight: 600 }}>
      {name}
    </Link>
  ) : (
    <Typography variant="body2" component="span" sx={{ fontWeight: 600 }}>
      {name}
    </Typography>
  );
}

export function CompanyStageChip({ stage }: { stage: string | null }) {
  if (!stage) return <>—</>;
  const meta = COMPANY_STAGES[stage] ?? { label: stage, action: "", color: "default" as const };
  return (
    <Tooltip title={meta.action ? `${meta.label}: ${meta.action}` : meta.label} arrow>
      <Chip size="small" variant="outlined" color={meta.color} label={meta.label} />
    </Tooltip>
  );
}

export function BuyingStageChip({ stage }: { stage?: string }) {
  if (!stage) return <>—</>;
  const meta = BUYING_STAGES[stage];
  return (
    <Tooltip title={meta?.tip ?? stage} arrow>
      <Chip size="small" variant="outlined" color={meta?.color ?? "default"} label={stage} sx={{ textTransform: "capitalize" }} />
    </Tooltip>
  );
}

export function Bar({ label, value, pct, color, suffix = "" }: {
  label: string;
  value: number;
  pct: number;
  color: string;
  suffix?: string;
}) {
  return (
    <Box sx={{ mb: 1.25 }}>
      <Box sx={{ display: "flex", justifyContent: "space-between", mb: 0.5 }}>
        <Typography variant="body2">{label}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ fontVariantNumeric: "tabular-nums" }}>
          {value.toLocaleString()}
          {suffix}
        </Typography>
      </Box>
      <Box sx={{ height: 6, borderRadius: 3, bgcolor: "action.hover", overflow: "hidden" }}>
        <Box sx={{ height: "100%", width: `${Math.min(Math.max(pct, 0), 100)}%`, borderRadius: 3, bgcolor: color }} />
      </Box>
    </Box>
  );
}
