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
import { fireEvent, render, screen } from "@testing-library/react";
import { Button, Dialog, Menu, OxygenUIThemeProvider, Tooltip, useColorScheme } from "@wso2/oxygen-ui";
import { useLiveScheme } from "@components/charts/useLiveScheme";
import { resolveTheme } from "@config/themeConfig";
import FlightScope, { withFlightScope } from "./FlightScope";

const radius = (text: string, part: string) => getComputedStyle(screen.getByText(text).closest(part) as Element).borderRadius;

describe("the Flight Deck look for dialogs and menus", () => {
  it("applies inside Flight Deck, and not to a dialog or menu anywhere else in the app", () => {
    render(
      <OxygenUIThemeProvider theme={resolveTheme("choreoLabs")}>
        <FlightScope>
          <Dialog open><span>inside dialog</span></Dialog>
          <Menu open anchorEl={document.body}><li>inside menu</li></Menu>
        </FlightScope>
        <Dialog open><span>outside dialog</span></Dialog>
        <Menu open anchorEl={document.body}><li>outside menu</li></Menu>
      </OxygenUIThemeProvider>,
    );
    expect(radius("inside dialog", ".MuiDialog-paper")).toBe("22px");
    expect(radius("outside dialog", ".MuiDialog-paper")).not.toBe("22px");
    expect(radius("inside menu", ".MuiPopover-paper")).toBe("14px");
    expect(radius("outside menu", ".MuiPopover-paper")).not.toBe("14px");
  });

  it("gives a primary button the accent colour but leaves a delete (error) button red", () => {
    render(
      <OxygenUIThemeProvider theme={resolveTheme("choreoLabs")}>
        <FlightScope>
          <Dialog open>
            <Button variant="contained">Save</Button>
            <Button variant="contained" color="error">Delete</Button>
          </Dialog>
        </FlightScope>
      </OxygenUIThemeProvider>,
    );
    // The accent rule must name the primary button only, so the red one keeps its own colour.
    expect(screen.getByRole("button", { name: "Save" })).toHaveClass("MuiButton-containedPrimary");
    expect(screen.getByRole("button", { name: "Delete" })).toHaveClass("MuiButton-containedError");
    const css = [...document.querySelectorAll("style")].map((tag) => tag.textContent).join("");
    expect(css).toMatch(/\.MuiButton-containedPrimary\{[^}]*--fd-accent/);
    expect(css).not.toMatch(/\.MuiButton-contained\{[^}]*--fd-accent/);
  });

  it("keeps following the light or dark mode of the app", () => {
    const Switch = () => {
      const { setMode } = useColorScheme();
      return (
        <>
          <button onClick={() => setMode("dark")}>go dark</button>
          <button onClick={() => setMode("light")}>go light</button>
        </>
      );
    };
    const Reader = () => <span data-testid="inner">{useLiveScheme()}</span>;
    render(
      <OxygenUIThemeProvider theme={resolveTheme("choreoLabs")}>
        <Switch />
        <FlightScope><Reader /></FlightScope>
      </OxygenUIThemeProvider>,
    );
    fireEvent.click(screen.getByText("go dark"));
    expect(screen.getByTestId("inner").textContent).toBe("dark");
    fireEvent.click(screen.getByText("go light"));
    expect(screen.getByTestId("inner").textContent).toBe("light");
  });

  it("wraps a page without changing it, and still renders without any theme around it", () => {
    const Page = ({ name }: { name: string }) => <Tooltip title="t"><span>{name}</span></Tooltip>;
    const Scoped = withFlightScope(Page);
    render(<Scoped name="the page" />);
    expect(screen.getByText("the page")).toBeInTheDocument();
  });
});
