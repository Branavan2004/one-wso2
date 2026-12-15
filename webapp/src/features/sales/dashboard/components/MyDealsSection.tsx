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

import { Alert, Box, Skeleton, Stack, Typography } from "@wso2/oxygen-ui";
import { isEchoBackendConfigured, useDeals } from "../../meddpicc/api/useMeddpiccData";
import DealScore from "../../meddpicc/components/DealScore";
import { describeError, isForbidden } from "../../util/salesError";
import {
  CLOSING_SOON_DAYS,
  OVERVIEW_LIST_LIMIT,
  closingSoonDeals,
  dealsNeedingAttention,
  summariseDeals,
  type DealShow,
} from "../util/overviewDeals";
import { dealListSx, opportunitiesPath } from "../util/dealListLayout";
import { DealLine, SeeAll, Stat } from "./DealParts";
import OverviewCard from "./OverviewCard";

/**
 * The signed-in person's open deals on the Overview: four headline numbers, the deals that need
 * attention with what to do about each, and the deals closing in the next 30 days.
 *
 * Read from the same `GET /deals?mine=true&hideClosed=true` as Opportunities, so the numbers
 * match that page. Shows nothing at all when the Echo backend is not configured or refuses the
 * caller: the rest of the Overview does not depend on it, so there is no access-denied noise.
 */
export default function MyDealsSection({ now }: { now: Date }) {
  const configured = isEchoBackendConfigured();
  const query = useDeals({ search: null, owner: null, stage: null, hideClosed: true, mine: true, region: null });
  if (!configured || isForbidden(query.error)) return null;

  if (query.error) {
    return (
      <Alert severity="error">
        Your deals did not load. {describeError(query.error)}
      </Alert>
    );
  }
  if (query.isLoading || !query.data) {
    return (
      <Stack spacing={2} aria-busy="true" aria-label="Loading your deals">
        <Skeleton variant="rectangular" height={72} sx={{ borderRadius: 1.5 }} />
        <Skeleton variant="rectangular" height={160} sx={{ borderRadius: 1.5 }} />
      </Stack>
    );
  }

  const deals = query.data.items;
  const summary = summariseDeals(deals, now);
  const link = (show?: DealShow) => opportunitiesPath({ scope: "mine", show });
  const attention = dealsNeedingAttention(deals);
  const closing = closingSoonDeals(deals, now);

  return (
    <Stack spacing={2}>
      <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "1fr 1fr", md: "repeat(4, 1fr)" } }}>
        <Stat label="Open deals" value={summary.open} to={link()} />
        <Stat label="Need attention" value={summary.needingAttention} to={link("attention")} />
        <Stat label="With proposals to review" value={summary.withProposals} to={link("proposals")} />
        <Stat label={`Closing in ${CLOSING_SOON_DAYS} days`} value={summary.closingSoon} to={link("closing")} />
      </Box>

      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", lg: "1fr 1fr" } }}>
        <OverviewCard title="Needs attention" action={<SeeAll count={attention.length} to={link("attention")} />}>
          {attention.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              None of your open deals is flagged.
            </Typography>
          ) : (
            <Box component="ul" sx={dealListSx}>
              {attention.slice(0, OVERVIEW_LIST_LIMIT).map((deal) => (
                <DealLine key={deal.opportunityId} deal={deal}>
                  {(deal.flags ?? []).map((flag) => (
                    <Typography key={flag.code} variant="caption" component="div" sx={{ mt: 0.5 }}>
                      <Box component="span" sx={{ fontWeight: 700 }}>
                        {flag.title}.
                      </Box>{" "}
                      {flag.nextStep}
                    </Typography>
                  ))}
                </DealLine>
              ))}
            </Box>
          )}
        </OverviewCard>

        <OverviewCard title={`Closing in ${CLOSING_SOON_DAYS} days`} action={<SeeAll count={closing.length} to={link("closing")} />}>
          {closing.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              None of your open deals closes in the next {CLOSING_SOON_DAYS} days.
            </Typography>
          ) : (
            <Box component="ul" sx={dealListSx}>
              {closing.slice(0, OVERVIEW_LIST_LIMIT).map((deal) => (
                <DealLine key={deal.opportunityId} deal={deal}>
                  <Box sx={{ mt: 0.5 }}>
                    <DealScore score={deal.dealScore} />
                  </Box>
                </DealLine>
              ))}
            </Box>
          )}
        </OverviewCard>
      </Box>
    </Stack>
  );
}
