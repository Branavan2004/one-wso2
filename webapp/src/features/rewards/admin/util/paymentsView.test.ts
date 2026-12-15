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

import { describe, expect, it } from "vitest";
import { HttpError, RequestTimeoutError } from "@api/http";
import type { RewardsPaymentFailure } from "@features/rewards/api/rewardsTypes";
import { adminPayment } from "@features/rewards/testing/fixtures";
import { formatInstant } from "@features/rewards/util/civilDate";
import { RequestNotSentError } from "./decisionRules";
import {
  PAYMENT_FILTERS,
  PAYMENT_STATUS_LABELS,
  failureLabel,
  nextTryLine,
  openCount,
  paymentsViewCodec,
  retryErrorText,
  retryFailureOutcome,
  retryOutcome,
} from "./paymentsView";

const ALL_CODES: readonly RewardsPaymentFailure[] = [
  "insufficient_funds",
  "wallet_not_found",
  "treasury_mismatch",
  "treasury_unavailable",
  "not_registered",
  "reference_conflict",
  "service_unavailable",
  "rejected",
];

describe("paymentsViewCodec", () => {
  it.each([
    ["status=failed", "FAILED"],
    ["status=pending", "PENDING"],
    ["status=paid", "PAID"],
  ])("reads %s as the %s list", (search, status) => {
    expect(paymentsViewCodec.parse(search)).toEqual({ status });
  });

  it("reads an empty address as the Open list, which is no status", () => {
    expect(paymentsViewCodec.parse("")).toEqual({ status: undefined });
  });

  it.each(["status=open", "status=", "status=FAILED", "status=Paid", "status=waiting", "status=failed%20", "x=1"])(
    "reads %s as the Open list, so a stale or mistyped link shows the list rather than an error",
    (search) => {
      expect(paymentsViewCodec.parse(search)).toEqual({ status: undefined });
    },
  );

  it("takes the first status when an address repeats it", () => {
    expect(paymentsViewCodec.parse("status=paid&status=failed")).toEqual({ status: "PAID" });
  });

  it("writes the status in lower case, and nothing for Open, so the default view is a bare address", () => {
    expect(paymentsViewCodec.serialize({ status: "FAILED" })).toBe("status=failed");
    expect(paymentsViewCodec.serialize({ status: "PENDING" })).toBe("status=pending");
    expect(paymentsViewCodec.serialize({ status: "PAID" })).toBe("status=paid");
    expect(paymentsViewCodec.serialize({ status: undefined })).toBe("");
  });

  it("reads back what it writes", () => {
    for (const status of ["FAILED", "PENDING", "PAID", undefined] as const) {
      expect(paymentsViewCodec.parse(paymentsViewCodec.serialize({ status }))).toEqual({ status });
    }
  });
});

describe("PAYMENT_FILTERS", () => {
  it("lists Open, Failed, Pending and Paid, in that order, Open being no status", () => {
    expect(PAYMENT_FILTERS.map((f) => [f.status, f.label])).toEqual([
      [undefined, "Open"],
      ["FAILED", "Failed"],
      ["PENDING", "Pending"],
      ["PAID", "Paid"],
    ]);
  });
});

describe("PAYMENT_STATUS_LABELS", () => {
  it("words each status once, and the filter chips use those words", () => {
    expect(PAYMENT_STATUS_LABELS).toEqual({ FAILED: "Failed", PENDING: "Pending", PAID: "Paid" });
    for (const { status, label } of PAYMENT_FILTERS) {
      if (status !== undefined) expect(label).toBe(PAYMENT_STATUS_LABELS[status]);
    }
  });
});

describe("openCount", () => {
  it("adds the pending and the failed payments, which is what Open lists", () => {
    expect(openCount({ PENDING: 2, FAILED: 3, PAID: 40 })).toBe(5);
    expect(openCount({ PENDING: 0, FAILED: 0, PAID: 9 })).toBe(0);
  });
});

describe("failureLabel", () => {
  it.each<[RewardsPaymentFailure, string]>([
    ["insufficient_funds", "The treasury didn't have enough coins."],
    ["wallet_not_found", "The employee's wallet no longer exists."],
    ["treasury_mismatch", "The treasury wallet doesn't match Rewards' setup."],
    ["treasury_unavailable", "Couldn't check the treasury wallet."],
    ["not_registered", "Rewards isn't registered with the coin service."],
    ["reference_conflict", "The coin service holds a different payment under this claim's reference."],
    ["service_unavailable", "The coin service didn't answer."],
    ["rejected", "The coin service refused the payment."],
  ])("words %s", (code, text) => {
    expect(failureLabel(code)).toBe(text);
  });

  it("words every code the backend has", () => {
    for (const code of ALL_CODES) expect(failureLabel(code)).not.toBe("");
    expect(new Set(ALL_CODES.map(failureLabel)).size).toBe(ALL_CODES.length);
  });

  it("never shows a raw code: no code, or one this screen does not know yet, gets a plain line", () => {
    expect(failureLabel(null)).toBe("The payment didn't go through.");
    expect(failureLabel("brand_new_code" as RewardsPaymentFailure)).toBe("The payment didn't go through.");
    // An inherited property name is no code either.
    expect(failureLabel("constructor" as RewardsPaymentFailure)).toBe("The payment didn't go through.");
  });
});

describe("retryOutcome", () => {
  it("says a payment that was queued will be retried within a minute, whatever it failed with", () => {
    expect(retryOutcome("RW-0012", adminPayment({ failureCode: "insufficient_funds" }))).toEqual({
      severity: "info",
      text: "RW-0012 will be retried within a minute.",
    });
    expect(retryOutcome("RW-0012", adminPayment({ failureCode: "wallet_not_found" })).text).toBe(
      "RW-0012 will be retried within a minute.",
    );
    expect(retryOutcome("RW-0012", adminPayment({ failureCode: null })).text).toBe(
      "RW-0012 will be retried within a minute.",
    );
  });

  it("says the same of a payment that is still pending, which the job has not got to", () => {
    const pending = adminPayment({ status: "PENDING", failureCode: null, failedSince: null });
    expect(retryOutcome("RW-0012", pending)).toEqual({
      severity: "info",
      text: "RW-0012 will be retried within a minute.",
    });
  });

  it("still says a payment an older backend paid inside the Retry was paid", () => {
    const paid = adminPayment({ status: "PAID", failureCode: null, paidAt: "2026-12-04T11:00:00Z" });
    expect(retryOutcome("RW-0012", paid)).toEqual({ severity: "success", text: "RW-0012 was paid." });
  });

  it("names the claim it was given, not the payment's", () => {
    expect(retryOutcome("RW-0099", adminPayment()).text).toBe("RW-0099 will be retried within a minute.");
    expect(retryOutcome("RW-0099", adminPayment({ status: "PAID", failureCode: null })).text).toBe("RW-0099 was paid.");
  });

  it("cannot tell what became of a retry that was answered with no payment, and says the list is right", () => {
    expect(retryOutcome("RW-0012", null)).toEqual({
      severity: "info",
      text: "We couldn't tell whether the retry of RW-0012 went through. The list shows it as it stands now.",
    });
  });
});

describe("nextTryLine", () => {
  const NOW = new Date("2026-12-08T10:00:00Z");

  it("says a try that is still more than a minute off at its own time", () => {
    expect(nextTryLine("2026-12-08T10:02:00Z", NOW)).toBe(`Next try ${formatInstant("2026-12-08T10:02:00Z")}`);
    expect(nextTryLine("2026-12-09T09:00:00Z", NOW)).toBe(`Next try ${formatInstant("2026-12-09T09:00:00Z")}`);
    // A whole minute ahead is not "under a minute".
    expect(nextTryLine("2026-12-08T10:01:00Z", NOW)).toBe(`Next try ${formatInstant("2026-12-08T10:01:00Z")}`);
  });

  it("says a try that is due now, or was due already, is in under a minute, never a time in the past", () => {
    expect(nextTryLine("2026-12-08T10:00:00Z", NOW)).toBe("Next try in under a minute");
    expect(nextTryLine("2026-12-08T09:59:30Z", NOW)).toBe("Next try in under a minute");
    expect(nextTryLine("2026-12-04T10:30:00Z", NOW)).toBe("Next try in under a minute");
  });

  it("says a try under a minute ahead is in under a minute too, so a slow clock still agrees", () => {
    expect(nextTryLine("2026-12-08T10:00:30Z", NOW)).toBe("Next try in under a minute");
    expect(nextTryLine("2026-12-08T10:00:59Z", NOW)).toBe("Next try in under a minute");
  });

  it("shows a time it cannot read as it was given, rather than call it due", () => {
    expect(nextTryLine("soon", NOW)).toBe("Next try soon");
  });
});

describe("retryErrorText", () => {
  const URL = "https://rewards.example/v1/admin/payments/RW-0012/retry";
  const refusal = (status: number, errorCode?: string, message = "words the server chose") =>
    new HttpError(URL, status, JSON.stringify({ message, errorCode }));

  it("says a payment that is being sent is being sent right now", () => {
    expect(retryErrorText("RW-0012", refusal(409, "payment_in_progress"))).toBe(
      "RW-0012 is being sent right now. Try again in a minute.",
    );
  });

  it("says a payment that was paid meanwhile was already paid", () => {
    expect(retryErrorText("RW-0012", refusal(409, "already_paid"))).toBe("RW-0012 was already paid.");
  });

  it("names the claim it was given", () => {
    expect(retryErrorText("RW-0099", refusal(409, "already_paid"))).toBe("RW-0099 was already paid.");
    expect(retryErrorText("RW-0099", refusal(409, "payment_in_progress"))).toBe(
      "RW-0099 is being sent right now. Try again in a minute.",
    );
  });

  it("shows the server's own message for any other refusal, never the raw body", () => {
    expect(retryErrorText("RW-0012", refusal(404, undefined, "No payment found."))).toBe("No payment found.");
    expect(retryErrorText("RW-0012", refusal(403, undefined, "Only People Operations may do this."))).toBe(
      "Only People Operations may do this.",
    );
  });

  it("falls back to a status line when the answer holds no message, never the raw body", () => {
    const gateway = new HttpError(URL, 504, "<html>Gateway</html>");
    expect(retryErrorText("RW-0012", gateway)).toBe("Something went wrong (HTTP 504).");
  });

  it("falls back to the error's own message for a failure that never reached the backend", () => {
    expect(retryErrorText("RW-0012", new Error("The server did not answer within 60 seconds. Try again."))).toBe(
      "The server did not answer within 60 seconds. Try again.",
    );
  });
});

describe("retryFailureOutcome", () => {
  const URL = "https://rewards.example/v1/admin/payments/RW-0012/retry";
  const refusal = (status: number, errorCode?: string, message = "words the server chose") =>
    new HttpError(URL, status, JSON.stringify({ message, errorCode }));
  const UNCLEAR = {
    severity: "info",
    text: "We couldn't tell whether the retry of RW-0012 went through. The list shows it as it stands now.",
  };

  it.each([
    ["a lost connection", new TypeError("Failed to fetch")],
    ["a request that gave up", new RequestTimeoutError(URL, 60_000)],
    ["a gateway timeout", new HttpError(URL, 504, "<html>Gateway Timeout</html>")],
    ["a bad gateway", new HttpError(URL, 502, "")],
    ["an unavailable gateway", new HttpError(URL, 503, "upstream connect error")],
  ])("says it could not tell for %s, since the attempt runs on without the browser", (_name, err) => {
    expect(retryFailureOutcome("RW-0012", err)).toEqual(UNCLEAR);
  });

  it.each([
    ["a missing access token", new Error("No access_token"), "No access_token"],
    ["a failure to get the token", new RequestNotSentError(new TypeError("Failed to fetch")), "Failed to fetch"],
  ])("shows %s as the failure it is, since nothing was sent and a second Retry is safe", (_name, err, text) => {
    expect(retryFailureOutcome("RW-0012", err)).toEqual({ severity: "error", text });
  });

  it("names the claim it was given when it cannot tell", () => {
    expect(retryFailureOutcome("RW-0099", new TypeError("Failed to fetch")).text).toBe(
      "We couldn't tell whether the retry of RW-0099 went through. The list shows it as it stands now.",
    );
  });

  it("words the two refusals as an error, with the claim's number", () => {
    expect(retryFailureOutcome("RW-0012", refusal(409, "already_paid"))).toEqual({
      severity: "error",
      text: "RW-0012 was already paid.",
    });
    expect(retryFailureOutcome("RW-0012", refusal(409, "payment_in_progress"))).toEqual({
      severity: "error",
      text: "RW-0012 is being sent right now. Try again in a minute.",
    });
  });

  it("shows the server's own message for any other refusal, and a status line for the backend's own failure", () => {
    expect(retryFailureOutcome("RW-0012", refusal(404, undefined, "No payment found."))).toEqual({
      severity: "error",
      text: "No payment found.",
    });
    expect(retryFailureOutcome("RW-0012", new HttpError(URL, 500, "<html>boom</html>"))).toEqual({
      severity: "error",
      text: "Something went wrong (HTTP 500).",
    });
  });
});
