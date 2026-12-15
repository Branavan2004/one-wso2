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
import CoinBadge from "./CoinBadge";

describe("CoinBadge", () => {
  it("shows what an activity pays, with one coin in the singular", () => {
    const { rerender } = render(<CoinBadge coins={10} />);
    expect(screen.getByText("10 coins")).toBeInTheDocument();
    rerender(<CoinBadge coins={1} />);
    expect(screen.getByText("1 coin")).toBeInTheDocument();
  });

  it("shows the amount as bold text, with no outline or fill", () => {
    render(<CoinBadge coins={10} />);
    const amount = screen.getByText("10 coins");
    const style = getComputedStyle(amount);
    expect(style.fontWeight).toBe("700");
    expect(style.borderTopStyle).not.toBe("solid");
    expect(style.backgroundColor).toBe("rgba(0, 0, 0, 0)");
  });
});
