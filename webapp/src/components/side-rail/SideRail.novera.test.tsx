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

import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation, useNavigate } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CirclePlusIcon, MessagesSquareIcon, SparklesIcon } from "@wso2/oxygen-ui-icons-react";

// Same seams as SideRail.wrapLabels.test.tsx.
vi.mock("@features/security/grc/shim/useAuthApiClient", () => ({
  useAuthApiClient: () => vi.fn(),
}));
vi.mock("@context/perspective/PerspectiveContext", () => ({
  useActivePerspective: () => ({
    key: "novera",
    label: "Novera",
    icon: SparklesIcon,
    path: "/novera",
    forwardsToFirstItem: true,
    // The registry's own rows: the rail shows useNoveraRail's instead.
    sections: [{ id: "novera-new-chat", label: "Registry row", icon: CirclePlusIcon, path: "/novera" }],
  }),
}));
vi.mock("./usePerspectiveVisibility", () => ({
  usePerspectiveVisibility: () => ({ resolveVisible: () => true }),
}));
vi.mock("@features/novera/useNoveraRail", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@features/novera/useNoveraRail")>()),
  useNoveraRail: () => ({
    sections: [
      { id: "novera-new-chat", label: "New chat", icon: CirclePlusIcon, path: "/novera" },
      {
        id: "novera-day-today",
        label: "Today",
        icon: MessagesSquareIcon,
        alwaysGroup: true,
        children: [
          { id: "novera-chat-c1", label: "What is GDPR?", path: "/novera?chat=c1" },
          { id: "novera-chat-c2", label: "How do I generate an NDA?", path: "/novera?chat=c2" },
        ],
      },
    ],
    groupIds: ["novera-day-today"],
    activeItem: "novera-chat-c1",
  }),
}));

import SideRail from "./SideRail";

function Where() {
  const location = useLocation();
  return <span data-testid="where">{location.pathname + location.search}</span>;
}

// The browser's Back button.
function Back() {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate(-1)}>
      back
    </button>
  );
}

function renderRail() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/legal/nda", "/novera?chat=c1"]} initialIndex={1}>
        <SideRail collapsed={false} />
        <Where />
        <Back />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

// The row's button carries Mui-selected when it is the active item.
const rowButton = (label: string) => screen.getByText(label).closest(".MuiListItemButton-root");

describe("SideRail for Novera", () => {
  it("shows New chat and the saved chats, not the registry's rows", () => {
    renderRail();
    expect(screen.getByText("New chat")).toBeInTheDocument();
    // The day group starts open, so its chats are listed.
    expect(screen.getByText("Today")).toBeInTheDocument();
    expect(screen.getByText("What is GDPR?")).toBeInTheDocument();
    expect(screen.getByText("How do I generate an NDA?")).toBeInTheDocument();
    expect(screen.queryByText("Registry row")).toBeNull();
  });

  it("selects the open chat's row", () => {
    renderRail();
    expect(rowButton("What is GDPR?")).toHaveClass("Mui-selected");
    expect(rowButton("How do I generate an NDA?")).not.toHaveClass("Mui-selected");
  });

  it("opens a chat from the rail, replacing the entry so Back leaves Novera", async () => {
    renderRail();
    const user = userEvent.setup();
    await user.click(screen.getByText("How do I generate an NDA?"));
    expect(screen.getByTestId("where")).toHaveTextContent("/novera?chat=c2");
    await user.click(screen.getByRole("button", { name: "back" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/legal/nda");
  });
});
