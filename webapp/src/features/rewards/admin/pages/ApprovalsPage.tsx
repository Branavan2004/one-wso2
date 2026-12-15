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

import type { JSX } from "react";
import { Link as RouterLink, Outlet, useOutlet } from "react-router";
import { Box, Button, Tab, Tabs, Typography } from "@wso2/oxygen-ui";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { useDocumentTitle } from "@hooks/useDocumentTitle";
import { useUrlViewState } from "@hooks/useUrlViewState";
import { useCatalog } from "@features/rewards/api/useCatalog";
import { useRewardsUserInfo } from "@features/rewards/api/useRewardsUserInfo";
import ListLoading from "@features/rewards/components/ListLoading";
import { messageFor } from "@features/rewards/util/rewardsError";
import { rewardsAdminAccess } from "../api/rewardsAdminAccess";
import { useApprovals } from "../api/useApprovals";
import { rewardsAdminAllows } from "../api/useRewardsAdminGate";
import ApprovalFilterBar from "../components/ApprovalFilterBar";
import ApprovalsTable from "../components/ApprovalsTable";
import TreasuryLowBanner from "../components/TreasuryLowBanner";
import { APPROVALS_TABS, rewardsAdminPaths, type ApprovalsTab } from "../rewardsAdminItems";
import { approvalFiltersCodec, resolveApprovalFilters } from "../util/approvalsView";

interface ApprovalsPageProps {
  /** Which list the page shows; the routes pass it from the address. */
  readonly tab: ApprovalsTab;
}

/** What each tab says it lists, under the tabs. */
const HELP: Readonly<Record<ApprovalsTab, string>> = {
  mine: "Claims waiting for your decision, oldest first.",
  waiting: "Every claim waiting for a decision, oldest first, and who it waits for. Step in for someone who is away.",
  decided: "Claims you approved or rejected, newest first.",
};

/** What each tab says when it has no claims to list. */
const EMPTY: Readonly<Record<ApprovalsTab, string>> = {
  mine: "Nothing is waiting for you.",
  waiting: "No claims are waiting.",
  decided: "You haven't decided any claims yet.",
};

/**
 * `/people-ops/rewards/approvals`, `…/waiting` and `…/decided`: the claims waiting for the caller's decision, every
 * waiting claim (People Operations), and the claims the caller decided, one routed tab each. My Approvals and
 * All Waiting narrow by category and activity (`?category=learning&activity=external-certification`). A claim
 * number after the tab opens that claim over the list through the outlet, so the list stays where it is.
 */
export default function ApprovalsPage({ tab }: ApprovalsPageProps): JSX.Element {
  // While a claim is open its drawer names the tab, as in My Claims.
  useDocumentTitle(useOutlet() ? undefined : "Approvals · Rewards");
  const me = useRewardsUserInfo();
  // The catalog is M1's, kept five minutes, so a tab that has no filters (Decided by Me) asks nothing new of it.
  const catalog = useCatalog();
  const { view, setView } = useUrlViewState(approvalFiltersCodec);

  const access = rewardsAdminAccess(me.data);
  const tabs = APPROVALS_TABS.filter((t) => rewardsAdminAllows(t.need, access));

  // The bar shows once the catalog is in, on the tabs that filter. What the list is asked for is what the bar
  // shows picked: while there is no bar the list is unfiltered, whatever the address says.
  const filterCatalog = tab === "decided" ? undefined : catalog.data;
  // A catalog that failed leaves no bar, and the claims load unfiltered. A refresh that failed behind a catalog
  // already held keeps the bar, so only a catalog that was never had is told.
  const filtersFailed = tab !== "decided" && !catalog.data && catalog.isError;
  const filters = filterCatalog ? resolveApprovalFilters(filterCatalog, view) : {};
  const filtered = Boolean(filters.categoryId || filters.activityId);
  const approvals = useApprovals(tab, filters);
  const data = approvals.data;
  // Decided by Me has no filters to keep, so its claims open without any.
  const search = tab === "decided" ? "" : approvalFiltersCodec.serialize(view);

  let body: JSX.Element;
  // Another filter's claims are on their way over an empty list: it says nothing of the new filter yet.
  if (approvals.isPending || (approvals.isPlaceholderData && data?.items.length === 0)) {
    body = <ListLoading label="Loading the claims" />;
  } else if (!data) {
    body = (
      <ErrorNotice onRetry={() => void approvals.refetch()} retrying={approvals.isFetching}>
        Couldn&apos;t load the claims. {messageFor(approvals.error)}
      </ErrorNotice>
    );
  } else {
    // A failed refresh or next page keeps what was loaded, and says so above it.
    const retryLoadMore = approvals.hasNextPage && approvals.isFetchNextPageError;
    body = (
      <>
        {approvals.isError ? (
          <ErrorNotice
            onRetry={() => void (retryLoadMore ? approvals.fetchNextPage() : approvals.refetch())}
            retrying={approvals.isFetching}
          >
            {retryLoadMore ? "Couldn't load more claims." : "Couldn't refresh the claims."}{" "}
            {messageFor(approvals.error)}
          </ErrorNotice>
        ) : null}
        {data.items.length === 0 ? (
          <Typography color="text.secondary" sx={{ py: 3, textAlign: "center" }}>
            {filtered ? "No waiting claims match these filters." : EMPTY[tab]}
          </Typography>
        ) : (
          <ApprovalsTable tab={tab} items={data.items} search={search} busy={approvals.isPlaceholderData} />
        )}
        {approvals.hasNextPage && !approvals.isPlaceholderData ? (
          <Button
            variant="outlined"
            onClick={() => void approvals.fetchNextPage()}
            disabled={approvals.isFetchingNextPage}
            sx={{ alignSelf: "center" }}
          >
            {approvals.isFetchingNextPage ? "Loading…" : "Load more"}
          </Button>
        ) : null}
      </>
    );
  }

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2.5 }}>
      <Box>
        <Typography variant="overline" color="text.secondary" component="p" sx={{ lineHeight: 1.5, m: 0 }}>
          Rewards
        </Typography>
        <Typography component="h1" variant="h5" sx={{ mb: 0.5, mt: 0 }}>
          Approvals
        </Typography>
      </Box>
      <TreasuryLowBanner />
      {tabs.length > 0 ? (
        <Tabs value={tabs.some((t) => t.tab === tab) ? tab : false} aria-label="Approvals">
          {tabs.map((t) => (
            <Tab
              key={t.tab}
              value={t.tab}
              label={t.label}
              component={RouterLink}
              to={rewardsAdminPaths.approvalsTab(t.tab)}
            />
          ))}
        </Tabs>
      ) : null}
      <Typography variant="body2" color="text.secondary" sx={{ maxWidth: "64ch", m: 0 }}>
        {HELP[tab]}
      </Typography>
      {filterCatalog ? <ApprovalFilterBar catalog={filterCatalog} value={filters} onChange={setView} /> : null}
      {filtersFailed ? (
        <ErrorNotice onRetry={() => void catalog.refetch()} retrying={catalog.isFetching}>
          Couldn&apos;t load the filters. {messageFor(catalog.error)}
        </ErrorNotice>
      ) : null}
      {body}
      <Outlet />
    </Box>
  );
}
