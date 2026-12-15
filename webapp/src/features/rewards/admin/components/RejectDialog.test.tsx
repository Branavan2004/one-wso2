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
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { RewardsApprovalClaim } from "@features/rewards/api/rewardsTypes";
import { approvalClaim } from "@features/rewards/testing/fixtures";

const http = vi.hoisted(() => ({ authedPost: vi.fn() }));
const token = vi.hoisted(() => ({ get: vi.fn<() => Promise<string>>() }));

vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => token.get }));
vi.mock("@hooks/useAsgardeoSub", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@hooks/useAsgardeoSub")>()),
  useAsgardeoSub: () => ({ state: { status: "ready", sub: "nimal" }, retry: vi.fn() }),
}));
vi.mock("@config/previewFeatures", () => ({ isPreviewEnabled: () => true }));
vi.mock("@config/apiConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@config/apiConfig")>()),
  isRewardsBackendConfigured: () => true,
}));
vi.mock("@api/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@api/http")>()),
  authedPost: http.authedPost,
}));

import { HttpError } from "@api/http";
import { rewardsServiceUrls } from "@config/apiConfig";
import { MAX_REASON, REASON_REQUIRED_COPY, REASON_TOO_LONG_COPY } from "../util/decisionRules";
import RejectDialog from "./RejectDialog";

const claim = approvalClaim({ claimNo: "RW-0012", version: 3 });
const rejected: RewardsApprovalClaim = {
  ...claim,
  status: "REJECTED",
  canDecide: false,
  decision: { outcome: "REJECTED", reason: "Not job-related", byName: "Nimal Perera", at: "2027-02-06T12:00:00Z" },
};

const failure = (status: number, message: string, errorCode?: string) =>
  new HttpError(rewardsServiceUrls.approvalRejection("RW-0012"), status, JSON.stringify({ message, errorCode }));

/** Holds the answer to the next rejection until the returned function is called. */
function holdNextRejection(): () => void {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  http.authedPost.mockImplementationOnce(async () => {
    await gate;
    return rejected;
  });
  return release;
}

function renderDialog(shown: RewardsApprovalClaim = claim) {
  const calls: string[] = [];
  const onClose = vi.fn(() => calls.push("close"));
  const onRejected = vi.fn(() => calls.push("rejected"));
  const onConflict = vi.fn((message: string) => calls.push(`conflict: ${message}`));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <RejectDialog claim={shown} onClose={onClose} onRejected={onRejected} onConflict={onConflict} />
    </QueryClientProvider>,
  );
  return { user: userEvent.setup(), onClose, onRejected, onConflict, calls, client, ...view };
}

const dialog = () => screen.getByRole("dialog", { name: "Reject RW-0012?" });
const field = () => within(dialog()).getByRole("textbox", { name: /^Reason/ });
const rejectButton = () => within(dialog()).getByRole("button", { name: /^Reject/ });
const cancelButton = () => within(dialog()).getByRole("button", { name: "Cancel" });
/** What a click on the scrim around the dialog lands on. */
const outsideOfDialog = (): Element => {
  const containers = document.querySelectorAll(".MuiDialog-container");
  return containers[containers.length - 1];
};

beforeEach(() => {
  token.get.mockReset().mockResolvedValue("token");
  http.authedPost.mockReset().mockResolvedValue(rejected);
});

afterEach(() => {
  cleanup();
});

describe("RejectDialog", () => {
  describe("the question", () => {
    it("is named for the claim", () => {
      renderDialog();
      expect(screen.getByRole("heading", { level: 2, name: "Reject RW-0012?" })).toBeInTheDocument();
    });

    it("says who sees the reason, and that a rejection is final", () => {
      renderDialog();
      expect(dialog()).toHaveTextContent(
        "Sam Shopper sees your reason and can send a new claim. Rejections are final: this can't be undone here.",
      );
      expect(dialog()).toHaveTextContent("Rejections are final");
    });

    it("names a claimant with no name by their email", () => {
      renderDialog({ ...claim, employee: { name: null, email: "sam.shopper@example.com" } });
      expect(dialog()).toHaveTextContent("sam.shopper@example.com sees your reason and can send a new claim.");
    });

    it("has a required, multi-line Reason field, and Cancel and Reject buttons", () => {
      renderDialog();
      expect(field().tagName).toBe("TEXTAREA");
      expect(field()).toBeRequired();
      expect(cancelButton()).toBeEnabled();
      expect(rejectButton()).toBeEnabled();
      expect(rejectButton()).toHaveTextContent("Reject");
    });

    it("sends nothing on its own", () => {
      renderDialog();
      expect(http.authedPost).not.toHaveBeenCalled();
    });

    it("counts the characters of the reason against the limit", async () => {
      const { user } = renderDialog();
      expect(screen.getByText(`0 / ${MAX_REASON}`)).toBeInTheDocument();
      await user.type(field(), "Not job-related");
      expect(screen.getByText("15 / 500")).toBeInTheDocument();
    });

    it("does not count the blanks around the reason", async () => {
      const { user } = renderDialog();
      await user.type(field(), "  Not job-related  ");
      expect(screen.getByText("15 / 500")).toBeInTheDocument();
    });

    it("closes with Cancel, without sending anything", async () => {
      const { user, onClose, onRejected, onConflict } = renderDialog();
      await user.type(field(), "Not job-related");
      await user.click(cancelButton());
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onRejected).not.toHaveBeenCalled();
      expect(onConflict).not.toHaveBeenCalled();
      expect(http.authedPost).not.toHaveBeenCalled();
    });

    it("closes with Escape", async () => {
      const { user, onClose } = renderDialog();
      await user.keyboard("{Escape}");
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("closes with a click outside", async () => {
      const { user, onClose } = renderDialog();
      await user.click(outsideOfDialog());
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(http.authedPost).not.toHaveBeenCalled();
    });
  });

  describe("the reason", () => {
    it("is asked for when the field is blank, and nothing is sent", async () => {
      const { user, onClose } = renderDialog();
      await user.click(rejectButton());
      expect(screen.getByText(REASON_REQUIRED_COPY)).toBeInTheDocument();
      expect(field()).toBeInvalid();
      expect(http.authedPost).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
    });

    it("is asked for when the field holds only blanks", async () => {
      const { user } = renderDialog();
      await user.type(field(), "   ");
      await user.click(rejectButton());
      expect(screen.getByText(REASON_REQUIRED_COPY)).toBeInTheDocument();
      expect(http.authedPost).not.toHaveBeenCalled();
    });

    it("moves focus to the field when it is refused, so the copy is read", async () => {
      const { user } = renderDialog();
      await user.click(rejectButton());
      expect(field()).toHaveFocus();
    });

    it("is refused over 500 characters, and nothing is sent", async () => {
      const { user } = renderDialog();
      await user.click(field());
      await user.paste("a".repeat(MAX_REASON + 1));
      expect(screen.getByText("501 / 500")).toBeInTheDocument();
      await user.click(rejectButton());
      expect(screen.getByText(REASON_TOO_LONG_COPY)).toBeInTheDocument();
      expect(http.authedPost).not.toHaveBeenCalled();
    });

    it("sends 500 characters", async () => {
      const { user } = renderDialog();
      await user.click(field());
      await user.paste("😀".repeat(MAX_REASON));
      expect(screen.getByText("500 / 500")).toBeInTheDocument();
      await user.click(rejectButton());
      await waitFor(() => expect(http.authedPost).toHaveBeenCalledTimes(1));
    });

    it("follows what is typed once it has been refused", async () => {
      const { user } = renderDialog();
      await user.click(rejectButton());
      expect(screen.getByText(REASON_REQUIRED_COPY)).toBeInTheDocument();
      await user.type(field(), "Not job-related");
      expect(screen.queryByText(REASON_REQUIRED_COPY)).not.toBeInTheDocument();
      expect(field()).toBeValid();
    });
  });

  describe("rejecting", () => {
    it("sends the claim's version and the trimmed reason, then tells the drawer and closes", async () => {
      const { user, onClose, onRejected, onConflict, calls } = renderDialog();
      await user.type(field(), "  Not job-related \n");
      await user.click(rejectButton());

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(http.authedPost).toHaveBeenCalledTimes(1);
      expect(http.authedPost).toHaveBeenCalledWith(rewardsServiceUrls.approvalRejection("RW-0012"), "token", {
        version: 3,
        reason: "Not job-related",
      });
      expect(onRejected).toHaveBeenCalledTimes(1);
      expect(onConflict).not.toHaveBeenCalled();
      expect(calls).toEqual(["rejected", "close"]);
    });

    it("shows Rejecting… and disables both buttons while the request is in flight", async () => {
      const release = holdNextRejection();
      const { user, onClose } = renderDialog();
      await user.type(field(), "Not job-related");
      await user.click(rejectButton());

      const pending = await within(dialog()).findByRole("button", { name: "Rejecting…" });
      expect(pending).toBeDisabled();
      expect(cancelButton()).toBeDisabled();
      expect(onClose).not.toHaveBeenCalled();

      release();
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    it("ignores Escape while the request is in flight", async () => {
      const release = holdNextRejection();
      const { user, onClose } = renderDialog();
      await user.type(field(), "Not job-related");
      await user.click(rejectButton());
      await within(dialog()).findByRole("button", { name: "Rejecting…" });

      await user.keyboard("{Escape}");
      expect(onClose).not.toHaveBeenCalled();
      expect(dialog()).toBeInTheDocument();

      release();
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    it("ignores a click outside while the request is in flight", async () => {
      const release = holdNextRejection();
      const { user, onClose } = renderDialog();
      await user.type(field(), "Not job-related");
      await user.click(rejectButton());
      await within(dialog()).findByRole("button", { name: "Rejecting…" });

      await user.click(outsideOfDialog());
      expect(onClose).not.toHaveBeenCalled();
      expect(dialog()).toBeInTheDocument();

      release();
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    it("sends one request when Reject is pressed twice before the dialog has drawn the first press", async () => {
      const release = holdNextRejection();
      const { user, onClose, onRejected } = renderDialog();
      await user.type(field(), "Not job-related");
      const button = rejectButton();
      // Both presses read the same render, in which nothing is pending yet.
      act(() => {
        fireEvent.click(button);
        fireEvent.click(button);
      });
      await within(dialog()).findByRole("button", { name: "Rejecting…" });
      expect(http.authedPost).toHaveBeenCalledTimes(1);

      release();
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(http.authedPost).toHaveBeenCalledTimes(1);
      expect(onRejected).toHaveBeenCalledTimes(1);
    });

    it("keeps the dialog when a click outside follows Reject before the dialog has drawn the press", async () => {
      const release = holdNextRejection();
      const { user, onClose, onRejected } = renderDialog();
      await user.type(field(), "Not job-related");
      const outside = outsideOfDialog();
      act(() => {
        fireEvent.click(rejectButton());
        fireEvent.mouseDown(outside);
        fireEvent.click(outside);
      });
      await within(dialog()).findByRole("button", { name: "Rejecting…" });
      expect(onClose).not.toHaveBeenCalled();

      release();
      await waitFor(() => expect(onRejected).toHaveBeenCalledTimes(1));
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("keeps the reason typed through a failed request", async () => {
      http.authedPost.mockReset().mockRejectedValue(failure(503, "Rewards is busy."));
      const { user } = renderDialog();
      await user.type(field(), "Not job-related");
      await user.click(rejectButton());
      await within(dialog()).findByText("Rewards is busy.");
      expect(field()).toHaveValue("Not job-related");
    });
  });

  describe("a reason the backend refuses", () => {
    it("shows reason_too_long on the field, in the form's words, and stays open", async () => {
      http.authedPost.mockReset().mockRejectedValue(failure(400, "Reasons are limited in length.", "reason_too_long"));
      const { user, onClose, onConflict } = renderDialog();
      await user.type(field(), "Not job-related");
      await user.click(rejectButton());

      expect(await within(dialog()).findByText(REASON_TOO_LONG_COPY)).toBeInTheDocument();
      expect(field()).toBeInvalid();
      expect(dialog()).not.toHaveTextContent("Reasons are limited in length.");
      expect(within(dialog()).queryByRole("alert")).not.toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();
      expect(onConflict).not.toHaveBeenCalled();
      expect(rejectButton()).toBeEnabled();
    });

    it("shows reason_required on the field, in the form's words", async () => {
      http.authedPost
        .mockReset()
        .mockRejectedValue(failure(400, "Add a reason for rejecting this claim.", "reason_required"));
      const { user } = renderDialog();
      await user.type(field(), "Not job-related");
      await user.click(rejectButton());

      expect(await within(dialog()).findByText(REASON_REQUIRED_COPY)).toBeInTheDocument();
      expect(dialog()).not.toHaveTextContent("Add a reason for rejecting this claim.");
    });

    it("moves focus to the field, and clears the refusal once the reason is edited", async () => {
      http.authedPost.mockReset().mockRejectedValue(failure(400, "Too long.", "reason_too_long"));
      const { user } = renderDialog();
      await user.type(field(), "Not job-related");
      await user.click(rejectButton());
      await within(dialog()).findByText(REASON_TOO_LONG_COPY);
      await waitFor(() => expect(field()).toHaveFocus());

      await user.type(field(), "!");
      expect(screen.queryByText(REASON_TOO_LONG_COPY)).not.toBeInTheDocument();
      expect(field()).toBeValid();
    });
  });

  describe("a claim that is not what the approver opened", () => {
    it("second decision shows who decided first", async () => {
      http.authedPost
        .mockReset()
        .mockRejectedValue(failure(409, "This claim was already approved by Nimal Perera.", "already_decided"));
      const { user, onClose, onRejected, onConflict, calls } = renderDialog();
      await user.type(field(), "Not job-related");
      await user.click(rejectButton());

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(onConflict).toHaveBeenCalledTimes(1);
      expect(onConflict).toHaveBeenCalledWith("This claim was already approved by Nimal Perera.");
      expect(onRejected).not.toHaveBeenCalled();
      expect(calls).toEqual(["conflict: This claim was already approved by Nimal Perera.", "close"]);
    });

    it("hands the drawer the server's words for a claim the employee withdrew first", async () => {
      http.authedPost
        .mockReset()
        .mockRejectedValue(failure(409, "The employee withdrew this claim.", "claim_withdrawn"));
      const { user, onClose, onConflict } = renderDialog();
      await user.type(field(), "Not job-related");
      await user.click(rejectButton());

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(onConflict).toHaveBeenCalledWith("The employee withdrew this claim.");
    });

    it("hands the drawer an approver's wording of a stale version, not M1's", async () => {
      http.authedPost.mockReset().mockRejectedValue(failure(409, "Server words.", "state_conflict"));
      const { user, onClose, onConflict } = renderDialog();
      await user.type(field(), "Not job-related");
      await user.click(rejectButton());

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(onConflict).toHaveBeenCalledWith("This claim changed since you opened it. Reload it and try again.");
    });

    it("treats a 404 the same: the claim is no longer the reader's, so the dialog goes", async () => {
      http.authedPost.mockReset().mockRejectedValue(failure(404, "The requested resource was not found!"));
      const { user, onClose, onRejected, onConflict } = renderDialog();
      await user.type(field(), "Not job-related");
      await user.click(rejectButton());

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(onConflict).toHaveBeenCalledTimes(1);
      expect(onRejected).not.toHaveBeenCalled();
    });
  });

  describe("any other failure", () => {
    it("stays in the dialog, with the server's message, and Reject sends again", async () => {
      http.authedPost.mockReset().mockRejectedValueOnce(failure(503, "Rewards is busy.")).mockResolvedValue(rejected);
      const { user, onClose, onRejected, onConflict } = renderDialog();
      await user.type(field(), "Not job-related");
      await user.click(rejectButton());

      expect(await within(dialog()).findByText("Rewards is busy.")).toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();
      expect(onConflict).not.toHaveBeenCalled();
      expect(rejectButton()).toBeEnabled();
      expect(cancelButton()).toBeEnabled();

      await user.click(rejectButton());
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(onRejected).toHaveBeenCalledTimes(1);
      expect(http.authedPost).toHaveBeenCalledTimes(2);
    });

    it("shows the server's words for a claim of the reader's own (403 own_claim), and stays", async () => {
      http.authedPost.mockReset().mockRejectedValue(failure(403, "You can't decide your own claim.", "own_claim"));
      const { user, onClose, onConflict } = renderDialog();
      await user.type(field(), "Not job-related");
      await user.click(rejectButton());

      expect(await within(dialog()).findByText("You can't decide your own claim.")).toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();
      expect(onConflict).not.toHaveBeenCalled();
    });

    it.each([
      ["a missing access token", () => new Error("No access_token available from Asgardeo")],
      ["a token refresh that could not reach the identity provider", () => new TypeError("Failed to fetch")],
    ])("shows the failure of the token step as it is when %s, sends nothing, and stays", async (_name, error) => {
      token.get.mockRejectedValueOnce(error());
      const { user, onClose, onConflict } = renderDialog();
      await user.type(field(), "Not job-related");
      await user.click(rejectButton());

      const words = error().message;
      expect(await within(dialog()).findByText(words)).toBeInTheDocument();
      expect(http.authedPost).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
      expect(onConflict).not.toHaveBeenCalled();
      expect(rejectButton()).toBeEnabled();
      expect(cancelButton()).toBeEnabled();
    });

    it("clears the message when the reason is edited", async () => {
      http.authedPost.mockReset().mockRejectedValue(failure(503, "Rewards is busy."));
      const { user } = renderDialog();
      await user.type(field(), "Not job-related");
      await user.click(rejectButton());
      await within(dialog()).findByText("Rewards is busy.");

      await user.type(field(), "!");
      expect(screen.queryByText("Rewards is busy.")).not.toBeInTheDocument();
    });
  });
});
