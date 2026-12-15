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
import { isCado2BackendConfigured } from "@config/apiConfig";
import { cado2Access, useCado2Me } from "../../cado2/api/useCado2Me";
import { useApprovalInbox } from "../../cado2/approvals/api/useApprovalApi";
import { cado2Paths } from "../../cado2/cado2Paths";
import { QUOTE_PAGE, useQuoteList } from "../../cado2/quotes/api/useQuoteApi";
import { quoteLabel, quoteStatusLabel } from "../../cado2/quotes/lifecycle/lifecycle";
import type { QuoteListItem } from "../../cado2/quotes/api/quoteTypes";
import { formatMoney } from "../../cado2/utils/money";
import { describeError, isForbidden } from "../../util/salesError";
import { formatSalesforceDate } from "../../meddpicc/util/meddpiccFormat";
import { OVERVIEW_LIST_LIMIT } from "../util/overviewDeals";
import { QUOTE_EXPIRY_DAYS, quotesNeedingAction, summariseQuotes } from "../util/quoteOverview";
import { dealListSx } from "../util/dealListLayout";
import { Stat } from "./DealParts";
import OverviewCard from "./OverviewCard";

const money = (currency: string | null, tcv: string) => `${formatMoney(tcv)}${currency ? ` ${currency}` : ""}`;

function QuoteLine({ quote }: { quote: QuoteListItem }) {
  return (
    <Box component="li">
      <Link component={RouterLink} to={cado2Paths.quote(quote.id)} underline="hover" sx={{ fontWeight: 600 }}>
        {quote.accountName ?? quoteLabel(quote.quoteNumber, quote.accountName, quote.opportunityName)}
      </Link>
      <Typography variant="caption" color="text.secondary" component="div">
        {quoteLabel(quote.quoteNumber, null, quote.opportunityName)} · {quoteStatusLabel(quote.status, quote.versionNumber)} ·{" "}
        {money(quote.currencyIsoCode, quote.tcv)}
        {quote.expiryDate ? ` · expires ${formatSalesforceDate(quote.expiryDate.slice(0, 10))}` : ""}
      </Typography>
    </Box>
  );
}

/** The person's own quotes: how many are drafts, in approval, returned or about to expire. */
function MyQuotesCard({ now }: { now: Date }) {
  const query = useQuoteList("mine");
  if (isForbidden(query.error)) return null;
  if (query.error) return <Alert severity="error">Your quotes did not load. {describeError(query.error)}</Alert>;
  if (query.isLoading || !query.data) return <Skeleton variant="rectangular" height={160} sx={{ borderRadius: 1.5 }} aria-label="Loading your quotes" />;

  const quotes = query.data.items;
  const summary = summariseQuotes(quotes, now);
  const needing = quotesNeedingAction(quotes, now);
  const to = cado2Paths.quotes;
  return (
    <Stack spacing={2}>
      <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "1fr 1fr", md: "repeat(4, 1fr)" } }}>
        <Stat label="Draft quotes" value={summary.drafts} to={to} />
        <Stat label="In approval" value={summary.inApproval} to={to} />
        <Stat label="Returned to you" value={summary.returned} to={to} />
        <Stat label={`Expiring in ${QUOTE_EXPIRY_DAYS} days`} value={summary.expiringSoon} to={to} />
      </Box>
      <OverviewCard
        title="Quotes that need you"
        action={
          <Link component={RouterLink} to={to} variant="body2" underline="hover">
            All quotes
          </Link>
        }
      >
        {needing.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            None of your quotes is returned or about to expire.
          </Typography>
        ) : (
          <Box component="ul" sx={dealListSx}>
            {needing.slice(0, OVERVIEW_LIST_LIMIT).map((quote) => (
              <QuoteLine key={quote.id} quote={quote} />
            ))}
          </Box>
        )}
        {query.data.total > quotes.length ? (
          <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1.5 }}>
            Counted from your latest {Math.min(quotes.length, QUOTE_PAGE)} of {query.data.total} quotes.
          </Typography>
        ) : null}
      </OverviewCard>
    </Stack>
  );
}

/** The approval steps waiting for the person, most urgent first (the order the inbox comes in). */
function WaitingApprovalsCard() {
  const query = useApprovalInbox();
  if (isForbidden(query.error)) return null;
  if (query.error) return <Alert severity="error">Your approvals did not load. {describeError(query.error)}</Alert>;
  if (query.isLoading || !query.data) return <Skeleton variant="rectangular" height={120} sx={{ borderRadius: 1.5 }} aria-label="Loading your approvals" />;

  const steps = query.data;
  const overdue = steps.filter((step) => step.slaState === "BREACHED").length;
  return (
    <OverviewCard
      title="Approvals waiting for you"
      action={
        <Link component={RouterLink} to={cado2Paths.approvals} variant="body2" underline="hover">
          My approvals
        </Link>
      }
    >
      {steps.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          Nothing is waiting for your approval.
        </Typography>
      ) : (
        <>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            {steps.length === 1 ? "1 quote" : `${steps.length} quotes`} waiting
            {overdue > 0 ? `, ${overdue} overdue` : ""}.
          </Typography>
          <Box component="ul" sx={dealListSx}>
            {steps.slice(0, OVERVIEW_LIST_LIMIT).map((step) => (
              <Box component="li" key={step.stepId}>
                <Link component={RouterLink} to={cado2Paths.quote(step.quoteId, "approvals", true)} underline="hover" sx={{ fontWeight: 600 }}>
                  {step.accountName ?? step.quoteNumber}
                </Link>
                <Typography variant="caption" color="text.secondary" component="div">
                  {step.quoteNumber} · {step.roleLabel} · {money(step.currencyIsoCode, step.tcv)}
                  {step.slaState === "BREACHED" ? " · overdue" : step.slaState === "AT_RISK" ? " · due soon" : ""}
                </Typography>
              </Box>
            ))}
          </Box>
        </>
      )}
    </OverviewCard>
  );
}

/**
 * The person's quotes and the approvals waiting for them, from the quote service (CadO2). Each
 * card appears only for someone the service gives that access to, and the section shows nothing
 * when the service is not configured, switched off or refuses the caller: the rest of the
 * Overview does not depend on it.
 */
export default function QuotesSection({ now }: { now: Date }) {
  const me = useCado2Me();
  if (!isCado2BackendConfigured() || !me.data) return null;
  const access = cado2Access(me.data);
  if (!access.canWorkOnQuotes && !access.canApprove) return null;
  return (
    <Stack spacing={2}>
      {access.canWorkOnQuotes ? <MyQuotesCard now={now} /> : null}
      {access.canApprove ? <WaitingApprovalsCard /> : null}
    </Stack>
  );
}
