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

import { useState } from "react";
import { Link as RouterLink, useNavigate } from "react-router";
import {
  Alert,
  Button,
  Link,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@wso2/oxygen-ui";
import { describeError } from "@api/errors";
import FilterChips from "../../components/FilterChips";
import ListPager from "../../components/ListPager";
import ListFilter from "../../components/ListFilter";
import ListSearch from "../../components/ListSearch";
import { useListSearch } from "../../components/useListSearch";
import { usePaging, useStepBackWhenEmpty } from "../../components/usePaging";
import { RequestStatusChip } from "../../components/ProcurementChips";
import { useProcurementLookups, useProcurementMe, useTeamQueue } from "../../api/useProcurement";
import { workspacePaths } from "../workspacePaths";
import type { Choice, ProcurementCategory, RequestStatus } from "../../types";

const CATEGORY_LABEL = { IT: "IT", "NON-IT": "Non-IT", EVENTS: "Marketing & Events" } as const;
const CATEGORIES: Choice[] = [
  { value: "IT", label: CATEGORY_LABEL.IT },
  { value: "NON-IT", label: CATEGORY_LABEL["NON-IT"] },
  { value: "EVENTS", label: CATEGORY_LABEL.EVENTS },
];
const ALL = "all";
const MINE = "mine";
type QueueView = typeof ALL | "approved" | "assigned" | "rejected" | typeof MINE;
const SHOWS: { value: QueueView; label: string }[] = [
  { value: ALL, label: "All" },
  { value: "approved", label: "Waiting to be assigned" },
  { value: "assigned", label: "Assigned" },
  { value: MINE, label: "Assigned to me" },
  { value: "rejected", label: "Rejected" },
];

export default function TeamQueuePage() {
  const [show, setShow] = useState<QueueView>(ALL);
  const me = useProcurementMe();
  const mine = show === MINE;
  // "Assigned to me" needs the user's email, so it waits for it and the other chips do not.
  const { text, setText, search } = useListSearch();
  const [category, setCategory] = useState("");
  const [businessUnit, setBusinessUnit] = useState("");
  const [region, setRegion] = useState("");
  const lookups = useProcurementLookups();
  const paging = usePaging(search);
  const queue = useTeamQueue(
    paging.request,
    {
      status: show === ALL ? undefined : ((mine ? "assigned" : show) as RequestStatus),
      assignee: mine ? me.data?.email : undefined,
      search,
      category: (category || undefined) as ProcurementCategory | undefined,
      businessUnit: businessUnit || undefined,
      region: region || undefined,
    },
    !mine || Boolean(me.data),
  );
  const navigate = useNavigate();
  const waitingForMe = mine && !me.data && !me.isError;
  const identityFailed = mine && !me.data && me.isError;
  // Under "Assigned to me" with no identity yet, the query may still hold the rows of "Assigned", which are not the user's.
  const rows = mine && !me.data ? undefined : queue.data?.items;
  useStepBackWhenEmpty(paging, rows?.length === 0 && !queue.isFetching);

  return (
    <>
      <FilterChips
        label="Show"
        options={SHOWS}
        value={show}
        onChange={(next) => {
          setShow(next);
          paging.reset();
        }}
      />
      <Stack direction="row" spacing={1.5} useFlexGap flexWrap="wrap" alignItems="center" sx={{ mb: 2 }}>
        <ListSearch
          inline
          value={text}
          placeholder="Reference, request, requester or assignee"
          onChange={(next) => {
            setText(next);
            paging.reset();
          }}
        />
        <ListFilter
          label="Category"
          choices={CATEGORIES}
          value={category}
          onChange={(next) => {
            setCategory(next);
            paging.reset();
          }}
        />
        <ListFilter
          label="Business unit"
          choices={lookups.data?.businessUnits ?? []}
          value={businessUnit}
          onChange={(next) => {
            setBusinessUnit(next);
            paging.reset();
          }}
        />
        <ListFilter
          label="Region"
          choices={lookups.data?.regions ?? []}
          value={region}
          onChange={(next) => {
            setRegion(next);
            paging.reset();
          }}
        />
        {(category || businessUnit || region) && (
          <Button
            size="small"
            onClick={() => {
              setCategory("");
              setBusinessUnit("");
              setRegion("");
              paging.reset();
            }}
          >
            Clear filters
          </Button>
        )}
      </Stack>
      {lookups.isError && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={() => void lookups.refetch()}>
              Retry
            </Button>
          }
        >
          The business units and regions could not be loaded. {describeError(lookups.error)}
        </Alert>
      )}
      {identityFailed && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={() => void me.refetch()}>
              Retry
            </Button>
          }
        >
          Your requests could not be found because who you are could not be read. {describeError(me.error)}
        </Alert>
      )}
      {!identityFailed && queue.isError && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={() => void queue.refetch()}>
              Retry
            </Button>
          }
        >
          {describeError(queue.error)}
        </Alert>
      )}
      {!identityFailed && (waitingForMe || (queue.isPending && !queue.isError)) && <Skeleton variant="rounded" height={200} />}
      {!identityFailed && rows && rows.length === 0 && (
        <Typography color="text.secondary">{paging.page > 0 ? "No requests on this page" : "No requests match"}</Typography>
      )}
      {!identityFailed && rows && rows.length > 0 && (
        <TableContainer sx={{ opacity: queue.isPlaceholderData ? 0.6 : 1 }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Reference</TableCell>
                <TableCell>Request</TableCell>
                <TableCell>Requester</TableCell>
                <TableCell>Category</TableCell>
                <TableCell>Priority</TableCell>
                <TableCell>Assigned to</TableCell>
                <TableCell>Status</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((r) => (
                <TableRow
                  key={r.id}
                  hover
                  sx={{ cursor: "pointer" }}
                  onClick={(e) => {
                    if (!(e.target as HTMLElement).closest("a")) navigate(workspacePaths.request(r.id));
                  }}
                >
                  <TableCell>
                    <Link component={RouterLink} to={workspacePaths.request(r.id)} underline="none" sx={{ fontWeight: 500 }}>
                      {r.reference ?? "Draft"}
                    </Link>
                  </TableCell>
                  <TableCell sx={{ overflowWrap: "anywhere" }}>{r.title}</TableCell>
                  <TableCell sx={{ overflowWrap: "anywhere" }}>{r.requester.name}</TableCell>
                  <TableCell>{CATEGORY_LABEL[r.category]}</TableCell>
                  <TableCell>{r.priority ?? "Not set"}</TableCell>
                  <TableCell sx={{ overflowWrap: "anywhere" }}>{r.assignee || "Nobody"}</TableCell>
                  <TableCell>
                    <RequestStatusChip status={r.status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      {!identityFailed && (paging.page > 0 || (rows?.length ?? 0) > 0) && (
        <ListPager
          page={paging.page}
          pageSize={paging.pageSize}
          itemCount={rows?.length ?? 0}
          hasMore={queue.data?.hasMore ?? false}
          busy={queue.isPlaceholderData}
          onPageChange={paging.goTo}
          onPageSizeChange={paging.resize}
        />
      )}
    </>
  );
}
