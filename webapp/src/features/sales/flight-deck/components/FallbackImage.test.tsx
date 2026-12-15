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
import { describe, expect, it } from "vitest";
import FallbackImage from "./FallbackImage";

describe("a picture that may not load", () => {
  it("shows the picture, and the fallback once the address fails", () => {
    const { container } = render(<FallbackImage src="https://example.com/a.jpg" fallback={<span>fallback picture</span>} />);
    const img = container.querySelector("img");
    expect(img).not.toBeNull();
    expect(screen.queryByText("fallback picture")).toBeNull();
    fireEvent.error(img!);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText("fallback picture")).toBeInTheDocument();
  });
});
