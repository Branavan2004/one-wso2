/*
 * Copyright (c) 2026 WSO2 LLC. (https://www.wso2.com).
 *
 * WSO2 LLC. licenses this file to you under the Apache License,
 * Version 2.0 (the "License"); you may not use this file except
 * in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied.  See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

import type { ReactNode } from "react";
import { Navigate, NavLink, Route, Routes, useLocation } from "react-router";
import { Box, CircularProgress, Tab, Tabs } from "@wso2/oxygen-ui";
import { useDocumentTitle } from "@hooks/useDocumentTitle";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { misPaths } from "@constants/misApps";
import { useMisAppConfigs } from "../api/useMisAppConfigs";
import { useMisGate } from "../api/useMisGate";
import MisShell from "../components/MisShell";
import TopLineBuckets from "../components/TopLineBuckets";
import TopLineDealSizeTab from "../components/TopLineDealSizeTab";
import TopLineDiscountsTab from "../components/TopLineDiscountsTab";
import TopLineGeoSpreadTab from "../components/TopLineGeoSpreadTab";
import TopLineIndustry from "../components/TopLineIndustry";
import TopLineSummaryTab from "../components/TopLineSummaryTab";
import TopLineTreemaps from "../components/TopLineTreemaps";
import { MIS_TOP_LINE_DISCOUNTS_TAB, MIS_TOP_LINE_TABS, type MisTopLineTab } from "../util/misTopLineTabs";

const TITLE = "Top Line Analysis";

const tabPath = (slug: string) => `${misPaths.topLineAnalysis}/${slug}`;

const PANELS: Record<(typeof MIS_TOP_LINE_TABS)[number]["slug"], ReactNode> = {
  summary: <TopLineSummaryTab />,
  "arr-customer-buckets": <TopLineBuckets />,
  "deal-size-vs-customer-size": <TopLineDealSizeTab />,
  "customer-geo-spread": <TopLineGeoSpreadTab />,
  "arr-by-industry": <TopLineIndustry />,
  treemaps: <TopLineTreemaps />,
};

export default function MisTopLineAnalysisPage() {
  useDocumentTitle(TITLE);

  return (
    <MisShell gateId="mis-top-line" title={TITLE}>
      <TopLineTabs />
    </MisShell>
  );
}

const DISCOUNTS_GATE_ID = "mis-top-line-discounts";

function TopLineTabs() {
  const { pathname } = useLocation();
  const gate = useMisGate();
  const configs = useMisAppConfigs();

  const tabs: readonly MisTopLineTab[] = gate.canSee(DISCOUNTS_GATE_ID)
    ? [...MIS_TOP_LINE_TABS, MIS_TOP_LINE_DISCOUNTS_TAB]
    : MIS_TOP_LINE_TABS;
  const active = tabs.find(({ slug }) => pathname.startsWith(tabPath(slug)));

  return (
    <Box sx={{ minWidth: 0 }}>
      <Box component="nav" aria-label="Top Line Analysis views" sx={{ borderBottom: 1, borderColor: "divider", mb: 2 }}>
        <Tabs value={active ? tabPath(active.slug) : false} variant="scrollable" scrollButtons="auto">
          {tabs.map(({ slug, label }) => (
            <Tab key={slug} value={tabPath(slug)} label={label} component={NavLink} to={tabPath(slug)} />
          ))}
        </Tabs>
      </Box>
      <Routes>
        {MIS_TOP_LINE_TABS.map(({ slug }) => (
          <Route key={slug} path={`${slug}/*`} element={PANELS[slug]} />
        ))}
        <Route
          path={`${MIS_TOP_LINE_DISCOUNTS_TAB.slug}/*`}
          element={
            <DiscountsRoute
              allowed={gate.canSee(DISCOUNTS_GATE_ID)}
              resolving={gate.isResolving || configs.isLoading}
              failure={gate.isError ? { message: gate.errorMessage, retry: gate.retry } : configs.isError ? { message: configs.errorMessage, retry: configs.retry } : undefined}
            />
          }
        />
        <Route path="*" element={<Navigate to={tabPath(MIS_TOP_LINE_TABS[0].slug)} replace />} />
      </Routes>
    </Box>
  );
}

/**
 * The route of a tab that may not exist. It goes to Summary only once the privileges
 * and the service's settings have answered and said it is off: before then "off" is
 * only the absence of an answer, and a redirect would send away someone about to be
 * let in. A failed answer is not an answer either, so it says so with a retry.
 */
function DiscountsRoute({
  allowed,
  resolving,
  failure,
}: {
  allowed: boolean;
  resolving: boolean;
  failure?: { message?: string; retry: () => void };
}) {
  if (allowed) return <TopLineDiscountsTab />;
  if (resolving) return <CircularProgress aria-label="Checking access to Discounts Provided" />;
  if (failure) {
    return (
      <ErrorNotice onRetry={failure.retry}>
        Couldn&apos;t check whether Discounts Provided is available. {failure.message}
      </ErrorNotice>
    );
  }
  return <Navigate to={tabPath(MIS_TOP_LINE_TABS[0].slug)} replace />;
}
