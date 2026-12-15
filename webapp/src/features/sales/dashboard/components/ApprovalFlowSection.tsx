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

import { Alert, Box, Link, Skeleton, Stack, Typography } from "@wso2/oxygen-ui";
import { Link as RouterLink } from "react-router";
import { cado2Paths } from "../../cado2/cado2Paths";
import { useApprovalOperations } from "../../cado2/insights/api/useInsights";
import { describeError, isForbidden } from "../../util/salesError";
import { useApprovalFlowAccess } from "../util/useApprovalFlowAccess";
import { Stat } from "./DealParts";
import OverviewCard from "./OverviewCard";

function ApprovalFlowCard({ region }: { region: string }) {
  const query = useApprovalOperations(region);
  if (isForbidden(query.error)) return null;
  if (query.error) return <Alert severity="error">Quote approvals did not load. {describeError(query.error)}</Alert>;
  if (query.isLoading || !query.data) return <Skeleton variant="rectangular" height={120} sx={{ borderRadius: 1.5 }} aria-label="Loading quote approvals" />;

  const ops = query.data;
  // Approval operations reads the region from its address, so a region view opens that region.
  const to = cado2Paths.insights("operations", region ? new URLSearchParams({ region }).toString() : "");
  const where = region ? `in ${region}` : "everywhere";
  return (
    <OverviewCard
      title={region ? `Quote approvals in ${region}` : "Quote approvals"}
      action={
        <Link component={RouterLink} to={to} variant="body2" underline="hover">
          Approval operations
        </Link>
      }
    >
      <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "1fr 1fr", md: "repeat(4, 1fr)" } }}>
        <Stat label="Quotes in approval" value={ops.inApproval} to={to} />
        <Stat label="Overdue steps" value={ops.overdueSteps} to={to} />
        <Stat label="Steps due soon" value={ops.dueSoonSteps} to={to} />
        <Stat label="Submitted in 24 hours" value={ops.submittedLastDay} to={to} />
      </Box>
      <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1.5 }}>
        {ops.oldest
          ? `The longest wait ${where} is ${ops.oldest.days} ${ops.oldest.days === 1 ? "day" : "days"}, on ${ops.oldest.quoteNumber ?? "a draft"}${ops.oldest.accountName ? ` (${ops.oldest.accountName})` : ""}.`
          : `No quote is waiting for approval ${where}.`}
      </Typography>
    </OverviewCard>
  );
}

/**
 * Where quote approvals stand across a region, or everywhere with no region: how many quotes
 * wait, how many steps are overdue or due soon, and the longest wait. Read from the quote
 * service's approval operations. Shows nothing for someone who cannot see Insights, or when the
 * service is not configured or switched off.
 */
export default function ApprovalFlowSection({ region = "" }: { region?: string }) {
  if (!useApprovalFlowAccess()) return null;
  return (
    <Stack>
      <ApprovalFlowCard region={region} />
    </Stack>
  );
}
