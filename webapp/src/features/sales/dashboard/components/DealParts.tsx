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
import { Box, Link, Stack, Typography } from "@wso2/oxygen-ui";
import { Link as RouterLink } from "react-router";
import StageChip from "../../meddpicc/components/StageChip";
import { formatAmount, formatSalesforceDate } from "../../meddpicc/util/meddpiccFormat";
import type { DealSummary } from "../../meddpicc/types";
import { dealPath } from "../../util/salesPaths";
import { OPPORTUNITIES_PATH } from "../util/dealListLayout";
import { OVERVIEW_LIST_LIMIT } from "../util/overviewDeals";

/** A headline number; with `to` the whole tile is a link to the records it counts. */
export function Stat({ label, value, to }: { label: string; value: number; to?: string }) {
  const link = to && value > 0 ? { component: RouterLink, to, "aria-label": `${value} ${label}` } : {};
  return (
    <Box
      {...link}
      sx={{
        border: 1,
        borderColor: "divider",
        borderRadius: "10px",
        px: 2,
        py: 1.5,
        minWidth: 0,
        color: "inherit",
        textDecoration: "none",
        display: "block",
        ...(link.to ? { cursor: "pointer", "&:hover, &:focus-visible": { borderColor: "primary.main" } } : {}),
      }}
    >
      <Typography variant="h4" component="div" sx={{ fontWeight: 700 }}>
        {value}
      </Typography>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
    </Box>
  );
}

export function DealLine({ deal, children }: { deal: DealSummary; children?: ReactNode }) {
  return (
    <Box component="li" sx={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 2 }}>
      <Box sx={{ minWidth: 0 }}>
        <Link component={RouterLink} to={dealPath(deal.opportunityId)} underline="hover" sx={{ fontWeight: 600 }}>
          {deal.accountName}
        </Link>
        <Typography variant="caption" color="text.secondary" component="div" noWrap title={deal.name}>
          {deal.name}
        </Typography>
        {children}
      </Box>
      <Stack spacing={0.5} sx={{ alignItems: "flex-end", flexShrink: 0 }}>
        <StageChip stage={deal.stage} />
        <Typography variant="caption" color="text.secondary">
          {formatAmount(deal.amount, deal.currencyIsoCode)} · {formatSalesforceDate(deal.closeDate)}
        </Typography>
      </Stack>
    </Box>
  );
}

export function SeeAll({ count, to = OPPORTUNITIES_PATH }: { count: number; to?: string }) {
  if (count <= OVERVIEW_LIST_LIMIT) return null;
  return (
    <Link component={RouterLink} to={to} variant="body2" underline="hover">
      All {count} in Opportunities
    </Link>
  );
}
