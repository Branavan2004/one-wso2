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

import { useMemo, useState } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Skeleton,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from "@wso2/oxygen-ui";
import { ChevronLeftIcon, ChevronRightIcon, TriangleAlertIcon, UserPlusIcon, XIcon } from "@wso2/oxygen-ui-icons-react";
import { describeError } from "@api/errors";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { useNotifications } from "@context/notifications/NotificationsContext";
import { useLeadership360CalendarSuggestions, useLeadership360RequestList } from "../api/useParAdmin";
import { useSendLeadership360Requests } from "../api/useParMutations";
import { useParticipants } from "../api/usePar360";
import { useEmployeeThumbnails } from "../api/useEmployeeThumbnails";
import {
  LEADERS_PER_SEND,
  type Leadership360CalendarSuggestions,
  type Leadership360Candidate,
  type Leadership360RequestLeader,
} from "../api/leadership360RequestTypes";
import type { ParCycle } from "../api/types";
import ParEmptyState from "./ParEmptyState";
import ParPersonAvatar from "./ParPersonAvatar";

// PAR admins asking for Leadership 360° feedback on the leadership team, ten
// leaders at a time: the admin goes through each leader's list, removes or adds
// people, and sends; then the next ten come up. Each leader's list is the other
// members of each leadership group they're in, their direct reports and their
// first 8 calendar suggestions, plus anyone the admin adds.
// People already asked (or who gave the leader named feedback) are listed,
// marked, and never asked again. No email goes out: the people asked find the
// requests in the app.

type CalendarQuery = UseQueryResult<Leadership360CalendarSuggestions>;

interface LeaderSection {
  key: string;
  title: string;
  caption?: string;
  people: Leadership360Candidate[];
}

/** A leader's list as it stands, with the admin's removals and additions. */
interface LeaderList {
  sections: LeaderSection[];
  /** Everyone listed, once each. */
  everyone: Leadership360Candidate[];
  /** Everyone listed who hasn't been asked: who a send asks. */
  toAsk: Leadership360Candidate[];
  calendarLoading: boolean;
  calendarFailed: boolean;
}

const lower = (email: string) => email.toLowerCase();

function firstNameOf(name: string): string {
  return name.split(" ")[0] || name;
}

function buildLeaderList(
  leader: Leadership360RequestLeader,
  calendar: CalendarQuery | undefined,
  removed: string[],
  added: Leadership360Candidate[],
): LeaderList {
  const isRemoved = (p: Leadership360Candidate) => removed.includes(lower(p.workEmail));
  const firstName = firstNameOf(leader.employeeName);
  const sections: LeaderSection[] = leader.groups.map((group, i) => ({
    key: `group-${i}`,
    title: group.title,
    caption: "Other members of this leadership group",
    people: group.people.filter((p) => !isRemoved(p)),
  }));
  sections.push({
    key: "reports",
    title: "Direct reports",
    caption: `${leader.directReportsInGroups ? "Others who report" : "Report"} to ${firstName}`,
    people: leader.directReports.filter((p) => !isRemoved(p)),
  });
  // The list is read afresh each time the dialog opens, while calendar suggestions are kept for 10 minutes: someone the
  // list says was asked since is marked asked wherever they show, so they aren't counted or sent.
  const askedNow = new Set((leader.othersAsked ?? []).filter((p) => p.alreadyAsked).map((p) => lower(p.workEmail)));
  const markAsked = (p: Leadership360Candidate) =>
    !p.alreadyAsked && askedNow.has(lower(p.workEmail)) ? { ...p, alreadyAsked: true } : p;
  const addedEmails = added.map((p) => lower(p.workEmail));
  // Someone added by hand stays in Added, even when the calendar suggests them too.
  const calendarPeople = (calendar?.data?.people ?? [])
    .filter((p) => !isRemoved(p) && !addedEmails.includes(lower(p.workEmail)))
    .map(markAsked);
  sections.push({
    key: "calendar",
    title: "Calendar suggestions",
    caption: `Suggested from ${firstName}'s calendar`,
    people: calendarPeople,
  });
  if (added.length > 0) {
    sections.push({ key: "added", title: "Added", people: added.map(markAsked) });
  }
  // Everyone else already asked about the leader (someone added by hand and sent, say), unless listed above: someone
  // the calendar suggests stays there, marked.
  const shown = new Set(sections.flatMap((s) => s.people).map((p) => lower(p.workEmail)));
  const othersAsked = (leader.othersAsked ?? []).filter((p) => !shown.has(lower(p.workEmail)));
  if (othersAsked.length > 0) {
    sections.push({
      key: "asked",
      title: "Already asked",
      caption: `Asked about ${firstName} before, and not in the lists above`,
      people: othersAsked,
    });
  }
  const everyone = sections.flatMap((s) => s.people);
  return {
    sections,
    everyone,
    toAsk: everyone.filter((p) => !p.alreadyAsked),
    calendarLoading: Boolean(calendar?.isFetching && !calendar.data),
    // Only when there are no suggestions to show: a failed reload keeps the ones already loaded.
    calendarFailed: Boolean(calendar?.isError && !calendar.isFetching && !calendar.data?.people.length),
  };
}

export default function ParLeadership360RequestDialog({
  open,
  onClose,
  cycle,
}: {
  open: boolean;
  onClose: () => void;
  cycle: ParCycle;
}) {
  const list = useLeadership360RequestList(cycle.parCycleId, open);
  const leaders = useMemo(() => list.data?.leaders ?? [], [list.data]);
  const [round, setRound] = useState(0);
  const roundCount = Math.ceil(leaders.length / LEADERS_PER_SEND);
  const roundLeaders = useMemo(
    () => leaders.slice(round * LEADERS_PER_SEND, (round + 1) * LEADERS_PER_SEND),
    [leaders, round],
  );
  const [selectedEmail, setSelectedEmail] = useState<string | undefined>(undefined);
  const calendars = useLeadership360CalendarSuggestions(
    cycle.parCycleId,
    roundLeaders.map((l) => l.workEmail),
    open,
    selectedEmail ?? roundLeaders[0]?.workEmail,
  );
  const participants = useParticipants(cycle.parCycleId, open);
  const thumbnailOf = useEmployeeThumbnails(open);
  const send = useSendLeadership360Requests(cycle.parCycleId);
  const { showSuccess, showError } = useNotifications();

  // Leaders left out of their round's send (all are in by default), the people removed from and added to each
  // leader's list, by leader email.
  const [excluded, setExcluded] = useState<string[]>([]);
  const [removed, setRemoved] = useState<Record<string, string[]>>({});
  const [added, setAdded] = useState<Record<string, Leadership360Candidate[]>>({});
  const [hideAsked, setHideAsked] = useState(false);
  const [failures, setFailures] = useState<{ name: string; error: string }[]>([]);
  const [roundSent, setRoundSent] = useState(false);

  const listsByLeader = new Map(
    roundLeaders.map((leader, i) => [
      leader.workEmail,
      buildLeaderList(leader, calendars[i], removed[leader.workEmail] ?? [], added[leader.workEmail] ?? []),
    ]),
  );
  const isIncluded = (leader: Leadership360RequestLeader) => !excluded.includes(leader.workEmail);
  const picked = roundLeaders.filter(isIncluded);
  const allIncluded = roundLeaders.length > 0 && picked.length === roundLeaders.length;
  const anyLoading = picked.some((l) => listsByLeader.get(l.workEmail)?.calendarLoading);
  const toSend = picked
    .map((leader) => ({ leader, toAsk: listsByLeader.get(leader.workEmail)?.toAsk ?? [] }))
    .filter((item) => item.toAsk.length > 0);
  const requestCount = toSend.reduce((n, item) => n + item.toAsk.length, 0);

  const selected = roundLeaders.find((l) => l.workEmail === selectedEmail) ?? roundLeaders[0];
  const selectedList = selected ? listsByLeader.get(selected.workEmail) : undefined;
  const selectedCalendar = selected ? calendars[roundLeaders.indexOf(selected)] : undefined;

  const goToRound = (next: number, sent = false) => {
    setRound(next);
    setSelectedEmail(undefined);
    setRoundSent(sent);
    setFailures([]);
  };

  const toggleLeader = (leader: Leadership360RequestLeader) => {
    // Ticking or unticking a leader opens them too, so the list on the right is the one just changed.
    setSelectedEmail(leader.workEmail);
    setExcluded((prev) =>
      prev.includes(leader.workEmail) ? prev.filter((e) => e !== leader.workEmail) : [...prev, leader.workEmail],
    );
  };

  const toggleAll = () => {
    const emails = roundLeaders.map((l) => l.workEmail);
    setExcluded((prev) =>
      allIncluded ? Array.from(new Set([...prev, ...emails])) : prev.filter((e) => !emails.includes(e)),
    );
  };

  const removePerson = (leaderEmail: string, person: Leadership360Candidate) => {
    const mine = added[leaderEmail] ?? [];
    if (mine.some((p) => lower(p.workEmail) === lower(person.workEmail))) {
      setAdded((prev) => ({ ...prev, [leaderEmail]: mine.filter((p) => lower(p.workEmail) !== lower(person.workEmail)) }));
      return;
    }
    setRemoved((prev) => ({ ...prev, [leaderEmail]: [...(prev[leaderEmail] ?? []), lower(person.workEmail)] }));
  };

  // Search people: anyone in the cycle not already in the leader's list, never the leader or their PAR lead. Someone
  // removed earlier goes back where they were.
  const searchOptions = useMemo(() => {
    if (!selected || !selectedList) return [];
    const listed = new Set(selectedList.everyone.map((p) => lower(p.workEmail)));
    const excludedEmails = new Set([selected.workEmail, selected.parLeadEmail ?? ""].map(lower));
    return (participants.data ?? []).filter(
      (p) => !listed.has(lower(p.workEmail)) && !excludedEmails.has(lower(p.workEmail)),
    );
  }, [participants.data, selected, selectedList]);

  const addPerson = (workEmail: string, employeeName: string) => {
    if (!selected) return;
    const leaderEmail = selected.workEmail;
    if ((removed[leaderEmail] ?? []).includes(lower(workEmail))) {
      setRemoved((prev) => ({ ...prev, [leaderEmail]: (prev[leaderEmail] ?? []).filter((e) => e !== lower(workEmail)) }));
      return;
    }
    setAdded((prev) => ({
      ...prev,
      [leaderEmail]: [...(prev[leaderEmail] ?? []), { workEmail, employeeName, alreadyAsked: false }],
    }));
  };

  const handleSend = () => {
    if (toSend.length === 0) return;
    const batch = toSend.map((item) => ({
      leaderEmail: item.leader.workEmail,
      reviewerEmails: item.toAsk.map((p) => p.workEmail),
    }));
    send.mutate(batch, {
      onSuccess: (data) => {
        const nameOf = new Map(roundLeaders.map((l) => [lower(l.workEmail), l.employeeName]));
        const failed = data.results
          .filter((r) => r.error)
          .map((r) => ({ name: nameOf.get(lower(r.leaderEmail)) ?? r.leaderEmail, error: r.error! }));
        // People removed stay removed while the dialog is open: they weren't asked, so a later send (a retry for a
        // leader that failed) mustn't ask them. The people added and sent for a leader are asked now, so they go;
        // anyone added since, while the send was on its way, stays.
        const sentLeaders = new Set(data.results.filter((r) => !r.error).map((r) => lower(r.leaderEmail)));
        const sentTo = new Map(
          batch
            .filter((item) => sentLeaders.has(lower(item.leaderEmail)))
            .map((item) => [item.leaderEmail, new Set(item.reviewerEmails.map(lower))]),
        );
        setAdded((prev) =>
          Object.fromEntries(
            Object.entries(prev).map(([leaderEmail, people]) => {
              const asked = sentTo.get(leaderEmail);
              return [leaderEmail, asked ? people.filter((p) => !asked.has(lower(p.workEmail))) : people];
            }),
          ),
        );
        if (failed.length > 0) {
          setFailures(failed);
          return;
        }
        showSuccess("Successfully sent");
        // The dialog stays open, the last round too: leaders left out of a send can still be sent, and only the admin
        // closes it.
        if (round + 1 < roundCount) {
          goToRound(round + 1, true);
        } else {
          // A retry that went through: the failure it fixed no longer shows beside the success.
          setFailures([]);
          setRoundSent(true);
        }
      },
      onError: (err) => showError(describeError(err)),
    });
  };

  const first = round * LEADERS_PER_SEND + 1;
  const last = Math.min((round + 1) * LEADERS_PER_SEND, leaders.length);
  const summary = anyLoading
    ? "Loading calendar suggestions…"
    : requestCount > 0
      ? `${requestCount} ${requestCount === 1 ? "request" : "requests"} for ${toSend.length} ${toSend.length === 1 ? "leader" : "leaders"}`
      : "Nothing to send";

  return (
    <Dialog open={open} onClose={onClose} maxWidth="lg" fullWidth>
      <DialogTitle sx={{ pb: 2 }}>Request Leadership 360° Feedback</DialogTitle>
      <Divider />
      <DialogContent sx={{ p: 0 }}>
        {roundSent && (
          <Alert severity="success" sx={{ mx: 3, mt: 2 }} closeText="Dismiss" onClose={() => setRoundSent(false)}>
            Successfully sent
          </Alert>
        )}
        {failures.length > 0 && (
          <Alert severity="error" sx={{ mx: 3, mt: 2 }}>
            Nobody was asked about {failures.map((f) => `${f.name} (${f.error})`).join(", ")}. The others were sent.
          </Alert>
        )}
        {send.isError && (
          <Alert severity="error" sx={{ mx: 3, mt: 2 }}>
            {describeError(send.error)}
          </Alert>
        )}
        {list.isLoading && <Skeleton variant="rectangular" height={420} sx={{ m: 3, borderRadius: 2 }} />}
        {list.isError && (
          <Box sx={{ p: 3 }}>
            <ErrorNotice error={list.error} onRetry={() => list.refetch()} retrying={list.isFetching}>
              Couldn't load the leadership team.
            </ErrorNotice>
          </Box>
        )}
        {list.isSuccess && leaders.length === 0 && (
          <Box sx={{ p: 3 }}>
            <ParEmptyState text="Nobody in the leadership team has a PAR in this cycle" />
          </Box>
        )}
        {list.isSuccess && selected && selectedList && (
          <Box sx={{ display: "flex", flexDirection: { xs: "column", md: "row" }, minHeight: 0 }}>
            <Box
              sx={{
                width: { xs: "100%", md: 320 },
                flex: "none",
                borderRight: { md: 1 },
                borderBottom: { xs: 1, md: 0 },
                borderColor: "divider",
              }}
            >
              <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", px: 2, py: 1 }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                  <Checkbox
                    size="small"
                    checked={allIncluded}
                    indeterminate={picked.length > 0 && !allIncluded}
                    onChange={toggleAll}
                    slotProps={{ input: { "aria-label": "Include every leader shown" } }}
                  />
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    Leaders {first}–{last} of {leaders.length}
                  </Typography>
                </Box>
                <Box sx={{ display: "flex" }}>
                  <IconButton
                    size="small"
                    aria-label="Previous 10 leaders"
                    disabled={round === 0}
                    onClick={() => goToRound(round - 1)}
                  >
                    <ChevronLeftIcon size={16} />
                  </IconButton>
                  <IconButton
                    size="small"
                    aria-label="Next 10 leaders"
                    disabled={round + 1 >= roundCount}
                    onClick={() => goToRound(round + 1)}
                  >
                    <ChevronRightIcon size={16} />
                  </IconButton>
                </Box>
              </Box>
              <Divider />
              <Box component="ul" sx={{ listStyle: "none", m: 0, p: 1, maxHeight: { md: "60vh" }, overflowY: "auto" }}>
                {roundLeaders.map((leader) => {
                  const leaderList = listsByLeader.get(leader.workEmail)!;
                  const current = leader.workEmail === selected.workEmail;
                  const included = isIncluded(leader);
                  const count = leaderList.calendarLoading
                    ? "Loading…"
                    : leaderList.toAsk.length > 0
                      ? `${leaderList.toAsk.length} to ask`
                      : leaderList.everyone.length > 0
                        ? "All already asked"
                        : "No one to ask";
                  return (
                    <Box
                      component="li"
                      key={leader.workEmail}
                      sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: 1,
                        pr: 1.5,
                        borderRadius: 2,
                        bgcolor: current ? "action.selected" : "transparent",
                      }}
                    >
                      <Checkbox
                        size="small"
                        checked={included}
                        onChange={() => toggleLeader(leader)}
                        slotProps={{ input: { "aria-label": `Include ${leader.employeeName}` } }}
                      />
                      <Box
                        component="button"
                        type="button"
                        onClick={() => setSelectedEmail(leader.workEmail)}
                        aria-current={current ? "true" : undefined}
                        sx={{
                          flex: 1,
                          minWidth: 0,
                          textAlign: "left",
                          border: 0,
                          bgcolor: "transparent",
                          p: 0,
                          py: 1,
                          font: "inherit",
                          color: "inherit",
                          cursor: "pointer",
                          opacity: included ? 1 : 0.5,
                        }}
                      >
                        <Typography variant="body2" noWrap sx={{ fontWeight: current ? 600 : 500 }}>
                          {leader.employeeName}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" noWrap component="div">
                          {leader.jobRole}
                        </Typography>
                      </Box>
                      {leaderList.calendarFailed && (
                        <Tooltip title="Couldn't load calendar suggestions" arrow>
                          <Box
                            component="span"
                            role="img"
                            aria-label="Couldn't load calendar suggestions"
                            sx={{ display: "flex", color: "warning.main" }}
                          >
                            <TriangleAlertIcon size={14} />
                          </Box>
                        </Tooltip>
                      )}
                      <Typography
                        variant="caption"
                        sx={{
                          flex: "none",
                          color: leaderList.toAsk.length > 0 && included ? "text.primary" : "text.secondary",
                          opacity: included ? 1 : 0.5,
                        }}
                      >
                        {count}
                      </Typography>
                    </Box>
                  );
                })}
              </Box>
            </Box>

            <Box sx={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, px: 3, py: 2 }}>
                <ParPersonAvatar
                  src={selected.employeeThumbnail ?? thumbnailOf(selected.workEmail)}
                  sx={{ width: 40, height: 40 }}
                >
                  {selected.employeeName.charAt(0).toUpperCase()}
                </ParPersonAvatar>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                    {selected.employeeName}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {[selected.jobRole, selected.managerName ? `Reports to ${selected.managerName}` : undefined]
                      .filter(Boolean)
                      .join(" · ")}
                  </Typography>
                </Box>
              </Box>
              {!isIncluded(selected) && (
                <Box
                  role="status"
                  sx={{ mx: 3, mb: 1.5, px: 1.75, py: 1.25, borderRadius: 2, border: 1, borderColor: "divider", bgcolor: "action.hover" }}
                >
                  <Typography variant="body2" color="text.secondary">
                    Not included in this send
                  </Typography>
                </Box>
              )}
              <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1.5, px: 3, pb: 1.5 }}>
                <Autocomplete
                  size="small"
                  sx={{ flex: "1 1 280px", minWidth: 0 }}
                  options={searchOptions}
                  value={null}
                  blurOnSelect
                  clearOnBlur
                  getOptionLabel={(o) => o.employeeName}
                  isOptionEqualToValue={(a, b) => a.workEmail === b.workEmail}
                  // Like the 360° request search: everyone on click, narrowed as the admin types.
                  filterOptions={(opts, { inputValue }) => {
                    const q = inputValue.trim().toLowerCase();
                    if (!q) return opts;
                    return opts.filter(
                      (o) => o.employeeName.toLowerCase().includes(q) || o.workEmail.toLowerCase().includes(q),
                    );
                  }}
                  onChange={(_e, option) => option && addPerson(option.workEmail, option.employeeName)}
                  loading={participants.isLoading}
                  loadingText="Loading colleagues…"
                  noOptionsText={participants.isError ? "Couldn't load colleagues" : "No colleagues found"}
                  renderOption={(props, option) => {
                    const { key, ...rest } = props as typeof props & { key: string };
                    return (
                      <li key={key} {...rest}>
                        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                          <ParPersonAvatar src={thumbnailOf(option.workEmail)} sx={{ width: 24, height: 24, fontSize: 12 }}>
                            {option.employeeName.charAt(0).toUpperCase()}
                          </ParPersonAvatar>
                          {option.employeeName}
                          <Typography component="span" variant="body2" color="text.secondary">
                            {option.workEmail}
                          </Typography>
                        </Box>
                      </li>
                    );
                  }}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      placeholder="Search people"
                      slotProps={{
                        htmlInput: { ...params.inputProps, "aria-label": "Search people" },
                        input: {
                          ...params.InputProps,
                          startAdornment: (
                            <Box sx={{ display: "flex", color: "text.secondary", mr: 0.5 }}>
                              <UserPlusIcon size={16} />
                            </Box>
                          ),
                        },
                      }}
                    />
                  )}
                />
                <ToggleButtonGroup
                  exclusive
                  size="small"
                  value={hideAsked ? "notAsked" : "all"}
                  onChange={(_e, next: "all" | "notAsked" | null) => next && setHideAsked(next === "notAsked")}
                  aria-label="Show"
                >
                  <ToggleButton value="all" sx={{ textTransform: "none", px: 2 }}>
                    All
                  </ToggleButton>
                  <ToggleButton value="notAsked" sx={{ textTransform: "none", px: 2 }}>
                    Not yet asked
                  </ToggleButton>
                </ToggleButtonGroup>
              </Box>
              {/* Keyed by leader, so opening another starts at the top of their list. */}
              <Box
                key={selected.workEmail}
                sx={{
                  px: 3,
                  pb: 2,
                  display: "flex",
                  flexDirection: "column",
                  gap: 2.5,
                  maxHeight: { md: "52vh" },
                  overflowY: "auto",
                  opacity: isIncluded(selected) ? 1 : 0.5,
                }}
              >
                {selectedList.sections.map((section) => {
                  const people = hideAsked ? section.people.filter((p) => !p.alreadyAsked) : section.people;
                  const calendarSection = section.key === "calendar";
                  return (
                    <Box component="section" key={section.key} aria-label={section.title}>
                      <Box sx={{ display: "flex", alignItems: "baseline", gap: 1, mb: 0.5, flexWrap: "wrap" }}>
                        <Typography variant="subtitle2" component="h3" sx={{ fontWeight: 600 }}>
                          {section.title} ({calendarSection && selectedList.calendarLoading ? "…" : people.length})
                        </Typography>
                        {section.caption && (
                          <Typography variant="caption" color="text.secondary">
                            {section.caption}
                          </Typography>
                        )}
                      </Box>
                      <Box
                        component="ul"
                        sx={{ listStyle: "none", m: 0, p: 0, border: 1, borderColor: "divider", borderRadius: 2 }}
                      >
                        {calendarSection && selectedList.calendarLoading && (
                          <Box component="li" sx={{ p: 1.5 }}>
                            <Typography variant="body2" color="text.secondary">
                              Loading calendar suggestions…
                            </Typography>
                          </Box>
                        )}
                        {calendarSection && selectedList.calendarFailed && (
                          <Box
                            component="li"
                            sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1.5, pl: 1.5, pr: 1, py: 0.75 }}
                          >
                            <Typography variant="body2" color="text.secondary">
                              Couldn't load calendar suggestions.
                            </Typography>
                            <Button size="small" onClick={() => void selectedCalendar?.refetch()}>
                              Retry
                            </Button>
                          </Box>
                        )}
                        {people.map((person, i) => (
                          <Box
                            component="li"
                            key={person.workEmail}
                            sx={{
                              display: "flex",
                              alignItems: "center",
                              gap: 1.5,
                              py: 1,
                              pl: 1.5,
                              pr: 1,
                              borderTop: i === 0 ? 0 : 1,
                              borderColor: "divider",
                            }}
                          >
                            <ParPersonAvatar
                              src={person.employeeThumbnail ?? thumbnailOf(person.workEmail)}
                              sx={{ width: 32, height: 32, fontSize: 13 }}
                            >
                              {person.employeeName.charAt(0).toUpperCase()}
                            </ParPersonAvatar>
                            <Box sx={{ flex: 1, minWidth: 0 }}>
                              <Typography variant="body2" sx={{ fontWeight: 500 }}>
                                {person.employeeName}
                              </Typography>
                              <Typography variant="caption" color="text.secondary" noWrap component="div">
                                {[person.jobRole, person.workEmail].filter(Boolean).join(" · ")}
                              </Typography>
                            </Box>
                            {person.alreadyAsked ? (
                              <Chip size="small" variant="outlined" label="Already asked" sx={{ mr: 0.5 }} />
                            ) : (
                              <IconButton
                                size="small"
                                aria-label={`Remove ${person.employeeName}`}
                                onClick={() => removePerson(selected.workEmail, person)}
                              >
                                <XIcon size={16} />
                              </IconButton>
                            )}
                          </Box>
                        ))}
                        {people.length === 0 &&
                          !(calendarSection && (selectedList.calendarLoading || selectedList.calendarFailed)) && (
                            <Box component="li" sx={{ p: 1.5 }}>
                              <Typography variant="body2" color="text.secondary">
                                No one in this list.
                              </Typography>
                            </Box>
                          )}
                      </Box>
                    </Box>
                  );
                })}
              </Box>
            </Box>
          </Box>
        )}
      </DialogContent>
      <Divider />
      <DialogActions sx={{ px: 3, py: 1.5, justifyContent: "space-between", flexWrap: "wrap", gap: 1 }}>
        <Typography variant="body2" color="text.secondary">
          {list.isSuccess && leaders.length > 0 ? summary : ""}
        </Typography>
        <Box sx={{ display: "flex", gap: 1 }}>
          <Button onClick={onClose}>Close</Button>
          <Button
            variant="contained"
            disabled={!list.isSuccess || anyLoading || requestCount === 0 || send.isPending}
            onClick={handleSend}
          >
            {send.isPending ? "Sending…" : "Send Requests"}
          </Button>
        </Box>
      </DialogActions>
    </Dialog>
  );
}
