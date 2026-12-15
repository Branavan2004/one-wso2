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


import { useMemo, type ReactNode } from "react";
import { NavLink } from "react-router";
import { Box, Card, LinearProgress, Stack, Typography, useTheme } from "@wso2/oxygen-ui";
import { misPaths } from "@constants/misApps";
import { useMisGate } from "../api/useMisGate";
import { useTopLineDiscounts } from "../api/useTopLineDiscounts";
import { useTopLineSnapshots, type TopLineAccount } from "../api/useTopLineSnapshots";
import { formatCount, nounFor } from "../util/misTopLineFigures";
import { analysisSurfaceSx, summaryPalette } from "./misLookTokens";
import { formatShortCompactUsd } from "./topLineGeoSpread";
import TopLineSummaryChart from "./TopLineSummaryChart";
import { discountPeriods } from "./topLineDiscounts";
import { civilDateKey } from "./topLineDealSize";
import {
  bucketsCard,
  dealSizeCard,
  discountsCard,
  discountsPeriod,
  geoCard,
  industryCard,
  summaryDates,
  summaryPeriod,
  treemapsCard,
  type SummaryChart,
} from "./topLineSummary";

// The Summary: one card per analysis, a few template sentences reading figures the
// analysis's own tab computes, each card linking to that tab and saying which period
// it is as of. Ported from the MIS app's `Summary`. No export: the figures are on the
// tabs behind the links.

const DISCOUNTS_GATE_ID = "mis-top-line-discounts";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const pct = (value: number, digits = 0) => `${value.toFixed(digits)}%`;

const tabPath = (slug: string) => `${misPaths.topLineAnalysis}/${slug}`;

function Bold({ children }: { children: ReactNode }) {
  return (
    <Box component="strong" sx={{ fontWeight: 700 }}>
      {children}
    </Box>
  );
}

interface CardView {
  key: string;
  title: string;
  to: { pathname: string; search?: string };
  asOf: string;
  /** What could not be read, when the card shows a dash. */
  unavailable?: string[];
  loading: boolean;
  body?: ReactNode;
  chart?: SummaryChart;
}

export default function TopLineSummaryTab() {
  // Read once per mount: one reading for every card and link, so a load that straddles midnight at a quarter end cannot show two periods.
  const palette = summaryPalette(useTheme().palette.mode === "dark" ? "dark" : "light");
  const period = useMemo(() => summaryPeriod(), []);
  const dates = useMemo(() => summaryDates(period), [period]);
  const snapshotPeriods = useMemo(() => dates.map(({ key, date }) => ({ label: key, asOf: date })), [dates]);
  const yearForDiscounts = useMemo(() => discountsPeriod(discountPeriods()), []);
  const discountPeriodList = useMemo(() => (yearForDiscounts ? [yearForDiscounts] : []), [yearForDiscounts]);

  const gate = useMisGate();
  const showDiscounts = gate.canSee(DISCOUNTS_GATE_ID) && yearForDiscounts !== undefined;

  const { snapshots, isLoading: booksLoading } = useTopLineSnapshots(snapshotPeriods);
  const allSale = useTopLineDiscounts(discountPeriodList, { opportunityType: "all" }, showDiscounts);
  const firstSale = useTopLineDiscounts(discountPeriodList, { opportunityType: "First Sale" }, showDiscounts);

  const bookAt = (date: Parameters<typeof civilDateKey>[0]) => snapshots.find((snapshot) => snapshot.label === civilDateKey(date));
  const asOfBook = bookAt(period.asOf);
  const comparedBook = bookAt(period.comparedTo);
  const moesifBooks = Object.fromEntries(snapshots.map((snapshot) => [snapshot.label, snapshot.accounts]));

  const failedDates = (wanted: typeof snapshots) => wanted.filter((snapshot) => snapshot.isError).map((snapshot) => snapshot.label);
  const onlyAsOf = asOfBook ? [asOfBook] : [];
  const arrFailure = failedDates(onlyAsOf);
  const bucketsFailure = failedDates(snapshots);

  const cards: CardView[] = [];
  const arrCard = (
    key: string,
    title: string,
    slug: string,
    build: (accounts: readonly TopLineAccount[]) => { body: ReactNode; chart?: SummaryChart },
  ) => {
    const accounts = asOfBook?.accounts;
    cards.push({
      key,
      title,
      to: { pathname: tabPath(slug) },
      asOf: period.label,
      loading: !accounts && arrFailure.length === 0 && booksLoading,
      unavailable: arrFailure.length > 0 ? arrFailure : undefined,
      ...(accounts ? build(accounts) : {}),
    });
  };

  {
    const current = asOfBook?.accounts;
    const prior = comparedBook?.accounts;
    const ready = Boolean(current && prior) && bucketsFailure.length === 0;
    const card = ready && current && prior ? bucketsCard(current, prior, period, moesifBooks) : undefined;
    cards.push({
      key: "buckets",
      title: "ARR Customer Buckets",
      // Known from the clock alone, so the link is right before the data loads.
      to: { pathname: tabPath("arr-customer-buckets"), search: `?view=${period.view}` },
      asOf: period.label,
      loading: !ready && bucketsFailure.length === 0 && booksLoading,
      unavailable: bucketsFailure.length > 0 ? bucketsFailure : undefined,
      body: card && (
        <>
          {card.ge100kShare !== null && (
            <Typography variant="body2">
              <Bold>{pct(card.ge100kShare)}</Bold> of ARR is contributed from accounts ≥$100K
              {card.acvCurrent !== null && (
                <>
                  , with an average contract value of <Bold>{usd.format(card.acvCurrent)}</Bold>
                  {card.acvPrior !== null && (
                    <>
                      {" "}
                      compared to <Bold>{usd.format(card.acvPrior)}</Bold> the previous {period.noun}
                    </>
                  )}
                </>
              )}
              .
            </Typography>
          )}
          {card.newLogos !== null && (
            <Typography variant="body2">
              <Bold>{formatCount(card.newLogos)}</Bold> new {card.newLogos === 1 ? "account was" : "accounts were"} added in the {period.noun}
              {card.newAcv !== null && (
                <>
                  , at an average value of <Bold>{usd.format(card.newAcv)}</Bold>
                </>
              )}
              .
            </Typography>
          )}
          {card.churn !== null && (
            <Typography variant="body2">
              Customer churn for the {period.noun} stood at <Bold>{pct(card.churn, 1)}</Bold>.
            </Typography>
          )}
        </>
      ),
      chart: card?.chart,
    });
  }

  arrCard("deal-size", "Deal Size VS Customer Size", "deal-size-vs-customer-size", (accounts) => {
    const card = dealSizeCard(accounts);
    return {
      chart: card.chart,
      body:
        card.bigShare === null ? (
          <Typography variant="body2">No ARR data for this period.</Typography>
        ) : card.bigCustomers === 0 ? (
          <Typography variant="body2">No accounts with 5000+ employees this period.</Typography>
        ) : (
          <Typography variant="body2">
            <Bold>~{pct(card.bigShare)}</Bold> of ARR is contributed by customers with 5000+ employees ({formatCount(card.bigCustomers)} {nounFor(card.bigCustomers, "customer")}
            {card.customerShare !== null && <>, {pct(card.customerShare, 1)} of total ARR customers</>}).
          </Typography>
        ),
    };
  });

  arrCard("industry", "ARR By Industry", "arr-by-industry", (accounts) => {
    const card = industryCard(accounts);
    return {
      chart: card.chart,
      body:
        card.topShare === null || card.topIndustries.length === 0 ? (
          <Typography variant="body2">No industry data for this period.</Typography>
        ) : (
          <>
            <Typography variant="body2">
              <Bold>{pct(card.topShare)}</Bold> of our ARR is contributed by {card.topIndustries.length} industries.
            </Typography>
            <Stack spacing={0.25} sx={{ pl: 2 }}>
              {card.topIndustries.map((entry) => (
                <Typography key={entry.industry} variant="body2" color="text.secondary">
                  {entry.industry} <Bold>{pct(entry.share, 1)}</Bold>
                </Typography>
              ))}
            </Stack>
          </>
        ),
    };
  });

  arrCard("geo", "Customer Geo Spread", "customer-geo-spread", (accounts) => {
    const card = geoCard(accounts);
    return {
      chart: card.chart,
      body: (
        <Typography variant="body2">
          We operate in <Bold>{formatCount(card.countryCount)}</Bold> {nounFor(card.countryCount, "country", "countries")}, <Bold>{formatCount(card.partnerOnlyCountries)}</Bold>{" "}
          {nounFor(card.partnerOnlyCountries, "country", "countries")} driven by 100%
          partner sales (<Bold>{pct(card.partnerOnlyShare, 1)}</Bold> of ARR).
        </Typography>
      ),
    };
  });

  arrCard("treemaps", "Treemaps", "treemaps", (accounts) => {
    const card = treemapsCard(accounts);
    return {
      chart: card.chart,
      body:
        card.euShare === null && card.naShare === null ? (
          <Typography variant="body2">No EU/NA region data for this period.</Typography>
        ) : (
          <Typography variant="body2">
            {card.euShare !== null && (
              <>
                <Bold>{pct(card.euShare, 1)}</Bold> of ARR is currently from the EU region
              </>
            )}
            {card.euShare !== null && card.naShare !== null && ", while "}
            {card.naShare !== null && (
              <>
                NA contributes <Bold>{pct(card.naShare, 1)}</Bold> of ARR
              </>
            )}
            .
          </Typography>
        ),
    };
  });

  if (showDiscounts && yearForDiscounts) {
    const failed = allSale.isError || firstSale.isError;
    const ready = allSale.rows !== undefined && firstSale.rows !== undefined;
    const card = ready ? discountsCard(allSale.rows ?? [], firstSale.rows ?? [], yearForDiscounts) : undefined;
    cards.push({
      key: "discounts",
      title: "Discounts Provided",
      to: { pathname: tabPath("discounts-provided") },
      asOf: yearForDiscounts.label,
      loading: !ready && !failed,
      unavailable: failed ? [yearForDiscounts.label] : undefined,
      chart: card?.chart,
      body: card && (
        <>
          <Typography variant="body2">
            Achieved <Bold>{formatShortCompactUsd(card.netBookings)}</Bold> in net bookings
            {card.avgDiscountRate !== null && (
              <>
                {" "}
                with an average discount rate of <Bold>{pct(card.avgDiscountRate, 1)}</Bold>
              </>
            )}
            .
          </Typography>
          {card.firstSaleRate !== null && (
            <Typography variant="body2">
              First-sale discounts were <Bold>{pct(card.firstSaleRate, 1)}</Bold>
              {card.avgDiscountRate !== null && (
                <>
                  , against an overall average of <Bold>{pct(card.avgDiscountRate, 1)}</Bold>
                </>
              )}
              .
            </Typography>
          )}
        </>
      ),
    });
  }

  const loading = cards.some((card) => card.loading);

  return (
    <Stack spacing={2}>
      {loading && <LinearProgress aria-label="Loading figures" />}
      <Card sx={(theme) => ({ ...analysisSurfaceSx(theme), p: 2 })}>
        <Stack spacing={1} sx={{ mb: 2 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
            Top Line Analysis Summary
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Each card reads the most recently closed quarter (in Q1, the financial year just closed) from its own analysis below. Select a
            heading to see the full breakdown.
            {showDiscounts && " Discounts Provided reads the latest closed financial year."}
          </Typography>
        </Stack>

        <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))", xl: "repeat(3, minmax(0, 1fr))" } }}>
          {cards.map((card, index) => (
            <SummaryCard key={card.key} card={card} accent={palette[index % palette.length]} />
          ))}
        </Box>
      </Card>
    </Stack>
  );
}

function SummaryCard({ card, accent }: { card: CardView; accent: string }) {
  return (
    <Box
      component="article"
      aria-label={card.title}
      sx={{
        minWidth: 0,
        p: 2,
        border: 1,
        borderColor: "divider",
        borderRadius: 1,
        // The card answers the pointer and the keyboard together, so its heading link reads as the way in.
        "&:hover, &:focus-within": { borderColor: accent },
      }}
    >
      <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 0.5 }}>
        {/* The accent the card's bars are drawn in, so the card and its chart read as one. */}
        <Box aria-hidden sx={{ width: 10, height: 10, flex: "none", borderRadius: "50%", bgcolor: accent }} />
        <Typography
          component={NavLink}
          to={card.to}
          variant="subtitle2"
          sx={{
            fontWeight: 700,
            color: "text.primary",
            textDecorationColor: "transparent",
            textUnderlineOffset: "0.2em",
            "&:hover": { textDecorationColor: "currentColor" },
            "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: 2, borderRadius: 0.5 },
          }}
        >
          {card.title}
        </Typography>
      </Stack>
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1.5 }}>
        As of {card.asOf}
      </Typography>
      <Stack spacing={1.5}>
        {card.unavailable ? (
          <Stack spacing={0.25}>
            <Typography variant="h6" component="p" color="text.secondary" aria-label="No figure">
              –
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Data unavailable for {card.unavailable.join(", ")}.
            </Typography>
          </Stack>
        ) : (
          card.body && <Stack spacing={0.75}>{card.body}</Stack>
        )}
        {!card.unavailable && card.chart && <TopLineSummaryChart chart={card.chart} accent={accent} />}
      </Stack>
    </Box>
  );
}
