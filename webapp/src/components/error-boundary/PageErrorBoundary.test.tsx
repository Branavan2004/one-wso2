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

import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PageErrorBoundary from "./PageErrorBoundary";

// A page that crashes while `crash.now` is set.
const crash = { now: true };
function Page() {
  if (crash.now) throw new Error("Cannot read properties of undefined (reading 'x')");
  return <p>page content</p>;
}

beforeEach(() => {
  crash.now = true;
  // React reports a caught render error on the console; that is expected here.
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("PageErrorBoundary", () => {
  it("shows a notice in place of a page that crashed, not a blank app", () => {
    render(
      <PageErrorBoundary resetKey="/a">
        <Page />
      </PageErrorBoundary>,
    );
    expect(screen.getByText(/This page ran into a problem/)).toBeInTheDocument();
  });

  // The cause is a programming error, which says nothing useful to a reader.
  it("doesn't show the technical error to the reader", () => {
    render(
      <PageErrorBoundary resetKey="/a">
        <Page />
      </PageErrorBoundary>,
    );
    expect(screen.queryByText(/Cannot read properties/)).toBeNull();
  });

  it("draws the page again when asked to try again", () => {
    render(
      <PageErrorBoundary resetKey="/a">
        <Page />
      </PageErrorBoundary>,
    );
    crash.now = false;
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(screen.getByText("page content")).toBeInTheDocument();
  });

  // Going to another page must not carry the last page's failure with it.
  it("clears the failure when the reader moves to another page", () => {
    const { rerender } = render(
      <PageErrorBoundary resetKey="/a">
        <Page />
      </PageErrorBoundary>,
    );
    crash.now = false;
    rerender(
      <PageErrorBoundary resetKey="/b">
        <Page />
      </PageErrorBoundary>,
    );
    expect(screen.getByText("page content")).toBeInTheDocument();
  });

  it("leaves a page that works alone", () => {
    crash.now = false;
    render(
      <PageErrorBoundary resetKey="/a">
        <Page />
      </PageErrorBoundary>,
    );
    expect(screen.getByText("page content")).toBeInTheDocument();
  });
});
