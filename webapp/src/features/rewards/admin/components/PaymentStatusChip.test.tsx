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
import { render, screen } from "@testing-library/react";
import type { RewardsPaymentStatus } from "@features/rewards/api/rewardsTypes";
import { PAYMENT_STATUS_LABELS } from "../util/paymentsView";
import PaymentStatusChip from "./PaymentStatusChip";

describe("PaymentStatusChip", () => {
  it.each<RewardsPaymentStatus>(["PENDING", "FAILED", "PAID"])(
    "says %s in the words the Payments filter uses, so a rename cannot leave the two disagreeing",
    (status) => {
      render(<PaymentStatusChip status={status} />);
      expect(screen.getByText(PAYMENT_STATUS_LABELS[status])).toBeInTheDocument();
    },
  );

  describe("a status this screen does not know, one a newer backend may send", () => {
    // The type says the three; the backend can say another before this screen has words for it.
    const unknown = (status: string) => status as RewardsPaymentStatus;

    it("shows the status as the backend wrote it, instead of failing", () => {
      render(<PaymentStatusChip status={unknown("REFUNDED")} />);
      expect(screen.getByText("REFUNDED")).toBeInTheDocument();
    });

    it("shows it as a neutral chip, with a mark of its own and none of the three statuses' colours", () => {
      const { container } = render(<PaymentStatusChip status={unknown("REFUNDED")} />);
      const chip = container.querySelector(".MuiChip-root");
      expect(chip).toHaveClass("MuiChip-colorDefault");
      expect(chip?.querySelector("svg")).toBeInTheDocument();
      for (const tone of ["Warning", "Error", "Success"]) expect(chip).not.toHaveClass(`MuiChip-color${tone}`);
    });

    it.each(["toString", "constructor", "__proto__", "hasOwnProperty"])(
      "does not read %s as a status it knows, as an object's own members are not statuses",
      (word) => {
        render(<PaymentStatusChip status={unknown(word)} />);
        expect(screen.getByText(word)).toBeInTheDocument();
      },
    );

    it("keeps the three known statuses as they were", () => {
      const { container } = render(<PaymentStatusChip status="FAILED" />);
      expect(container.querySelector(".MuiChip-root")).toHaveClass("MuiChip-colorError");
    });
  });
});
