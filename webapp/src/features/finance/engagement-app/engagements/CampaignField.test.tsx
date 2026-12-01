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

import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const campaigns = vi.hoisted(() => ({ data: [] as { id: string; name: string }[] }));
vi.mock("@hooks/useDebouncedValue", () => ({ useDebouncedValue: <T,>(v: T) => v }));
vi.mock("../api/useEngagementApi", () => ({
  useAccounts: () => ({ data: [], isFetching: false, isError: false }),
  useCampaigns: () => ({ data: campaigns.data, isFetching: false, isError: false }),
}));

import { CampaignField } from "./formFields";
import { CAMPAIGN_NONE } from "../model/campaign";

const open = () => fireEvent.mouseDown(screen.getByRole("combobox", { name: /Campaign/ }));
const optionNames = () => within(screen.getByRole("listbox")).getAllByRole("option").map((o) => o.textContent ?? "");

describe("CampaignField", () => {
  beforeEach(() => {
    campaigns.data = [{ id: "701A00000000001AAA", name: "WSO2Con Asia" }];
  });

  it("offers Other / Not campaign related first, before the Salesforce campaigns", () => {
    render(<CampaignField value={null} onPick={vi.fn()} />);
    open();
    const names = optionNames();
    expect(names[0]).toContain(CAMPAIGN_NONE.name);
    expect(names[1]).toContain("WSO2Con Asia");
  });

  it("still offers it when the search finds no campaign, and picks it", () => {
    campaigns.data = [];
    const onPick = vi.fn();
    render(<CampaignField value={null} onPick={onPick} />);
    open();
    expect(optionNames()).toEqual([expect.stringContaining(CAMPAIGN_NONE.name)]);
    fireEvent.click(screen.getByRole("option", { name: new RegExp(CAMPAIGN_NONE.name.replace("/", "\\/")) }));
    expect(onPick).toHaveBeenCalledWith(CAMPAIGN_NONE);
  });

  it("shows no Campaign ID under it once picked", () => {
    render(<CampaignField value={CAMPAIGN_NONE} onPick={vi.fn()} />);
    expect(screen.queryByText(/Campaign ID NON_CAMPAIGN/)).toBeNull();
  });
});
