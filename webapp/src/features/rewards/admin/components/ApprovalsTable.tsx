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

import type { JSX, ReactNode } from "react";
import { Link as RouterLink } from "react-router";
import { Link, TableBody, TableCell, TableHead, TableRow, Typography } from "@wso2/oxygen-ui";
import type { RewardsApprovalItem } from "@features/rewards/api/rewardsTypes";
import ActivityCell from "@features/rewards/components/ActivityCell";
import ClaimsTableCard from "@features/rewards/components/ClaimsTableCard";
import ClaimStatusChip from "@features/rewards/components/ClaimStatusChip";
import ReasonBox from "@features/rewards/components/ReasonBox";
import { formatDate } from "@features/rewards/util/civilDate";
import { asSentence, dayOf, FROM_LIST_STATE, paymentLine } from "@features/rewards/util/claimView";
import { rewardsAdminPaths, type ApprovalsTab } from "../rewardsAdminItems";
import { routedToLabel, waitingLabel } from "../util/approvalsView";
import EmployeeName from "./EmployeeName";

interface ApprovalsTableProps {
  readonly tab: ApprovalsTab;
  /** The claims to list, in the order the backend gave them. */
  readonly items: readonly RewardsApprovalItem[];
  /** The address's query without its `?`, so a claim opens with the list's filters still in place. */
  readonly search: string;
  /** True while another filter's claims are on their way and these are the last ones shown. */
  readonly busy: boolean;
}

/** What a row's cells are made from: the tab and filters its claim link keeps, and the moment waits are read at. */
interface RowContext {
  readonly tab: ApprovalsTab;
  readonly search: string;
  readonly now: Date;
}

interface Column {
  readonly header: string;
  readonly cell: (item: RewardsApprovalItem, context: RowContext) => ReactNode;
  readonly align?: "right";
  /** Keep the cell on one line; the others wrap. */
  readonly nowrap?: boolean;
  readonly bold?: boolean;
  /** Cap the cell's width, so a long activity or reason wraps instead of widening the table. */
  readonly maxWidth?: number;
}

const CLAIM: Column = {
  header: "Claim",
  nowrap: true,
  cell: ({ claimNo }, { tab, search }) => (
    <Link
      component={RouterLink}
      to={`${rewardsAdminPaths.approval(claimNo, tab)}${search ? `?${search}` : ""}`}
      state={FROM_LIST_STATE}
      sx={{ fontWeight: 600 }}
    >
      {claimNo}
    </Link>
  ),
};

const EMPLOYEE: Column = {
  header: "Employee",
  maxWidth: 260,
  cell: ({ employee }) => <EmployeeName employee={employee} />,
};

const ACTIVITY: Column = {
  header: "Activity",
  maxWidth: 300,
  cell: ({ activity, eventName }) => <ActivityCell activity={activity} eventName={eventName} />,
};

const COINS: Column = { header: "Coins", align: "right", bold: true, cell: ({ coins }) => coins };

const COMPLETED: Column = { header: "Completed", nowrap: true, cell: ({ dateCompleted }) => formatDate(dateCompleted) };
const SENT: Column = { header: "Sent", nowrap: true, cell: ({ sentAt }) => dayOf(sentAt) };
const WAITING: Column = {
  header: "Waiting",
  nowrap: true,
  cell: ({ sentAt }, { now }) => waitingLabel(sentAt, now),
};
const ROUTED_TO: Column = { header: "Routed to", maxWidth: 240, cell: ({ approver }) => routedToLabel(approver) };

/** Under an Approved chip: where the coins are, worded as the claim's drawer words it, without the wallet. */
const DECISION: Column = {
  header: "Decision",
  nowrap: true,
  cell: ({ status, decision, payment, coins }) => {
    const paymentText = paymentLine(payment, coins);
    return (
      <>
        <ClaimStatusChip status={status} />
        {decision ? (
          <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5 }}>
            {dayOf(decision.at)}
          </Typography>
        ) : null}
        {paymentText ? (
          <Typography variant="caption" color="text.secondary" component="div">
            {asSentence(paymentText)}
          </Typography>
        ) : null}
      </>
    );
  },
};

const REASON: Column = {
  header: "Reason",
  maxWidth: 320,
  cell: ({ status, decision }) =>
    status === "REJECTED" && decision?.reason ? <ReasonBox reason={decision.reason} tinted /> : null,
};

/** What each tab shows, with a name for its box and a width below which the box scrolls sideways. */
const LAYOUTS: Readonly<Record<ApprovalsTab, { label: string; minWidth: number; columns: readonly Column[] }>> = {
  mine: {
    label: "Claims waiting for you",
    minWidth: 1040,
    columns: [CLAIM, EMPLOYEE, ACTIVITY, COMPLETED, SENT, COINS, WAITING],
  },
  waiting: {
    label: "All waiting claims",
    minWidth: 1260,
    columns: [CLAIM, EMPLOYEE, ACTIVITY, COMPLETED, SENT, COINS, WAITING, ROUTED_TO],
  },
  decided: {
    label: "Claims you decided",
    minWidth: 960,
    columns: [CLAIM, EMPLOYEE, ACTIVITY, COINS, DECISION, REASON],
  },
};

/**
 * One tab's claims as a table inside a card that scrolls sideways, and that a keyboard can scroll. The claimant's
 * name and email are text in the row; the claim number opens it.
 */
export default function ApprovalsTable({ tab, items, search, busy }: ApprovalsTableProps): JSX.Element {
  const { label, minWidth, columns } = LAYOUTS[tab];
  // One moment for every row, so no two rows read the same wait differently.
  const context: RowContext = { tab, search, now: new Date() };
  return (
    <ClaimsTableCard label={label} minWidth={minWidth} busy={busy}>
      <TableHead>
        <TableRow>
          {columns.map((c) => (
            <TableCell key={c.header} align={c.align}>
              {c.header}
            </TableCell>
          ))}
        </TableRow>
      </TableHead>
      <TableBody>
        {items.map((item) => (
          <TableRow key={item.claimNo} sx={{ "& > td": { verticalAlign: "top" } }}>
            {columns.map((c) => (
              <TableCell
                key={c.header}
                align={c.align}
                sx={{
                  ...(c.nowrap && { whiteSpace: "nowrap" }),
                  ...(c.bold && { fontWeight: 700 }),
                  ...(c.maxWidth && { maxWidth: c.maxWidth }),
                }}
              >
                {c.cell(item, context)}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </ClaimsTableCard>
  );
}
