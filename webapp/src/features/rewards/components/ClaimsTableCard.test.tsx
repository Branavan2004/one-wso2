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
import { render, screen, within } from "@testing-library/react";
import { TableBody, TableCell, TableHead, TableRow } from "@wso2/oxygen-ui";
import ClaimsTableCard from "./ClaimsTableCard";

function renderCard(busy: boolean) {
  render(
    <ClaimsTableCard label="Your claims" minWidth={820} busy={busy}>
      <TableHead>
        <TableRow>
          <TableCell>Claim</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        <TableRow>
          <TableCell>RW-0012</TableCell>
        </TableRow>
      </TableBody>
    </ClaimsTableCard>,
  );
}

describe("ClaimsTableCard", () => {
  it("is a named region a keyboard can focus and scroll, holding a table of the same name", () => {
    renderCard(false);
    const region = screen.getByRole("region", { name: "Your claims" });
    expect(region).toHaveAttribute("tabindex", "0");
    expect(within(region).getByRole("table", { name: "Your claims" })).toBeInTheDocument();
    expect(within(region).getByRole("cell", { name: "RW-0012" })).toBeInTheDocument();
  });

  it("scrolls sideways, and keeps the table at least as wide as it was given", () => {
    renderCard(false);
    expect(screen.getByRole("region", { name: "Your claims" })).toHaveStyle({
      overflowX: "auto",
    });
    expect(screen.getByRole("table", { name: "Your claims" })).toHaveStyle({
      minWidth: "820px",
    });
  });

  it("is not busy, and not dimmed, once its own claims are in", () => {
    renderCard(false);
    const region = screen.getByRole("region", { name: "Your claims" });
    expect(region).toHaveAttribute("aria-busy", "false");
    expect(region).toHaveStyle({ opacity: "1" });
  });

  it("is marked busy and dimmed while another filter's claims are on their way", () => {
    renderCard(true);
    const region = screen.getByRole("region", { name: "Your claims" });
    expect(region).toHaveAttribute("aria-busy", "true");
    expect(region).toHaveStyle({ opacity: "0.6" });
  });
});
