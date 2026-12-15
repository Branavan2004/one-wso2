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

import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { QuarterlyReviewQuarter, QuarterlyReviewRegister } from "../../api/riskApi";
import ReviewCompletionButton from "./ReviewCompletionButton";

// One fetch function for every render, as the real hook returns (it is a
// useCallback). A fresh vi.fn() per call would change identity every render and
// re-run every effect keyed on it, looping forever.
const stableFetch = vi.hoisted(() => vi.fn());
vi.mock("@features/security/grc/shim/useAuthApiClient", () => ({ useAuthApiClient: () => stableFetch }));
vi.mock("@features/security/grc/shim/apiConfig", () => ({ BACKEND_BASE_URL: "http://backend.test" }));

const api = vi.hoisted(() => ({
  fetchQuarterlyReviews: vi.fn(),
  previewQuarterlyReview: vi.fn(),
  completeQuarterlyReview: vi.fn(),
}));
vi.mock("../../api/riskApi", async (importActual) => ({
  ...(await importActual<typeof import("../../api/riskApi")>()),
  ...api,
}));

const quarter = (over: Partial<QuarterlyReviewQuarter> = {}): QuarterlyReviewQuarter => ({
  year: 2026,
  quarter: "Q4",
  state: "AVAILABLE",
  reassessed_count: 14,
  complete_by: "2027-01-14",
  ...over,
});
const asgardeo = (...quarters: QuarterlyReviewQuarter[]): QuarterlyReviewRegister[] => [
  { register_id: 3, register_name: "Asgardeo", quarters },
];
const previousMissed = quarter({ quarter: "Q3", state: "MISSED", reassessed_count: 0 });

beforeEach(() => {
  vi.clearAllMocks();
  api.previewQuarterlyReview.mockResolvedValue({ reassessed_count: 14, recipient_count: 23, email_enabled: true });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("ReviewCompletionButton", () => {
  it("renders nothing for someone who assigns no register", async () => {
    api.fetchQuarterlyReviews.mockResolvedValue([]);
    const { container } = render(<ReviewCompletionButton />);
    await waitFor(() => expect(api.fetchQuarterlyReviews).toHaveBeenCalled());
    await act(async () => {}); // let the fetch settle before asserting
    expect(container).toBeEmptyDOMElement();
  });

  it("renders nothing, and does not throw, when the state cannot be loaded", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    api.fetchQuarterlyReviews.mockRejectedValue(new Error("boom"));
    const { container } = render(<ReviewCompletionButton />);
    await waitFor(() => expect(api.fetchQuarterlyReviews).toHaveBeenCalled());
    await act(async () => {}); // let the fetch settle before asserting
    expect(container).toBeEmptyDOMElement();
  });

  it("offers an enabled button naming the quarter and register", async () => {
    api.fetchQuarterlyReviews.mockResolvedValue(asgardeo(previousMissed, quarter()));
    render(<ReviewCompletionButton />);
    const btn = await screen.findByRole("button", { name: "Completed the Risk Review for Q4 (Asgardeo)" });
    expect(btn).toBeEnabled();
  });

  it("disables the button when nothing was reassessed", async () => {
    api.fetchQuarterlyReviews.mockResolvedValue(asgardeo(previousMissed, quarter({ state: "BLOCKED", reassessed_count: 0 })));
    render(<ReviewCompletionButton />);
    expect(await screen.findByRole("button", { name: /Completed the Risk Review for Q4/ })).toBeDisabled();
  });

  it("shows a completed quarter as done and disabled", async () => {
    api.fetchQuarterlyReviews.mockResolvedValue(
      asgardeo(previousMissed, quarter({ state: "COMPLETED", completed_by: "Dilini", completed_at: "2026-12-05T09:00:00Z" })),
    );
    render(<ReviewCompletionButton />);
    expect(await screen.findByRole("button", { name: /Q4 risk review completed \(Asgardeo\)/ })).toBeDisabled();
  });

  it("offers the previous quarter too while its grace period is open", async () => {
    api.fetchQuarterlyReviews.mockResolvedValue(
      asgardeo(quarter({ year: 2026 }), quarter({ year: 2027, quarter: "Q1", state: "BLOCKED", reassessed_count: 0 })),
    );
    render(<ReviewCompletionButton />);
    expect(await screen.findByRole("button", { name: "Completed the Risk Review for Q4 (Asgardeo)" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Completed the Risk Review for Q1 (Asgardeo)" })).toBeDisabled();
  });

  it("confirms before sending: nothing is sent until 'Yes, send'", async () => {
    api.fetchQuarterlyReviews.mockResolvedValue(asgardeo(previousMissed, quarter()));
    const user = userEvent.setup();
    render(<ReviewCompletionButton />);

    await user.click(await screen.findByRole("button", { name: /Completed the Risk Review for Q4/ }));

    // The dialog says what a click does, from the preview.
    expect(await screen.findByText(/Complete the Q4 2026 risk review for Asgardeo\?/)).toBeInTheDocument();
    expect(await screen.findByText("14")).toBeInTheDocument();
    expect(screen.getByText("23")).toBeInTheDocument();
    expect(screen.getByText(/can't be undone/)).toBeInTheDocument();
    expect(api.previewQuarterlyReview).toHaveBeenCalledWith(expect.anything(), 3, 2026, "Q4");
    expect(api.completeQuarterlyReview).not.toHaveBeenCalled();

    // Cancel sends nothing.
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(api.completeQuarterlyReview).not.toHaveBeenCalled();
  });

  it("sends on confirm, refreshes the state and reports it to the page", async () => {
    api.fetchQuarterlyReviews.mockResolvedValue(asgardeo(previousMissed, quarter()));
    api.completeQuarterlyReview.mockResolvedValue({
      register_id: 3, year: 2026, quarter: "Q4", reassessed_count: 14, recipient_count: 23, completed_at: "2026-12-08T10:00:00Z",
    });
    const onCompleted = vi.fn();
    const user = userEvent.setup();
    render(<ReviewCompletionButton onCompleted={onCompleted} />);

    await user.click(await screen.findByRole("button", { name: /Completed the Risk Review for Q4/ }));
    await user.click(await screen.findByRole("button", { name: "Yes, send" }));

    await waitFor(() => expect(api.completeQuarterlyReview).toHaveBeenCalledTimes(1));
    expect(api.completeQuarterlyReview).toHaveBeenCalledWith(expect.anything(), 3, 2026, "Q4");
    await waitFor(() => expect(onCompleted).toHaveBeenCalledWith(expect.stringContaining("sent to 23 people")));
    // State was reloaded: once on mount, once after completing.
    expect(api.fetchQuarterlyReviews).toHaveBeenCalledTimes(2);
  });

  it("refuses up front when email notifications are off: the review is the email", async () => {
    api.fetchQuarterlyReviews.mockResolvedValue(asgardeo(previousMissed, quarter()));
    api.previewQuarterlyReview.mockResolvedValue({ reassessed_count: 14, recipient_count: 23, email_enabled: false });
    const user = userEvent.setup();
    render(<ReviewCompletionButton />);

    await user.click(await screen.findByRole("button", { name: /Completed the Risk Review for Q4/ }));

    expect(await screen.findByText(/Email notifications are switched off/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Yes, send" })).toBeDisabled();
    expect(api.completeQuarterlyReview).not.toHaveBeenCalled();
  });

  it("will not send while the preview is still loading", async () => {
    api.fetchQuarterlyReviews.mockResolvedValue(asgardeo(previousMissed, quarter()));
    api.previewQuarterlyReview.mockReturnValue(new Promise(() => {}));
    const user = userEvent.setup();
    render(<ReviewCompletionButton />);

    await user.click(await screen.findByRole("button", { name: /Completed the Risk Review for Q4/ }));
    expect(await screen.findByRole("button", { name: "Yes, send" })).toBeDisabled();
  });

  it("shows the server's message when sending fails, and keeps the dialog open to retry", async () => {
    api.fetchQuarterlyReviews.mockResolvedValue(asgardeo(previousMissed, quarter()));
    api.completeQuarterlyReview.mockRejectedValue(
      Object.assign(new Error("the review email could not be sent; nothing was recorded, so you can try again"), { status: 502 }),
    );
    const user = userEvent.setup();
    render(<ReviewCompletionButton />);

    await user.click(await screen.findByRole("button", { name: /Completed the Risk Review for Q4/ }));
    await user.click(await screen.findByRole("button", { name: "Yes, send" }));

    expect(await screen.findByText(/could not be sent/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Yes, send" })).toBeEnabled();
    // A 502 can still mean the quarter was recorded (no answer from the
    // email-service), so the state is reloaded after it too.
    await waitFor(() => expect(api.fetchQuarterlyReviews).toHaveBeenCalledTimes(2));
  });

  it("shows a fallback error when the failure has an empty message", async () => {
    api.fetchQuarterlyReviews.mockResolvedValue(asgardeo(previousMissed, quarter()));
    api.previewQuarterlyReview.mockRejectedValue(new Error(""));
    const user = userEvent.setup();
    render(<ReviewCompletionButton />);

    await user.click(await screen.findByRole("button", { name: /Completed the Risk Review for Q4/ }));
    expect(await screen.findByText("Could not load the review summary.")).toBeInTheDocument();
  });

  it("refuses up front when there is nobody to email", async () => {
    api.fetchQuarterlyReviews.mockResolvedValue(asgardeo(previousMissed, quarter()));
    api.previewQuarterlyReview.mockResolvedValue({ reassessed_count: 14, recipient_count: 0, email_enabled: true });
    const user = userEvent.setup();
    render(<ReviewCompletionButton />);

    await user.click(await screen.findByRole("button", { name: /Completed the Risk Review for Q4/ }));
    expect(await screen.findByText(/nobody to email/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Yes, send" })).toBeDisabled();
  });

  it("keeps the buttons and the open dialog when a reload fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    api.fetchQuarterlyReviews.mockResolvedValueOnce(asgardeo(previousMissed, quarter()));
    api.completeQuarterlyReview.mockRejectedValue(
      Object.assign(new Error("the review email could not be sent"), { status: 502 }),
    );
    const user = userEvent.setup();
    render(<ReviewCompletionButton />);

    await user.click(await screen.findByRole("button", { name: /Completed the Risk Review for Q4/ }));
    api.fetchQuarterlyReviews.mockRejectedValue(new Error("boom"));
    await user.click(await screen.findByRole("button", { name: "Yes, send" }));

    await waitFor(() => expect(api.fetchQuarterlyReviews).toHaveBeenCalledTimes(2));
    await act(async () => {});
    expect(screen.getByText(/could not be sent/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Completed the Risk Review for Q4/, hidden: true })).toBeInTheDocument();
  });

  it("refreshes the button when somebody else completed the quarter first (409)", async () => {
    api.fetchQuarterlyReviews.mockResolvedValue(asgardeo(previousMissed, quarter()));
    api.completeQuarterlyReview.mockRejectedValue(
      Object.assign(new Error("the Q4 2026 review for this register has already been completed by Dilini"), { status: 409 }),
    );
    const user = userEvent.setup();
    render(<ReviewCompletionButton />);

    await user.click(await screen.findByRole("button", { name: /Completed the Risk Review for Q4/ }));
    await user.click(await screen.findByRole("button", { name: "Yes, send" }));

    expect(await screen.findByText(/already been completed by Dilini/)).toBeInTheDocument();
    await waitFor(() => expect(api.fetchQuarterlyReviews).toHaveBeenCalledTimes(2));
  });

  it("turns confirmation off after a 409: sending again can only fail the same way", async () => {
    api.fetchQuarterlyReviews.mockResolvedValue(asgardeo(previousMissed, quarter()));
    api.completeQuarterlyReview.mockRejectedValue(
      Object.assign(new Error("the Q4 2026 review for this register has already been completed by Dilini"), { status: 409 }),
    );
    const user = userEvent.setup();
    render(<ReviewCompletionButton />);

    await user.click(await screen.findByRole("button", { name: /Completed the Risk Review for Q4/ }));
    await user.click(await screen.findByRole("button", { name: "Yes, send" }));

    expect(await screen.findByText(/already been completed by Dilini/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Yes, send" })).toBeDisabled();
    expect(api.completeQuarterlyReview).toHaveBeenCalledTimes(1);
  });

  it("enables the button after a reassessment: the page bumps refreshSignal", async () => {
    api.fetchQuarterlyReviews.mockResolvedValueOnce(asgardeo(previousMissed, quarter({ state: "BLOCKED", reassessed_count: 0 })));
    const { rerender } = render(<ReviewCompletionButton refreshSignal={0} />);
    expect(await screen.findByRole("button", { name: /Completed the Risk Review for Q4/ })).toBeDisabled();

    api.fetchQuarterlyReviews.mockResolvedValueOnce(asgardeo(previousMissed, quarter({ state: "AVAILABLE", reassessed_count: 1 })));
    rerender(<ReviewCompletionButton refreshSignal={1} />);

    await waitFor(() => expect(screen.getByRole("button", { name: /Completed the Risk Review for Q4/ })).toBeEnabled());
    expect(api.fetchQuarterlyReviews).toHaveBeenCalledTimes(2);
  });

  it("does not reload when refreshSignal is unchanged", async () => {
    api.fetchQuarterlyReviews.mockResolvedValue(asgardeo(previousMissed, quarter()));
    const { rerender } = render(<ReviewCompletionButton refreshSignal={0} />);
    await screen.findByRole("button", { name: /Completed the Risk Review for Q4/ });
    rerender(<ReviewCompletionButton refreshSignal={0} />);
    expect(api.fetchQuarterlyReviews).toHaveBeenCalledTimes(1);
  });
});
