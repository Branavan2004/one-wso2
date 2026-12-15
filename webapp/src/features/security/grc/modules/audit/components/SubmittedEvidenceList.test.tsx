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

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import SubmittedEvidenceList from "./SubmittedEvidenceList";
import { trailQueryKey } from "@features/security/grc/modules/audit/api/useGetTrail";

const { state, authFetch } = vi.hoisted(() => ({
  state: { rounds: [] as unknown[], userId: null as string | null },
  authFetch: vi.fn(),
}));
vi.mock("@features/security/grc/modules/audit/api/useGetEvidence", () => ({
  useGetEvidence: () => ({ data: state.rounds, isLoading: false, isError: false }),
  evidenceQueryKey: (a: number, c: number) => ["audit", "evidence", a, c],
}));
vi.mock("@features/security/grc/modules/audit/hooks/useCurrentUserId", () => ({
  useCurrentUserId: () => state.userId,
}));
vi.mock("@features/security/grc/shim/useAuthApiClient", () => ({ useAuthApiClient: () => authFetch }));

const file = (id: number, name: string, createdBy: string) => ({
  id,
  fileName: name,
  fileType: null,
  fileSize: 1,
  readUrl: null,
  createdBy,
  createdByName: createdBy,
  createdAt: "2026-01-01T00:00:00Z",
});
const round = (id: number, files: ReturnType<typeof file>[] | null, extra: object = {}) => ({
  id,
  controlId: 2,
  status: "SUBMITTED",
  folderPath: null,
  files,
  createdBy: "alice",
  createdByName: "alice",
  createdAt: "2026-01-01T00:00:00Z",
  ...extra,
});

function renderList(props: Partial<React.ComponentProps<typeof SubmittedEvidenceList>> = {}) {
  const queryClient = new QueryClient();
  const invalidate = vi.spyOn(queryClient, "invalidateQueries");
  render(
    <QueryClientProvider client={queryClient}>
      <SubmittedEvidenceList auditId={1} controlId={2} canDelete {...props} />
    </QueryClientProvider>,
  );
  return { invalidate };
}

beforeEach(() => {
  state.rounds = [];
  state.userId = null;
  authFetch.mockReset();
});

describe("SubmittedEvidenceList removal permissions", () => {
  it("shows remove only on the caller's own files when a round has mixed uploaders", () => {
    state.userId = "alice";
    state.rounds = [round(10, [file(1, "mine.pdf", "alice"), file(2, "theirs.pdf", "bob")])];
    renderList();
    expect(screen.getByRole("button", { name: "Remove mine.pdf" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remove theirs.pdf" })).not.toBeInTheDocument();
  });

  it("lets canDeleteAny (ManageControls) remove other people's files", () => {
    state.userId = "carol";
    state.rounds = [round(10, [file(1, "mine.pdf", "alice"), file(2, "theirs.pdf", "bob")])];
    renderList({ canDeleteAny: true });
    expect(screen.getByRole("button", { name: "Remove mine.pdf" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove theirs.pdf" })).toBeInTheDocument();
  });

  it("hides every remove button while the user identity is unknown", () => {
    state.userId = null;
    state.rounds = [round(10, [file(1, "mine.pdf", "alice")])];
    renderList();
    expect(screen.queryByRole("button", { name: /^Remove/ })).not.toBeInTheDocument();
  });

  it("keeps null identity closed even when createdBy is empty", () => {
    state.userId = null;
    state.rounds = [round(10, [file(1, "orphan.pdf", "")])];
    renderList();
    expect(screen.queryByRole("button", { name: /^Remove/ })).not.toBeInTheDocument();
  });

  it("hides remove when canDelete is off, even for ManageControls", () => {
    state.userId = "alice";
    state.rounds = [round(10, [file(1, "mine.pdf", "alice")])];
    renderList({ canDelete: false, canDeleteAny: true });
    expect(screen.queryByRole("button", { name: /^Remove/ })).not.toBeInTheDocument();
  });

  it("rejects removal from earlier rounds, even for the owner and ManageControls", () => {
    state.userId = "alice";
    state.rounds = [
      round(20, [file(3, "new.pdf", "alice")]),
      round(10, [file(1, "old.pdf", "alice")], { status: "REJECTED" }),
    ];
    renderList({ canDeleteAny: true });
    expect(screen.getByRole("button", { name: "Remove new.pdf" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remove old.pdf" })).not.toBeInTheDocument();
  });

  it("does not make an earlier round deletable when the latest round is empty", () => {
    state.userId = "alice";
    state.rounds = [
      round(20, null),
      round(10, [file(1, "old.pdf", "alice")], { status: "REJECTED" }),
    ];
    renderList({ canDeleteAny: true });
    expect(screen.queryByRole("button", { name: "Remove old.pdf" })).not.toBeInTheDocument();
  });

  it("hides a fileless submission remove from a non-creator", () => {
    state.rounds = [round(10, null, { attestation: "No changes this period" })];
    state.userId = "bob";
    renderList();
    expect(screen.queryByRole("button", { name: "Remove submission" })).not.toBeInTheDocument();
  });

  it("shows a fileless submission's remove to its creator", () => {
    state.userId = "alice";
    state.rounds = [round(10, null, { attestation: "No changes this period" })];
    renderList();
    expect(screen.getByRole("button", { name: "Remove submission" })).toBeInTheDocument();
  });

  it("shows a fileless submission's remove to ManageControls", () => {
    state.userId = "carol";
    state.rounds = [round(10, null, { attestation: "No changes this period" })];
    renderList({ canDeleteAny: true });
    expect(screen.getByRole("button", { name: "Remove submission" })).toBeInTheDocument();
  });
});

describe("SubmittedEvidenceList removal refreshes history", () => {
  it("invalidates the trail after removing a file", async () => {
    state.userId = "alice";
    state.rounds = [round(10, [file(1, "mine.pdf", "alice")])];
    authFetch.mockResolvedValue({ ok: true, json: async () => ({ status: "EVIDENCE_PENDING" }) });
    const onStatusChange = vi.fn();
    const { invalidate } = renderList({ onStatusChange });
    await userEvent.setup().click(screen.getByRole("button", { name: "Remove mine.pdf" }));
    await waitFor(() => expect(onStatusChange).toHaveBeenCalledWith("EVIDENCE_PENDING"));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: trailQueryKey(1, 2) });
  });

  it("invalidates the trail after removing a fileless submission", async () => {
    state.userId = "alice";
    state.rounds = [round(10, null, { attestation: "No changes this period" })];
    authFetch.mockResolvedValue({ ok: true, json: async () => ({ status: "EVIDENCE_PENDING" }) });
    const onStatusChange = vi.fn();
    const { invalidate } = renderList({ onStatusChange });
    await userEvent.setup().click(screen.getByRole("button", { name: "Remove submission" }));
    await waitFor(() => expect(onStatusChange).toHaveBeenCalledWith("EVIDENCE_PENDING"));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: trailQueryKey(1, 2) });
  });
});
