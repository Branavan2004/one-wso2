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

import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";

// Two privileges, one array, one backend. The MIS ARR service answers for both
// dashboards — arr-backend service.bal:55-69 pushes 987 and 789 into the same
// `int[] privileges` — so there is one call here, not two, and holding one
// number says nothing about the other.
//
//   987  ARR Build / QRR / MRR / ARR Analysis   (Config.js:56)
//   789  Flash Dashboard                        (Config.js:57)
//
// Both numbers are already spoken for elsewhere in THIS app and mean something
// different there: 987 is people-app's "every authenticated user" (appMenu.ts
// PRIVILEGE.EMPLOYEE) and leave-app's EMPLOYEE, and 789 is leave-app's
// PEOPLE_OPS_TEAM (leaveTypes.ts:58-63). That is why this gate reads its own
// /user-info and never the shared capabilities.

const state = {
  privileges: [] as number[],
  isPending: false,
  isError: false,
  configured: true,
  // `productsUsageEnabled` from GET /app-configs. True here by default because
  // every test but the flag's own is about privileges, and a flag left off
  // would make Portfolio fail those for the wrong reason.
  analysisEnabled: true,
  // `discountsProvidedEnabled` from the same call. Off by default: the tab is off until the service turns it on.
  discountsProvidedEnabled: false,
};

vi.mock("@config/apiConfig", () => ({ isMisArrConfigured: () => state.configured }));
vi.mock("./useMisAppConfigs", () => ({
  useMisAppConfigs: () => ({
    analysisEnabled: state.analysisEnabled,
    discountsProvidedEnabled: state.discountsProvidedEnabled,
  }),
}));

vi.mock("./useMisUserInfo", () => ({
  useMisUserInfo: () => ({
    data: { privileges: state.privileges },
    isPending: state.isPending,
    isError: state.isError,
    error: state.isError ? new Error("Gateway timed out.") : null,
    refetch: () => {},
  }),
}));

// The registry, as a copy a case can add to: the one way to ask the gate about
// a screen that joined MIS_APPS without being mapped.
vi.mock("@constants/misApps", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@constants/misApps")>();
  return { ...actual, MIS_ITEM_IDS: new Set(actual.MIS_ITEM_IDS) };
});

const { useMisGate } = await import("./useMisGate");
const { MIS_ITEM_IDS } = await import("@constants/misApps");

const gate = () => renderHook(() => useMisGate()).result.current;

const ARR = 987;
const FLASH = 789;
const TOP_LINE = 654;
const DISCOUNTS = 456;

beforeEach(() => {
  state.privileges = [];
  state.isPending = false;
  state.isError = false;
  state.configured = true;
  state.analysisEnabled = true;
  state.discountsProvidedEnabled = false;
});

describe("the ARR privilege", () => {
  it("opens ARR Build", () => {
    state.privileges = [ARR];
    expect(gate().canSee("mis-arr-build")).toBe(true);
  });

  // Test checklist §10.10. The two privileges are independent — the backend
  // pushes each on its own condition, so holding one is the common case, not
  // an edge case.
  it("does not open the Flash Dashboard", () => {
    state.privileges = [ARR];
    expect(gate().canSee("mis-flash")).toBe(false);
  });
});

// Each MIS screen answers to its own privilege, as in the MIS app: the ARR one
// opens the ARR Dashboard and Portfolio, the Top Line one opens Top Line
// Analysis, and a person may hold either alone.
describe("the Top Line privilege", () => {
  it("opens Top Line Analysis and nothing of the ARR screens", () => {
    state.privileges = [TOP_LINE];
    expect(gate().canSee("mis-top-line")).toBe(true);
    expect(gate().canSee("mis-arr-build")).toBe(false);
    expect(gate().canSee("mis-analysis")).toBe(false);
  });

  it("is not opened by the ARR privilege alone", () => {
    state.privileges = [ARR];
    expect(gate().canSee("mis-top-line")).toBe(false);
    expect(gate().canSee("mis-arr-build")).toBe(true);
  });

  it("opens all three screens for someone who holds both", () => {
    state.privileges = [ARR, TOP_LINE];
    for (const id of ["mis-arr-build", "mis-analysis", "mis-top-line"]) {
      expect(gate().canSee(id), id).toBe(true);
    }
  });

  it("is not opened by Portfolio's flag being off or on", () => {
    state.privileges = [TOP_LINE];
    state.analysisEnabled = false;
    expect(gate().canSee("mis-top-line")).toBe(true);
  });
});

// Discounts Provided is a Top Line tab that exists only while the service switches
// it on AND the person holds its own privilege. Neither alone is enough, and the
// ARR and Top Line privileges do not open it.
describe("the Discounts Provided tab", () => {
  const sees = () => gate().canSee("mis-top-line-discounts");

  it("is off when the flag is off, even for someone holding 456", () => {
    state.privileges = [TOP_LINE, DISCOUNTS];
    state.discountsProvidedEnabled = false;
    expect(sees()).toBe(false);
  });

  it("is off when the flag is on but 456 is not held", () => {
    state.privileges = [TOP_LINE, ARR];
    state.discountsProvidedEnabled = true;
    expect(sees()).toBe(false);
  });

  it("is on only when the flag is on and 456 is held", () => {
    state.privileges = [TOP_LINE, DISCOUNTS];
    state.discountsProvidedEnabled = true;
    expect(sees()).toBe(true);
  });

  it("is not opened by 456 alone for the other screens", () => {
    state.privileges = [DISCOUNTS];
    state.discountsProvidedEnabled = true;
    expect(gate().canSee("mis-top-line")).toBe(false);
    expect(gate().canSee("mis-arr-build")).toBe(false);
  });
});

// The Flash Dashboard stays in the MIS app, so its privilege has
// nothing to open here. It must not be read as "some MIS access" either: a
// Flash-only reader told they hold MIS access "just not to this screen" would go
// looking for a screen One WSO2 does not have.
describe("the Flash privilege", () => {
  it("opens no MIS screen here", () => {
    state.privileges = [FLASH];
    expect(gate().canSee("mis-arr-build")).toBe(false);
    expect(gate().canSee("mis-flash")).toBe(false);
  });

  it("adds nothing to the ARR one for someone who holds both", () => {
    state.privileges = [ARR, FLASH];
    expect(gate().canSee("mis-arr-build")).toBe(true);
    expect(gate().canSee("mis-flash")).toBe(false);
  });
});

// Test checklist §10.12. Signing in is not a MIS privilege — which is exactly
// what 987 means everywhere else in this app, and why this case is the one
// most likely to regress.
describe("someone holding neither privilege", () => {
  it("sees no MIS screen at all", () => {
    state.privileges = [];
    for (const id of ["mis-arr-build", "mis-analysis"]) {
      expect(gate().canSee(id), `${id} is visible without a MIS privilege`).toBe(false);
    }
  });

  it("is not let in by One WSO2's own privilege numbers", () => {
    // 993 LEAD, 991 SERVICE_DESK, 999 ADMIN — being a people-app admin says
    // nothing about company revenue reporting.
    state.privileges = [993, 991, 999];
    expect(gate().canSee("mis-arr-build")).toBe(false);
  });
});

// Test checklist §10.13. The sibling gates fail closed via a RESTRICTED_IDS set
// derived from `requires`, which leaves their unrestricted items open by
// default. MIS has no unrestricted items — there is no MIS screen a signed-in
// stranger may see — so the default here is closed outright, which is both
// simpler and stricter. An id the gate has no opinion about is not a bug to be
// discovered in production.
describe("an id outside the MIS registry", () => {
  it("is hidden even from someone holding both privileges", () => {
    state.privileges = [ARR, FLASH];
    expect(gate().canSee("mis-something-added-later")).toBe(false);
  });

  // The other half of failing closed: a registered screen the gate refused
  // would be SAFE, but also invisible to everyone, which is a bug nobody
  // reports because the screen simply never appears. The registry suite asserts
  // that every item routes to this gate; this asserts the gate opens each of
  // them to the ARR privilege.
  // Spec §10.13, and the reason the gate names its screens rather than opening
  // the registry: MIS_APPS is shared with every rail, so an entry that lands
  // there — a Flash screen coming back, say — must not be opened to the ARR
  // privilege by default. Hidden until the gate says who it is for.
  it("is hidden when it joins the registry without a mapping here", () => {
    state.privileges = [ARR, FLASH];
    const registry = MIS_ITEM_IDS as Set<string>;
    registry.add("mis-unmapped");
    try {
      expect(gate().canSee("mis-unmapped")).toBe(false);
    } finally {
      registry.delete("mis-unmapped");
    }
  });

  it("is not something any registered MIS screen quietly became", () => {
    state.privileges = [ARR, TOP_LINE];
    for (const id of MIS_ITEM_IDS) {
      expect(gate().canSee(id), `${id} is in the registry but refused by useMisGate`).toBe(true);
    }
  });
});

// The distinction useMarketingOpsGate documents at length, and the reason this
// gate cannot just return a boolean: "you are not in the group" and "the call
// failed" both leave us without privileges, and they mean opposite things to
// the person reading the screen. Telling someone they lack access when the
// gateway timed out sends them to an admin to fix a permission they already
// hold.
describe("a failed authorization check", () => {
  it("reports an error rather than a denial", () => {
    state.isError = true;
    expect(gate().isError).toBe(true);
    expect(gate().errorMessage).toBe("Gateway timed out.");
  });

  it("is distinguishable from an honest denial", () => {
    state.privileges = [];
    expect(gate().canSee("mis-arr-build")).toBe(false);
    expect(gate().isError).toBe(false);
    expect(gate().errorMessage).toBeUndefined();
  });

  it("still hides every screen, whichever it is", () => {
    state.isError = true;
    expect(gate().canSee("mis-arr-build")).toBe(false);
    expect(gate().canSee("mis-flash")).toBe(false);
  });

  // A switched-off gate asked nothing, but it can still be handed a failure: an
  // identity error is folded into the query's result whether or not the query
  // was enabled (foldIdentityError). Reported, it would put a MIS failure on
  // a perspective that is not Finance.
  it("is not reported while the gate is switched off", () => {
    state.isError = true;
    const off = renderHook(() => useMisGate(false)).result.current;
    expect(off.isError).toBe(false);
    expect(off.errorMessage).toBeUndefined();
  });
});

// A gate that is switched off must never report itself mid-flight: the rail
// asks every perspective for a gate, and a disabled one claiming to be
// resolving would hold up a screen that is not even MIS.
describe("while the check is in flight", () => {
  it("says so, so callers can hold off rather than flash a denial", () => {
    state.isPending = true;
    expect(gate().isResolving).toBe(true);
  });

  it("reports nothing while the gate is switched off", () => {
    state.isPending = true;
    const off = renderHook(() => useMisGate(false)).result.current;
    expect(off.isResolving).toBe(false);
  });

  // With no ARR URL configured the query is disabled, and a disabled query is
  // `isPending` forever — so a gate reading that alone would resolve forever.
  // `usePerspectiveVisibility` waits on every gate before the Finance landing
  // forwards anyone anywhere, so that would strand the whole perspective in
  // every environment where MIS is not configured, which today is most of
  // them. useDueDiligenceGate states the same rule for the same reason.
  it("is not resolving when there is no ARR backend to ask", () => {
    state.configured = false;
    state.isPending = true;
    expect(gate().isResolving).toBe(false);
    expect(gate().canSee("mis-arr-build")).toBe(false);
  });
});

// ---- Portfolio: a privilege AND a flag ---------------------------------
//
// The one MIS screen whose existence is a server-side decision as well as an
// authorization one. `productsUsageEnabled` says whether the screen is part of
// the app at all; the ARR privilege says whether this reader may open it. Both
// have to hold, and they are asked of different backend responses.
//
// Folding the flag in HERE rather than at the call sites is the load-bearing
// part. `SideRail` and `MisShell` both decide what to show by asking
// `canSee`, so a flag consulted separately would be a flag each of them could
// forget — and forgetting it fails OPEN, publishing a screen the backend has
// turned off. The route reads the flag directly as well, but only to tell a
// confirmed `false` (redirect) from an unresolved one (hold, or say so); see
// MisArrAnalysisPage.
describe("Portfolio", () => {
  it("opens for the ARR privilege while the flag is on", () => {
    state.privileges = [ARR];
    expect(gate().canSee("mis-analysis")).toBe(true);
  });

  it("is shut by the flag even for someone holding both privileges", () => {
    state.privileges = [ARR, FLASH];
    state.analysisEnabled = false;
    expect(gate().canSee("mis-analysis")).toBe(false);
  });

  // The flag is not an alternative route in. It says the screen EXISTS, not
  // that anyone may read it.
  it("stays shut for the Flash privilege while the flag is on", () => {
    state.privileges = [FLASH];
    expect(gate().canSee("mis-analysis")).toBe(false);
  });

  // The flag reaches this one screen and no other. A backend that turned ARR
  // Analysis off must not take the Builds down with it.
  it("does not touch the Builds", () => {
    state.privileges = [ARR];
    state.analysisEnabled = false;
    for (const id of ["mis-arr-build", "mis-qrr-build", "mis-mrr-build"]) {
      expect(gate().canSee(id), `${id} was closed by the Portfolio flag`).toBe(true);
    }
  });
});
