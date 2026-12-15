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

import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type {
  Leadership360CalendarSuggestions,
  Leadership360Candidate,
  Leadership360RequestLeader,
  Leadership360RequestResults,
} from "../api/leadership360RequestTypes";
import type { ParCycle } from "../api/types";

const person = (name: string, alreadyAsked = false): Leadership360Candidate => ({
  workEmail: `${name.split(" ")[0].toLowerCase()}@example.com`,
  employeeName: name,
  jobRole: "Lead",
  alreadyAsked,
});

const leader = (name: string, extra: Partial<Leadership360RequestLeader> = {}): Leadership360RequestLeader => ({
  workEmail: `${name.split(" ")[0].toLowerCase()}@example.com`,
  employeeName: name,
  jobRole: "Director",
  managerName: "Jordan Lee",
  parLeadEmail: "jordan@example.com",
  groups: [],
  directReports: [person(`Report of ${name.split(" ")[0]}`)],
  directReportsInGroups: false,
  ...extra,
});

// Twelve leaders: two rounds of ten.
const leaders: Leadership360RequestLeader[] = [
  leader("Amara Wickrama", {
    groups: [{ title: "Senior leadership", people: [person("Elena Costa"), person("Isabel Duarte", true)] }],
    directReports: [person("Samuel Ortiz", true), person("Grace Kim")],
  }),
  ...["Ben", "Cal", "Dev", "Kenji", "Lucas", "Mia", "Noah", "Omar", "Priya", "Ravi", "Sue"].map((first) =>
    leader(`${first} Test`),
  ),
];

type CalendarState = { data?: Leadership360CalendarSuggestions; isFetching: boolean; isError: boolean; refetch: () => void };
const refetchKenji = vi.fn();
let calendarFor: (email: string) => CalendarState;
const loaded = (people: Leadership360Candidate[]): CalendarState => ({
  data: { meetingsSince: "2026-07-01", people },
  isFetching: false,
  isError: false,
  refetch: vi.fn(),
});

const mutate = vi.fn();
// What the backend lists now: a test can change it, as a reload after a send would.
let listed: Leadership360RequestLeader[] = leaders;
vi.mock("../api/useParAdmin", () => ({
  useLeadership360RequestList: () => ({ data: { leaders: listed }, isLoading: false, isError: false, isSuccess: true }),
  useLeadership360CalendarSuggestions: (_cycleId: number, emails: string[]) => emails.map((e) => calendarFor(e)),
}));
vi.mock("../api/useParMutations", () => ({
  useSendLeadership360Requests: () => ({ mutate, isPending: false, isError: false }),
}));
vi.mock("../api/usePar360", () => ({
  useParticipants: () => ({
    data: [
      { workEmail: "nora@example.com", employeeName: "Nora Lindqvist" },
      { workEmail: "jordan@example.com", employeeName: "Jordan Lee" },
      { workEmail: "tara@example.com", employeeName: "Tara Quinn" },
      { workEmail: "pat@example.com", employeeName: "Pat Admin" },
    ],
    isLoading: false,
    isError: false,
  }),
}));
vi.mock("../api/useEmployeeThumbnails", () => ({ useEmployeeThumbnails: () => () => undefined }));
const showSuccess = vi.fn();
vi.mock("@context/notifications/NotificationsContext", () => ({
  useNotifications: () => ({ showSuccess, showError: vi.fn() }),
}));

const { default: ParLeadership360RequestDialog } = await import("./ParLeadership360RequestDialog");

const cycle = { parCycleId: 7 } as ParCycle;
const section = (title: RegExp) => screen.getByRole("region", { name: title });

describe("ParLeadership360RequestDialog", () => {
  beforeEach(() => {
    mutate.mockReset();
    showSuccess.mockReset();
    listed = leaders;
    calendarFor = (email) =>
      email === "amara@example.com"
        ? loaded([person("Aiden Clarke"), person("Bianca Moretti", true)])
        : email === "kenji@example.com"
          ? { isFetching: false, isError: true, refetch: refetchKenji }
          : loaded([]);
  });

  it("shows ten leaders at a time, all ticked, each with their list", () => {
    render(<ParLeadership360RequestDialog open cycle={cycle} onClose={() => {}} />);
    expect(screen.getByText("Leaders 1–10 of 12")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Include Amara Wickrama" })).toBeChecked();
    expect(screen.queryByRole("checkbox", { name: "Include Ravi Test" })).not.toBeInTheDocument();

    expect(within(section(/Senior leadership/)).getByText("Senior leadership (2)")).toBeInTheDocument();
    expect(screen.queryByText(/Peer leads/)).not.toBeInTheDocument();
    expect(screen.getByText("Report to Amara")).toBeInTheDocument();
    expect(within(section(/Calendar suggestions/)).getByText("Bianca Moretti")).toBeInTheDocument();
    // Isabel, Samuel and Bianca were asked already: listed, marked, not removable.
    expect(screen.getAllByText("Already asked")).toHaveLength(3);
    expect(screen.queryByRole("button", { name: "Remove Isabel Duarte" })).not.toBeInTheDocument();
    // Amara: Elena, Grace, Aiden; the nine others: one direct report each.
    expect(screen.getByText("12 requests for 10 leaders")).toBeInTheDocument();
  });

  it("hides the people already asked on Not yet asked", async () => {
    const user = userEvent.setup();
    render(<ParLeadership360RequestDialog open cycle={cycle} onClose={() => {}} />);
    await user.click(screen.getByRole("button", { name: "Not yet asked" }));
    expect(within(section(/Senior leadership/)).getByText("Senior leadership (1)")).toBeInTheDocument();
    expect(screen.queryByText("Already asked")).not.toBeInTheDocument();
    expect(within(section(/Direct reports/)).getByText("Grace Kim")).toBeInTheDocument();
    expect(within(section(/Direct reports/)).queryByText("Samuel Ortiz")).not.toBeInTheDocument();
  });

  it("sends the ticked leaders' lists, without the people removed", async () => {
    const user = userEvent.setup();
    render(<ParLeadership360RequestDialog open cycle={cycle} onClose={() => {}} />);
    await user.click(screen.getByRole("button", { name: "Remove Elena Costa" }));
    await user.click(screen.getByRole("checkbox", { name: "Include Ben Test" }));
    // Unticking a leader opens them, and says they're left out.
    expect(screen.getByText("Not included in this send")).toBeInTheDocument();
    expect(screen.getByText("10 requests for 9 leaders")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Send Requests" }));
    const sent = mutate.mock.calls[0][0] as { leaderEmail: string; reviewerEmails: string[] }[];
    expect(sent.map((l) => l.leaderEmail)).not.toContain("ben@example.com");
    expect(sent[0]).toEqual({
      leaderEmail: "amara@example.com",
      reviewerEmails: ["grace@example.com", "aiden@example.com"],
    });
  });

  it("lists everyone who can be added as soon as Search people is clicked, the PAR admin asking included", async () => {
    const user = userEvent.setup();
    render(<ParLeadership360RequestDialog open cycle={cycle} onClose={() => {}} />);
    await user.click(screen.getByRole("combobox", { name: "Search people" }));
    expect(screen.getByRole("option", { name: /Nora Lindqvist/ })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Tara Quinn/ })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Jordan Lee/ })).not.toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Pat Admin/ })).toBeInTheDocument();
    expect(screen.queryByText("No colleagues found")).not.toBeInTheDocument();
  });

  it("adds someone found in Search people, never the leader's PAR lead", async () => {
    const user = userEvent.setup();
    render(<ParLeadership360RequestDialog open cycle={cycle} onClose={() => {}} />);
    await user.type(screen.getByRole("combobox", { name: "Search people" }), "Jordan");
    expect(screen.getByText("No colleagues found")).toBeInTheDocument();
    await user.clear(screen.getByRole("combobox", { name: "Search people" }));
    await user.type(screen.getByRole("combobox", { name: "Search people" }), "Nora");
    await user.click(screen.getByRole("option", { name: /Nora Lindqvist/ }));
    expect(within(section(/Added/)).getByText("Nora Lindqvist")).toBeInTheDocument();
    expect(screen.getByText("13 requests for 10 leaders")).toBeInTheDocument();
  });

  it("says when a calendar couldn't be read, with Retry, without holding up Send", async () => {
    const user = userEvent.setup();
    render(<ParLeadership360RequestDialog open cycle={cycle} onClose={() => {}} />);
    expect(screen.getByRole("img", { name: "Couldn't load calendar suggestions" })).toBeInTheDocument();
    await user.click(screen.getByText("Kenji Test"));
    expect(screen.getByText("Couldn't load calendar suggestions.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(refetchKenji).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Send Requests" })).toBeEnabled();
  });

  it("keeps the calendar suggestions already loaded when a reload fails, without saying it couldn't load", () => {
    calendarFor = (email) =>
      email === "amara@example.com"
        ? { ...loaded([person("Aiden Clarke")]), isError: true }
        : loaded([]);
    render(<ParLeadership360RequestDialog open cycle={cycle} onClose={() => {}} />);
    expect(within(section(/Calendar suggestions/)).getByText("Aiden Clarke")).toBeInTheDocument();
    expect(screen.queryByText("Couldn't load calendar suggestions.")).not.toBeInTheDocument();
    expect(screen.queryByRole("img", { name: "Couldn't load calendar suggestions" })).not.toBeInTheDocument();
  });

  it("offers Retry when a reload fails and the suggestions loaded were empty", () => {
    calendarFor = (email) => (email === "amara@example.com" ? { ...loaded([]), isError: true } : loaded([]));
    render(<ParLeadership360RequestDialog open cycle={cycle} onClose={() => {}} />);
    expect(screen.getByText("Couldn't load calendar suggestions.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("waits for calendars still loading before Send", () => {
    calendarFor = (email) =>
      email === "cal@example.com" ? { isFetching: true, isError: false, refetch: vi.fn() } : loaded([]);
    render(<ParLeadership360RequestDialog open cycle={cycle} onClose={() => {}} />);
    expect(screen.getByText("Loading calendar suggestions…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send Requests" })).toBeDisabled();
  });

  it("brings up the next ten once a round is sent, and stays open after the last", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    mutate.mockImplementation(
      (_leaders: unknown, options: { onSuccess: (data: Leadership360RequestResults) => void }) =>
        options.onSuccess({ results: [{ leaderEmail: "amara@example.com", requested: 3, alreadyAsked: [] }] }),
    );
    render(<ParLeadership360RequestDialog open cycle={cycle} onClose={onClose} />);
    await user.click(screen.getByRole("button", { name: "Send Requests" }));
    expect(showSuccess).toHaveBeenCalledWith("Successfully sent");
    expect(screen.getByText("Leaders 11–12 of 12")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Include Ravi Test" })).toBeChecked();

    // The last round: still open, saying it was sent, until the admin closes it.
    await user.click(screen.getByRole("button", { name: "Send Requests" }));
    expect(mutate).toHaveBeenCalledTimes(2);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText("Leaders 11–12 of 12")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Successfully sent");
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("names the leaders whose requests couldn't be made, and stays on the round", async () => {
    const user = userEvent.setup();
    mutate.mockImplementation(
      (_leaders: unknown, options: { onSuccess: (data: Leadership360RequestResults) => void }) =>
        options.onSuccess({
          results: [{ leaderEmail: "ben@example.com", requested: 0, alreadyAsked: [], error: "Has no PAR in this cycle." }],
        }),
    );
    render(<ParLeadership360RequestDialog open cycle={cycle} onClose={() => {}} />);
    await user.click(screen.getByRole("button", { name: "Send Requests" }));
    expect(screen.getByText(/Nobody was asked about Ben Test \(Has no PAR in this cycle\.\)/)).toBeInTheDocument();
    expect(screen.getByText("Leaders 1–10 of 12")).toBeInTheDocument();
  });

  it("drops a failure on the last round once a retry goes through", async () => {
    const user = userEvent.setup();
    const ok = { results: [{ leaderEmail: "amara@example.com", requested: 3, alreadyAsked: [] }] };
    const raviFailed = {
      results: [
        { leaderEmail: "ravi@example.com", requested: 0, alreadyAsked: [], error: "Has no PAR in this cycle." },
      ],
    };
    let reply: Leadership360RequestResults = ok;
    mutate.mockImplementation(
      (_leaders: unknown, options: { onSuccess: (data: Leadership360RequestResults) => void }) =>
        options.onSuccess(reply),
    );
    render(<ParLeadership360RequestDialog open cycle={cycle} onClose={() => {}} />);
    await user.click(screen.getByRole("button", { name: "Send Requests" }));
    expect(screen.getByText("Leaders 11–12 of 12")).toBeInTheDocument();
    reply = raviFailed;
    await user.click(screen.getByRole("button", { name: "Send Requests" }));
    expect(screen.getByText(/Nobody was asked about Ravi Test/)).toBeInTheDocument();
    reply = ok;
    await user.click(screen.getByRole("button", { name: "Send Requests" }));
    expect(screen.queryByText(/Nobody was asked about/)).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Successfully sent");
  });

  // Amara's requests are made and Ben's aren't: the round stays open for a retry.
  const amaraSentBenFailed: Leadership360RequestResults = {
    results: [
      { leaderEmail: "amara@example.com", requested: 2, alreadyAsked: [] },
      { leaderEmail: "ben@example.com", requested: 0, alreadyAsked: [], error: "Has no PAR in this cycle." },
    ],
  };

  it("keeps the people removed out of a retry after part of a send failed", async () => {
    const user = userEvent.setup();
    mutate.mockImplementation(
      (_leaders: unknown, options: { onSuccess: (data: Leadership360RequestResults) => void }) =>
        options.onSuccess(amaraSentBenFailed),
    );
    render(<ParLeadership360RequestDialog open cycle={cycle} onClose={() => {}} />);
    await user.click(screen.getByRole("button", { name: "Remove Elena Costa" }));
    await user.click(screen.getByRole("button", { name: "Send Requests" }));
    expect(screen.getByText(/Nobody was asked about Ben Test/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Send Requests" }));
    const retried = mutate.mock.calls[1][0] as { leaderEmail: string; reviewerEmails: string[] }[];
    const amara = retried.find((l) => l.leaderEmail === "amara@example.com");
    expect(amara?.reviewerEmails ?? []).not.toContain("elena@example.com");
  });

  it("lists everyone else already asked about a leader under Already asked, and doesn't offer them again", async () => {
    const user = userEvent.setup();
    // Nora was added by hand and asked; Aiden was asked too, and the calendar still suggests him.
    listed = [
      { ...leaders[0], othersAsked: [person("Aiden Clarke", true), person("Nora Lindqvist", true)] },
      ...leaders.slice(1),
    ];
    calendarFor = (email) =>
      email === "amara@example.com" ? loaded([person("Aiden Clarke", true), person("Bianca Moretti", true)]) : loaded([]);
    render(<ParLeadership360RequestDialog open cycle={cycle} onClose={() => {}} />);

    const asked = section(/^Already asked/);
    expect(within(asked).getByText("Nora Lindqvist")).toBeInTheDocument();
    expect(within(asked).getByText("Already asked")).toBeInTheDocument();
    expect(within(asked).getByText("Asked about Amara before, and not in the lists above")).toBeInTheDocument();
    expect(within(asked).queryByText("Aiden Clarke")).not.toBeInTheDocument();
    expect(within(section(/Calendar suggestions/)).getByText("Aiden Clarke")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remove Nora Lindqvist" })).not.toBeInTheDocument();
    // Amara: Elena and Grace; the nine others: one direct report each. Nobody already asked is asked again.
    expect(screen.getByText("11 requests for 10 leaders")).toBeInTheDocument();

    await user.click(screen.getByRole("combobox", { name: "Search people" }));
    expect(screen.queryByRole("option", { name: /Nora Lindqvist/ })).not.toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Tara Quinn/ })).toBeInTheDocument();
  });

  it("marks someone the calendar suggests as asked when the list, read afresh, says they were asked since", async () => {
    const user = userEvent.setup();
    // Amara's calendar suggestions were read before Aiden was asked; her list, read again, has him as asked.
    listed = [{ ...leaders[0], othersAsked: [person("Aiden Clarke", true)] }, ...leaders.slice(1)];
    render(<ParLeadership360RequestDialog open cycle={cycle} onClose={() => {}} />);
    const calendarSection = section(/Calendar suggestions/);
    expect(within(calendarSection).getByText("Aiden Clarke")).toBeInTheDocument();
    expect(within(calendarSection).getAllByText("Already asked")).toHaveLength(2);
    expect(screen.queryByRole("region", { name: /^Already asked/ })).not.toBeInTheDocument();
    // Amara: Elena and Grace; the nine others: one direct report each. Aiden isn't counted.
    expect(screen.getByText("11 requests for 10 leaders")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Send Requests" }));
    const sent = mutate.mock.calls[0][0] as { leaderEmail: string; reviewerEmails: string[] }[];
    expect(sent[0]).toEqual({ leaderEmail: "amara@example.com", reviewerEmails: ["elena@example.com", "grace@example.com"] });
  });

  it("has no Already asked section for a leader with nobody else asked, or from a backend that doesn't list them", () => {
    listed = [{ ...leaders[0], othersAsked: [] }, ...leaders.slice(1)];
    render(<ParLeadership360RequestDialog open cycle={cycle} onClose={() => {}} />);
    expect(screen.queryByRole("region", { name: /^Already asked/ })).not.toBeInTheDocument();
  });

  it("shows someone added and asked under Already asked when the admin comes back to the leader", async () => {
    const user = userEvent.setup();
    mutate.mockImplementation(
      (_leaders: unknown, options: { onSuccess: (data: Leadership360RequestResults) => void }) => {
        // The send reloads the list before it reports back: Nora is now among the people asked about Amara.
        listed = [{ ...leaders[0], othersAsked: [person("Nora Lindqvist", true)] }, ...leaders.slice(1)];
        options.onSuccess({ results: [{ leaderEmail: "amara@example.com", requested: 4, alreadyAsked: [] }] });
      },
    );
    render(<ParLeadership360RequestDialog open cycle={cycle} onClose={() => {}} />);
    await user.type(screen.getByRole("combobox", { name: "Search people" }), "Nora");
    await user.click(screen.getByRole("option", { name: /Nora Lindqvist/ }));
    await user.click(screen.getByRole("button", { name: "Send Requests" }));
    expect(screen.getByText("Leaders 11–12 of 12")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Previous 10 leaders" }));
    expect(within(section(/^Already asked/)).getByText("Nora Lindqvist")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: /^Added/ })).not.toBeInTheDocument();
  });

  it("keeps someone added while a send is on its way, and drops the people it asked", async () => {
    const user = userEvent.setup();
    let pending: { onSuccess: (data: Leadership360RequestResults) => void } | undefined;
    mutate.mockImplementation((_leaders: unknown, options: { onSuccess: (data: Leadership360RequestResults) => void }) => {
      pending = options;
    });
    render(<ParLeadership360RequestDialog open cycle={cycle} onClose={() => {}} />);
    const search = () => screen.getByRole("combobox", { name: "Search people" });
    await user.type(search(), "Nora");
    await user.click(screen.getByRole("option", { name: /Nora Lindqvist/ }));
    await user.click(screen.getByRole("button", { name: "Send Requests" }));
    expect((mutate.mock.calls[0][0] as { reviewerEmails: string[] }[])[0].reviewerEmails).toContain("nora@example.com");

    await user.clear(search());
    await user.type(search(), "Tara");
    await user.click(screen.getByRole("option", { name: /Tara Quinn/ }));
    act(() => pending!.onSuccess(amaraSentBenFailed));

    expect(within(section(/Added/)).getByText("Tara Quinn")).toBeInTheDocument();
    expect(within(section(/Added/)).queryByText("Nora Lindqvist")).not.toBeInTheDocument();
  });
});
