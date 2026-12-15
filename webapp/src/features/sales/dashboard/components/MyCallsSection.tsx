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

import { Alert, Box, Link, Skeleton, Typography } from "@wso2/oxygen-ui";
import { Link as RouterLink } from "react-router";
import { isEchoBackendConfigured } from "@config/apiConfig";
import { useAsgardeoUser } from "@hooks/useAsgardeoUser";
import { useEchoCalls } from "../../echoCalls/api/useEchoCalls";
import { describeError, isForbidden } from "../../util/salesError";
import { meetingPath } from "../../util/salesPaths";
import { formatDateTime } from "../../util/salesTime";
import { OVERVIEW_LIST_LIMIT, isoDate, isoDateAfter } from "../util/overviewDeals";
import OverviewCard from "./OverviewCard";

/** The days a "this week" list covers, today included. */
const CALLS_WINDOW_DAYS = 7;
const CALLS_PATH = "/sales/meetings";
/** The Echo backend refuses a page smaller than 10 (it accepts 10 to 100); the list shows the first few. */
const CALLS_PAGE_SIZE = 10;

/**
 * The signed-in person's Echo calls from the last seven days: how many, and the latest few.
 *
 * Only calls the calendar add-on registered are listed (the Echo scope), which is the same
 * list as the Calls page, so the title says "Echo calls". Past calls only; upcoming calls need
 * the Echo backend's `when=upcoming` option. Shows nothing when the Echo backend is not
 * configured or refuses the caller.
 */
export default function MyCallsSection({ now }: { now: Date }) {
  const { ready, email } = useAsgardeoUser();
  const configured = isEchoBackendConfigured();
  const query = useEchoCalls(
    {
      page: 0,
      pageSize: CALLS_PAGE_SIZE,
      q: null,
      owners: email ? [email] : [],
      regions: [],
      types: [],
      accounts: [],
      opportunities: [],
      from: isoDateAfter(now, 1 - CALLS_WINDOW_DAYS),
      to: isoDate(now),
    },
    Boolean(email),
  );
  if (!configured || isForbidden(query.error)) return null;

  const total = query.data?.count ?? 0;
  const title = "Echo calls this week";
  const action = (
    <Link component={RouterLink} to={CALLS_PATH} variant="body2" underline="hover">
      All calls
    </Link>
  );

  if (query.error) {
    return <Alert severity="error">Your calls did not load. {describeError(query.error)}</Alert>;
  }
  // The profile is known but has no email (the claim is absent or the token could not be read):
  // there is no owner to ask for, and asking with none would list everyone's calls.
  if (ready && !email) {
    return (
      <OverviewCard title={title} action={action}>
        <Typography variant="body2" color="text.secondary">
          Your calls are not available: your profile has no email address.
        </Typography>
      </OverviewCard>
    );
  }
  if (!email || query.isLoading || !query.data) {
    return <Skeleton variant="rectangular" height={160} sx={{ borderRadius: 1.5 }} aria-label="Loading your calls" />;
  }

  return (
    <OverviewCard title={title} action={action}>
      {query.data.calls.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          No Echo calls of yours in the last {CALLS_WINDOW_DAYS} days.
        </Typography>
      ) : (
        <>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            {total === 1 ? "1 call" : `${total} calls`}, latest first.
          </Typography>
          <Box component="ul" sx={{ listStyle: "none", p: 0, m: 0, display: "flex", flexDirection: "column", gap: 1.5 }}>
            {query.data.calls.slice(0, OVERVIEW_LIST_LIMIT).map(({ meeting, context }) => (
              <Box component="li" key={meeting.meetingId}>
                <Link component={RouterLink} to={meetingPath(meeting.meetingId)} underline="hover" sx={{ fontWeight: 600 }}>
                  {meeting.title}
                </Link>
                <Typography variant="caption" color="text.secondary" component="div">
                  {formatDateTime(meeting.startTime)}
                  {context.account?.name ? ` · ${context.account.name}` : ""}
                </Typography>
              </Box>
            ))}
          </Box>
        </>
      )}
    </OverviewCard>
  );
}
