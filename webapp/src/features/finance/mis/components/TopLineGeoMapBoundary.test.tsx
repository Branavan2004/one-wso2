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

import { Suspense, lazy } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import TopLineGeoMapBoundary from "./TopLineGeoMapBoundary";

describe("the map's error boundary", () => {
  it("keeps what is beside the map on screen when the map's chunk fails to load", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const MissingChunk = lazy(() => Promise.reject(new Error("Failed to fetch dynamically imported module")));
    render(
      <>
        <p>The table</p>
        <TopLineGeoMapBoundary>
          <Suspense fallback="Loading the map…">
            <MissingChunk />
          </Suspense>
        </TopLineGeoMapBoundary>
      </>,
    );
    expect(await screen.findByText(/The map couldn't load/)).toBeInTheDocument();
    expect(screen.getByText("The table")).toBeInTheDocument();
    vi.restoreAllMocks();
  });

  it("renders the map when it loads", () => {
    render(
      <TopLineGeoMapBoundary>
        <p>The map</p>
      </TopLineGeoMapBoundary>,
    );
    expect(screen.getByText("The map")).toBeInTheDocument();
  });
});
