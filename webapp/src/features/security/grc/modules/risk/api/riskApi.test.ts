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
import type { AddRiskFormValues } from "../pages/add-risk/types";
import { categoryBasis, likelihoodBasis, actionPlanBasis } from "../pages/add-risk/suggestionBasis";
import {
  buildCreateRiskPayload,
  completeQuarterlyReview,
  fetchQuarterlyReviews,
  previewQuarterlyReview,
} from "./riskApi";

const formValues = (riskAcceptor: AddRiskFormValues["riskAcceptor"]): AddRiskFormValues =>
  ({
    complianceReferences: [],
    riskCategory: "",
    riskAcceptor,
    sourceRegister: "",
    identifiedByType: "TOOL",
    identifiedByName: "",
    identifiedByEmail: "",
    assignedBy: "",
    riskIdentifiedDate: null,
    implementationDate: null,
    reassessmentDate: null,
    assignmentTeam: "",
    riskOwner: "",
    managementApprover: "",
    actionOwner: "",
    actionSteps: [],
    platforms: [],
    customer: "",
    deploymentType: "",
    products: [],
    environments: [],
  }) as unknown as AddRiskFormValues;

describe("buildCreateRiskPayload — risk acceptor", () => {
  it("sends the chosen acceptor", () => {
    expect(buildCreateRiskPayload(formValues("CUSTOMER")).risk_acceptor).toBe("CUSTOMER");
    expect(buildCreateRiskPayload(formValues("WSO2")).risk_acceptor).toBe("WSO2");
  });

  it("leaves it out while none is chosen", () => {
    expect(buildCreateRiskPayload(formValues("")).risk_acceptor).toBeUndefined();
  });
});

describe("buildCreateRiskPayload — AI suggestions", () => {
  const base = {
    riskTitle: "Weak TLS",
    riskDescription: "Old protocol enabled",
    impactDescription: "Traffic can be read",
    complianceReferences: [1],
    riskCategory: 7,
    sourceRegister: 3,
    treatmentStrategy: "MITIGATE",
    actionPlanDescription: "Disable TLS 1.0",
  };
  const withSuggestions = (): AddRiskFormValues =>
    ({
      ...formValues(""),
      ...base,
      aiCategorySuggestion: {
        categoryId: 7,
        reason: "cat reason",
        confidence: "high",
        basis: categoryBasis(base.riskTitle, base.riskDescription, base.complianceReferences),
      },
      aiLikelihoodSuggestion: {
        score: 4,
        reason: "lik reason",
        confidence: "medium",
        basis: likelihoodBasis(
          base.riskTitle,
          base.riskDescription,
          base.impactDescription,
          base.complianceReferences,
          base.riskCategory,
          base.sourceRegister,
        ),
      },
      aiActionPlanSuggestion: {
        description: "Disable TLS 1.0",
        reason: "plan reason",
        confidence: "low",
        used: true,
        basis: actionPlanBasis(
          base.riskTitle,
          base.riskDescription,
          base.riskCategory,
          base.complianceReferences,
          base.treatmentStrategy,
        ),
      },
    }) as unknown as AddRiskFormValues;

  it("sends all three suggestions when they still match the form", () => {
    const payload = buildCreateRiskPayload(withSuggestions());
    expect(payload.ai_category_suggestion).toEqual({ category_id: 7, reason: "cat reason", confidence: "high" });
    expect(payload.ai_likelihood_suggestion).toEqual({ score: 4, reason: "lik reason", confidence: "medium" });
    expect(payload.ai_action_plan_suggestion).toMatchObject({ description: "Disable TLS 1.0", used: true });
  });

  it("drops suggestions once the form they were made for has changed", () => {
    const payload = buildCreateRiskPayload({ ...withSuggestions(), riskTitle: "Something else" });
    expect(payload.ai_category_suggestion).toBeUndefined();
    expect(payload.ai_likelihood_suggestion).toBeUndefined();
    expect(payload.ai_action_plan_suggestion).toBeUndefined();
  });
});

describe("quarterly review API", () => {
  const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body }) as Response;
  const status = (code: number, body: unknown = {}) =>
    ({ ok: false, status: code, statusText: "err", json: async () => body }) as Response;

  it("lists the registers, and treats a 404 (feature off) as none", async () => {
    const authFetch = vi.fn().mockResolvedValueOnce(ok({ registers: [{ register_id: 3 }] })).mockResolvedValueOnce(status(404));
    expect(await fetchQuarterlyReviews(authFetch)).toEqual([{ register_id: 3 }]);
    expect(await fetchQuarterlyReviews(authFetch)).toEqual([]);
    expect(String(authFetch.mock.calls[0][0])).toMatch(/\/api\/v1\/risks\/quarterly-reviews$/);
  });

  it("does not hide a real failure behind an empty list", async () => {
    const authFetch = vi.fn().mockResolvedValue(status(500, { message: "boom" }));
    await expect(fetchQuarterlyReviews(authFetch)).rejects.toThrow("boom");
  });

  it("previews with a GET and completes with a POST, to the register/year/quarter path", async () => {
    const authFetch = vi.fn().mockResolvedValue(ok({}));
    await previewQuarterlyReview(authFetch, 3, 2026, "Q4");
    await completeQuarterlyReview(authFetch, 3, 2026, "Q4");

    expect(String(authFetch.mock.calls[0][0])).toMatch(/\/quarterly-reviews\/3\/2026\/Q4\/preview$/);
    expect(authFetch.mock.calls[0][1]).toBeUndefined();
    expect(String(authFetch.mock.calls[1][0])).toMatch(/\/quarterly-reviews\/3\/2026\/Q4\/complete$/);
    expect(authFetch.mock.calls[1][1]).toMatchObject({ method: "POST" });
  });

  it("carries the HTTP status on a refusal, so the UI can tell a 409 from a 502", async () => {
    const authFetch = vi.fn().mockResolvedValue(status(409, { message: "already completed" }));
    await expect(completeQuarterlyReview(authFetch, 3, 2026, "Q4")).rejects.toMatchObject({
      message: "already completed",
      status: 409,
    });
  });
});
