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

import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, describe, expect, it } from "vitest";
import { useQueryState } from "./useQueryState";

const wrap = (entry: string) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <MemoryRouter initialEntries={[entry]}>{children}</MemoryRouter>;
  };

const both = (entry: string, allowed?: readonly string[]) =>
  renderHook(
    () => ({ state: useQueryState("test", "region", "Global", allowed), search: useLocation().search }),
    { wrapper: wrap(entry) },
  );

afterEach(() => window.sessionStorage.clear());

describe("useQueryState", () => {
  it("is the fallback when the address and the session name nothing", () => {
    expect(both("/t").result.current.state[0]).toBe("Global");
  });

  it("reads the value from the address", () => {
    expect(both("/t?region=EMEA").result.current.state[0]).toBe("EMEA");
  });

  it("writes a chosen value to the address, and keeps the default out of it", () => {
    const { result } = both("/t");
    act(() => result.current.state[1]("EMEA"));
    expect(result.current.state[0]).toBe("EMEA");
    expect(result.current.search).toBe("?region=EMEA");
    act(() => result.current.state[1]("Global"));
    expect(result.current.search).toBe("");
  });

  it("keeps the other search params when it changes one", () => {
    const { result } = both("/t?view=quarterly");
    act(() => result.current.state[1]("EMEA"));
    expect(new URLSearchParams(result.current.search).get("view")).toBe("quarterly");
  });

  it("brings the last choice back when the tab is opened again with no search", () => {
    const first = both("/t");
    act(() => first.result.current.state[1]("EMEA"));
    expect(both("/t").result.current.state[0]).toBe("EMEA");
  });

  it("ignores a value that is not allowed, from the address or from the session", () => {
    expect(both("/t?region=Mars", ["Global", "EMEA"]).result.current.state[0]).toBe("Global");
    window.sessionStorage.setItem("mis.topLine.test.region", "Mars");
    expect(both("/t", ["Global", "EMEA"]).result.current.state[0]).toBe("Global");
  });

  it("lets the address win over the session", () => {
    window.sessionStorage.setItem("mis.topLine.test.region", "NA");
    expect(both("/t?region=EMEA").result.current.state[0]).toBe("EMEA");
  });

  it("keeps both filters when two are set in the same tick", () => {
    const { result } = renderHook(
      () => ({
        region: useQueryState<string>("test", "region", "Global"),
        subRegion: useQueryState<string>("test", "subRegion", "All"),
        search: useLocation().search,
      }),
      { wrapper: wrap("/t") },
    );
    act(() => {
      result.current.region[1]("EMEA");
      result.current.subRegion[1]("UK");
    });
    const search = new URLSearchParams(result.current.search);
    expect(search.get("region")).toBe("EMEA");
    expect(search.get("subRegion")).toBe("UK");
  });
});
