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

import { useCallback } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { authedDelete, authedGet, authedPatch, authedPost, authedPut, HttpError } from "@api/http";
import { httpRetry } from "@api/errors";
import { useAccessToken } from "@hooks/useAccessToken";
import { flightDeckServiceUrls } from "@config/apiConfig";
import { ROOT } from "../api/flightDeckClient";
import { useFlightDeckBasis } from "../api/useFlightDeckHome";
import type { Journey, JourneyMaterial, JourneyProduct, JourneySection, JourneyStage, ProductContentPage, ProductItem } from "../journey/journeyTypes";

const str = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : fallback);
const strOrNull = (v: unknown): string | null => (typeof v === "string" ? v : null);
const rec = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const status = (v: unknown): "DRAFT" | "PUBLISHED" => (v === "PUBLISHED" ? "PUBLISHED" : "DRAFT");

/** What the backend sent for a journey, made safe to draw: one odd entry never stops the page. */
export function readJourney(raw: unknown): Journey | null {
  const j = rec(raw);
  const product = rec(j.product);
  if (typeof product.code !== "string" || !Array.isArray(j.stages)) return null;
  const stages: JourneyStage[] = j.stages.map(rec).filter((s) => typeof s.key === "string").map((s) => ({
    key: s.key as string,
    number: str(s.number),
    title: str(s.title, str(s.key)),
    question: strOrNull(s.question),
    summary: strOrNull(s.summary),
    internalOnly: s.internalOnly === true,
    materials: (Array.isArray(s.items) ? s.items : []).map(rec).map((i) => rec(i.item)).filter((c) => typeof c.contentId === "number").map((c): JourneyMaterial => ({
      contentId: c.contentId as number, name: str(c.name), contentType: str(c.contentType), contentLink: str(c.contentLink), note: strOrNull(c.note),
    })),
    sections: (Array.isArray(s.sections) ? s.sections : []).map(rec).filter((x) => typeof x.id === "number").map((x): JourneySection => ({ id: x.id as number, title: str(x.title), block: x.block })),
    sectionsRevision: str(s.sectionsRevision),
  }));
  return { code: product.code, name: str(product.name, product.code), status: status(product.status), stages };
}

/** A product's journey, or `null` when there is none the person may see. */
export function useJourney(code: string) {
  const { getAccessToken, userSub, ready } = useFlightDeckBasis();
  return useQuery<Journey | null>({
    queryKey: [ROOT, userSub, "journey", code],
    enabled: ready && code !== "",
    queryFn: async () => {
      const token = await getAccessToken();
      try {
        return readJourney(await authedGet<unknown>(flightDeckServiceUrls.journey(code), token));
      } catch (error) {
        if (error instanceof HttpError && error.status === 404) return null;
        throw error;
      }
    },
    staleTime: 30 * 1000,
    retry: httpRetry,
  });
}

/** The products, for the lists that link to a journey. Drafts come only to Sales Admins. */
export function useJourneyProducts(enabled = true) {
  const { getAccessToken, userSub, ready } = useFlightDeckBasis();
  return useQuery<JourneyProduct[]>({
    queryKey: [ROOT, userSub, "journey-products"],
    enabled: ready && enabled,
    queryFn: async () => {
      const token = await getAccessToken();
      const raw = await authedGet<unknown>(flightDeckServiceUrls.journeyProducts(), token);
      return (Array.isArray(raw) ? raw : []).map(rec).filter((p) => typeof p.code === "string").map((p) => ({
        code: p.code as string, name: str(p.name, p.code as string), status: status(p.status), scene: str(p.scene, "formation"), stageCount: typeof p.stageCount === "number" ? p.stageCount : 0,
      }));
    },
    staleTime: 60 * 1000,
    retry: httpRetry,
  });
}

export const PRODUCT_CONTENT_PAGE = 24;

/** What the backend sent for a page of a product's content, made safe to draw. */
export function readProductContents(raw: unknown): ProductContentPage {
  const page = rec(raw);
  const items = (Array.isArray(page.items) ? page.items : []).map(rec).filter((c) => typeof c.contentId === "number").map((c): ProductItem => ({
    contentId: c.contentId as number, name: str(c.name), contentType: str(c.contentType), contentLink: str(c.contentLink),
    tags: (Array.isArray(c.tags) ? c.tags : []).filter((t): t is string => typeof t === "string"),
  }));
  return { items, total: typeof page.total === "number" ? page.total : items.length };
}

/** Everything in the Library that belongs to a product (its All content view), a page at a time. */
export function useProductContents(code: string, enabled: boolean) {
  const { getAccessToken, userSub, ready } = useFlightDeckBasis();
  return useInfiniteQuery<ProductContentPage>({
    queryKey: [ROOT, userSub, "journey-contents", code],
    enabled: ready && enabled && code !== "",
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const token = await getAccessToken();
      return readProductContents(await authedGet<unknown>(flightDeckServiceUrls.journeyProductContents(code, PRODUCT_CONTENT_PAGE, pageParam as number), token));
    },
    getNextPageParam: (last, all) => {
      const loaded = all.reduce((n, p) => n + p.items.length, 0);
      return loaded < last.total && last.items.length > 0 ? loaded : undefined;
    },
    staleTime: 60 * 1000,
    retry: httpRetry,
  });
}

export interface NewStage { key: string; number: string; title: string; question?: string }
export interface StageText { number?: string; title?: string; question?: string | null }

/** The edits a Sales Admin makes to a journey. Each one saves at once and reloads the journey. */
export function useJourneyEditor(code: string) {
  const getAccessToken = useAccessToken();
  const { userSub } = useFlightDeckBasis();
  const queryClient = useQueryClient();
  const key = [ROOT, userSub, "journey", code];
  const mutation = useMutation<void, Error, (token: string) => Promise<unknown>>({
    retry: false,
    mutationFn: async (call) => { await call(await getAccessToken()); },
    // The product list shows a journey's status and stage count, so it is refreshed along with the journey.
    onSettled: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: key, refetchType: "all" }),
      queryClient.invalidateQueries({ queryKey: [ROOT, userSub, "journey-products"], refetchType: "all" }),
    ]),
  });
  const { mutateAsync } = mutation;
  const run = useCallback((call: (token: string) => Promise<unknown>) => mutateAsync(call), [mutateAsync]);
  return {
    pending: mutation.isPending,
    error: mutation.error,
    reset: mutation.reset,
    saveSections: (stageKey: string, sections: { id?: number; title: string; block: unknown }[], basedOn?: string) =>
      run((t) => authedPut(flightDeckServiceUrls.journeyStageSections(code, stageKey), t, basedOn ? { sections, basedOn } : { sections })),
    setMaterials: (stageKey: string, items: { contentId: number; note?: string | null }[]) =>
      run((t) => authedPut(flightDeckServiceUrls.journeyStageItems(code, stageKey), t, { items })),
    addStage: (stage: NewStage) => run((t) => authedPost(flightDeckServiceUrls.journeyStages(code), t, stage)),
    updateStage: (stageKey: string, text: StageText) => run((t) => authedPatch(flightDeckServiceUrls.journeyStage(code, stageKey), t, text)),
    removeStage: (stageKey: string) => run((t) => authedDelete(flightDeckServiceUrls.journeyStage(code, stageKey), t)),
    orderStages: (keys: string[]) => run((t) => authedPut(flightDeckServiceUrls.journeyStageOrder(code), t, { keys })),
    setStatus: (next: "DRAFT" | "PUBLISHED") => run((t) => authedPatch(flightDeckServiceUrls.journeyProduct(code), t, { status: next })),
  };
}

/** Adds a journey for a new product, starting from the standard stages. */
export function useCreateJourney() {
  const getAccessToken = useAccessToken();
  const { userSub } = useFlightDeckBasis();
  const queryClient = useQueryClient();
  return useMutation<void, Error, { code: string; name: string }>({
    retry: false,
    mutationFn: async (p) => { await authedPost(flightDeckServiceUrls.journeyProducts(), await getAccessToken(), p); },
    // The new product's journey may already be cached as missing (someone opened its address first), so refresh that too.
    onSettled: (_data, _error, variables) => Promise.all([
      queryClient.invalidateQueries({ queryKey: [ROOT, userSub, "journey-products"], refetchType: "all" }),
      queryClient.invalidateQueries({ queryKey: [ROOT, userSub, "journey", variables.code], refetchType: "all" }),
    ]),
  });
}
