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

import { Box, CircularProgress, Typography } from "@wso2/oxygen-ui";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import type { IsacDashboard } from "../api/isacTypes";
import { useIsacDashboard } from "../api/useIsac";
import IsacShell from "../components/IsacShell";
import { isacErrorMessage } from "../lib/isacError";
import { Bar, BuyingStageChip, Empty, Section } from "./DashboardParts";
import { HEAT_COLOR, timeAgo } from "./dashboardFormat";
import FollowedAccounts from "./FollowedAccounts";
import MarketingFunnel from "./MarketingFunnel";
import TopAccounts from "./TopAccounts";

export default function IsacDashboardPage() {
  return (
    <IsacShell
      title="Marketing Intelligence Dashboard"
      wideSubtitle
      subtitle="Real-time overview of your marketing pipeline health. Track how companies move through the buying journey — from initial reach through intent signals to qualified accounts. Data aggregated from G2 Buyer Intent, LinkedIn Ads, Pardot Leads, Salesforce CRM, and Certifications."
    >
      <Dashboard />
    </IsacShell>
  );
}

function Dashboard() {
  const dashboard = useIsacDashboard();

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <MarketingFunnel />
      <FollowedAccounts />
      {dashboard.isPending ? (
        <CircularProgress size={22} />
      ) : dashboard.isError ? (
        <ErrorNotice onRetry={() => void dashboard.refetch()} retrying={dashboard.isFetching}>
          Couldn't load the dashboard. {isacErrorMessage(dashboard.error)}
        </ErrorNotice>
      ) : (
        <>
          <TopAccounts accounts={dashboard.data.top_accounts} />
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "1fr 1fr 1.2fr" }, gap: 2 }}>
            <SourceCoverage data={dashboard.data} />
            <HeatDistribution data={dashboard.data} />
            <SignalFeed data={dashboard.data} />
          </Box>
        </>
      )}
    </Box>
  );
}

function SourceCoverage({ data }: { data: IsacDashboard }) {
  const c = data.source_coverage;
  const sources = [
    { label: "G2 buyer intent", count: c.g2_companies },
    { label: "LinkedIn ads", count: c.linkedin_companies },
    { label: "Pardot leads", count: c.pardot_companies },
    { label: "Certifications", count: c.cert_companies },
  ];
  const max = Math.max(...sources.map((s) => s.count), 1);
  return (
    <Section title="Source coverage">
      {sources.map((s) => (
        <Bar key={s.label} label={s.label} value={s.count} pct={(s.count / max) * 100} color="primary.main" />
      ))}
    </Section>
  );
}

function HeatDistribution({ data }: { data: IsacDashboard }) {
  const h = data.heat_tier_counts;
  const total = h.hot + h.warm + h.cold || 1;
  return (
    <Section title="Heat distribution">
      {(["hot", "warm", "cold"] as const).map((tier) => {
        const pct = (h[tier] / total) * 100;
        return (
          <Bar
            key={tier}
            label={tier[0].toUpperCase() + tier.slice(1)}
            value={h[tier]}
            pct={pct}
            color={HEAT_COLOR[tier]}
            suffix={` (${pct.toFixed(0)}%)`}
          />
        );
      })}
    </Section>
  );
}

function SignalFeed({ data }: { data: IsacDashboard }) {
  const s = data.command_stats;
  const feed = data.signal_feed.slice(0, 5);
  return (
    <Section
      title="Signal feed"
      action={
        <Typography variant="caption" color="text.secondary">
          {s.signals_7d.toLocaleString()} this week
          {s.signals_7d_g2 > 0 && ` · G2 ${s.signals_7d_g2}`}
          {s.signals_7d_linkedin > 0 && ` · LinkedIn ${s.signals_7d_linkedin}`}
        </Typography>
      }
    >
      {feed.length === 0 ? (
        <Empty>No signals yet.</Empty>
      ) : (
        feed.map((item, i) => (
          <Box
            key={i}
            sx={{ display: "flex", alignItems: "center", gap: 1, py: 0.75, borderBottom: i < feed.length - 1 ? 1 : 0, borderColor: "divider" }}
          >
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                {item.raw_company_name || "Unknown"}
              </Typography>
              <Box sx={{ display: "flex", gap: 0.75, alignItems: "center", mt: 0.25 }}>
                {item.buying_stage && <BuyingStageChip stage={item.buying_stage} />}
                {item.wso2_product && (
                  <Typography variant="caption" color="text.secondary">
                    {item.wso2_product}
                  </Typography>
                )}
              </Box>
            </Box>
            <Typography variant="caption" color="text.secondary">
              {timeAgo(item.last_seen)}
            </Typography>
          </Box>
        ))
      )}
    </Section>
  );
}
