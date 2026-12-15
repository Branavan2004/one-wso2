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
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { Review360Form } from "../api/review360Types";

const saveMutate = vi.fn();
const submitMutate = vi.fn();
let form: Review360Form;

vi.mock("../api/useReview360", () => ({
  useReviewForm: () => ({ isLoading: false, isError: false, data: form }),
  useSaveReviewForm: () => ({ mutate: saveMutate, isPending: false }),
  useSubmitReviewForm: () => ({ mutate: submitMutate, isPending: false }),
}));
vi.mock("@context/notifications/NotificationsContext", () => ({
  useNotifications: () => ({ showSuccess: vi.fn(), showError: vi.fn() }),
}));

const { default: Par360FeedbackDialog } = await import("./Par360FeedbackDialog");

const OWNERSHIP_HINT = "Follows through without being chased; owns outcomes, not just tasks";

function pending(answers: Review360Form["answers"] = {}, reviewStatus: Review360Form["reviewStatus"] = "PENDING") {
  return {
    employeeEmail: "alex@example.com",
    answers,
    reviewStatus,
    template: {
      formTemplateId: 5,
      formKind: "PEER_360",
      formVersion: 2,
      definition: {
        kind: "PEER_360",
        version: 2,
        title: "360° feedback",
        scales: {
          frequency: {
            min: 1,
            max: 5,
            minLabel: "Rarely",
            maxLabel: "Role model",
            labels: ["Rarely", "Sometimes", "Consistently", "Often exceeds", "Role model"],
          },
        },
        sections: [
          {
            id: "behaviours",
            title: "Behaviours",
            questions: [
              { id: "ownership", type: "RATING", scale: "frequency", required: true, text: "Ownership", hint: OWNERSHIP_HINT },
            ],
          },
          {
            id: "comments",
            title: "Written feedback",
            questions: [{ id: "feedback", type: "TEXT", text: "Written feedback", maxLength: 10000 }],
          },
        ],
      },
    },
  } as Review360Form;
}

function renderDialog() {
  render(
    <Par360FeedbackDialog
      open
      onClose={() => {}}
      parCycleId={2}
      employeeEmail="alex@example.com"
      employeeName="Alex Morgan"
      deadline="9999-12-31"
    />,
  );
}

beforeEach(() => {
  saveMutate.mockReset();
  submitMutate.mockReset();
  form = pending();
});

describe("Par360FeedbackDialog", () => {
  it("says who sees the feedback", () => {
    renderDialog();
    expect(
      screen.getByText(
        "Your feedback will not be visible to Alex Morgan. However, their team lead will be able to view your feedback and see who provided it.",
      ),
    ).toBeInTheDocument();
  });

  it("keeps a behaviour's description behind its help icon", () => {
    renderDialog();
    expect(screen.getByRole("img", { name: OWNERSHIP_HINT })).toBeInTheDocument();
    expect(screen.queryByText(OWNERSHIP_HINT)).not.toBeInTheDocument();
  });

  it("submits without written feedback, which is optional", () => {
    renderDialog();
    expect(screen.getByText("Optional")).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole("group", { name: "Ownership (required)" })).getByRole("button", { name: "Role model" }));
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(screen.queryByText(/Still to answer/)).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Submit" }).at(-1)!);
    expect(submitMutate).toHaveBeenCalledWith({ ownership: 5 }, expect.anything());
  });

  it("names what's still to answer and doesn't ask to submit", () => {
    renderDialog();
    fireEvent.change(screen.getByRole("textbox", { name: "Written feedback" }), { target: { value: "Clear updates." } });
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(screen.getByText("Still to answer: Ownership.")).toBeInTheDocument();
    expect(screen.queryByText("Submit your feedback?")).not.toBeInTheDocument();
  });

  it("shows submitted feedback read-only, without marks or a submit button", () => {
    form = pending({ ownership: 4, feedback: "Clear updates." }, "SHARED");
    renderDialog();
    expect(screen.getByText("Clear updates.")).toBeInTheDocument();
    expect(screen.queryByText("Optional")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Submit" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Done" })).toBeInTheDocument();
  });

  it("shows how long the written feedback is from the start, and neither saves nor submits it over the limit", () => {
    vi.useFakeTimers();
    try {
      renderDialog();
      expect(screen.getByText("0 of 10,000 characters")).toBeInTheDocument();
      const box = screen.getByRole("textbox", { name: "Written feedback" });
      // A long paste isn't cut short: it's counted, and said to be too long.
      expect(box).not.toHaveAttribute("maxlength");
      fireEvent.change(box, { target: { value: "x".repeat(10001) } });
      expect(screen.getByText("Too long by 1 character. Shorten it to save.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Submit" })).toBeDisabled();
      act(() => vi.advanceTimersByTime(2000));
      expect(saveMutate).not.toHaveBeenCalled();

      fireEvent.change(box, { target: { value: "x".repeat(10000) } });
      expect(screen.getByText("10,000 of 10,000 characters")).toBeInTheDocument();
      act(() => vi.advanceTimersByTime(2000));
      expect(saveMutate).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
