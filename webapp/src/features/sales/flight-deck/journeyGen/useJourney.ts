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

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { authedDelete, authedGet, authedPost, authedPut, HttpError } from "@api/http";
import { httpRetry } from "@api/errors";
import { useAccessToken } from "@hooks/useAccessToken";
import { flightDeckServiceUrls } from "@config/apiConfig";
import { ROOT } from "../api/flightDeckClient";
import { useFlightDeckBasis } from "../api/useFlightDeckHome";
import {
  readAdminJourney,
  readAdminSection,
  readJourneyProducts,
  readSizePlan,
  readSellerJourney,
  type AdminJourney,
  type AdminSection,
  type SectionFormat,
  type SizePlan,
  type JourneyProduct,
  type SellerJourney,
  type StageKey,
} from "./journeyTypes";

/** While the AI is writing a draft the page asks again this often, so the draft shows up without a reload; it stops when none is being written. */
export const WRITING_POLL_MS = 5000;

const FAMILY = "journey";

/** The products with a journey, as the caller may see them. */
export function useJourneyProducts() {
  const { getAccessToken, userSub, ready } = useFlightDeckBasis();
  return useQuery<JourneyProduct[]>({
    queryKey: [ROOT, userSub, FAMILY, "products"],
    enabled: ready,
    queryFn: async () => readJourneyProducts(await authedGet<unknown>(flightDeckServiceUrls.generatedJourneyProducts(), await getAccessToken())),
    staleTime: 30 * 1000,
    retry: httpRetry,
  });
}

/** One product's published journey. `null` when there is no such product page, or it is not open to this person. */
export function useJourney(routeId: number | null) {
  const { getAccessToken, userSub, ready } = useFlightDeckBasis();
  return useQuery<SellerJourney | null>({
    queryKey: [ROOT, userSub, FAMILY, "product", routeId],
    enabled: ready && routeId !== null,
    queryFn: async () => {
      const token = await getAccessToken();
      try {
        const journey = readSellerJourney(await authedGet<unknown>(flightDeckServiceUrls.generatedJourneyProduct(routeId as number), token));
        // An answer that can't be read is a failed load (with a Retry), not "no such journey": only a 404 says that.
        if (!journey) throw new Error("The server's answer could not be read.");
        return journey;
      } catch (error) {
        if (error instanceof HttpError && error.status === 404) return null;
        throw error;
      }
    },
    staleTime: 30 * 1000,
    retry: httpRetry,
  });
}

/** Everything of one product's journey for an admin: drafts, published copies, linked contents and status. */
export function useAdminJourney(routeId: number | null, enabled: boolean) {
  const { getAccessToken, userSub, ready } = useFlightDeckBasis();
  return useQuery<AdminJourney | null>({
    queryKey: [ROOT, userSub, FAMILY, "admin", routeId],
    enabled: ready && enabled && routeId !== null,
    queryFn: async () => {
      const token = await getAccessToken();
      try {
        const journey = readAdminJourney(await authedGet<unknown>(flightDeckServiceUrls.adminJourney(routeId as number), token));
        if (!journey) throw new Error("The server's answer could not be read.");
        return journey;
      } catch (error) {
        if (error instanceof HttpError && error.status === 404) return null;
        throw error;
      }
    },
    staleTime: 0,
    // A draft is written, and long contents are summarised, on the server, with or without the admin there: while either is going on the
    // page looks again every few seconds, and only while it is open and showing (a hidden tab does not poll).
    refetchInterval: (query) => (query.state.data?.sections.some((s) => s.generation.status === "generating" || s.summaries.some((m) => m.status === "summarizing")) ? WRITING_POLL_MS : false),
    retry: httpRetry,
  });
}

/** A change an admin makes: nothing is sent unless signed in with a backend, and every journey list is read again afterwards. */
function useJourneyChange<TVars, TResult>(run: (vars: TVars, token: string) => Promise<TResult>) {
  const getAccessToken = useAccessToken();
  const { userSub, ready } = useFlightDeckBasis();
  const queryClient = useQueryClient();
  return useMutation<TResult, Error, TVars>({
    retry: false,
    mutationFn: async (vars) => {
      if (!ready) throw new Error("Flight Deck isn't connected.");
      return run(vars, await getAccessToken());
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: [ROOT, userSub, FAMILY], refetchType: "all" }),
  });
}

/** The section the server sent back; a body that is not one is a failure, not a success with nothing in it. */
function sectionOf(raw: unknown): AdminSection {
  const section = readAdminSection(raw);
  if (!section) throw new Error("The server's answer could not be read.");
  return section;
}

/** Adds a section to a stage of a product's journey. */
export function useAddJourneySection() {
  return useJourneyChange<{ routeId: number; stage: StageKey; title: string; format: SectionFormat; prompt: string; showSources: boolean }, AdminSection>(async ({ routeId, stage, title, format, prompt, showSources }, token) =>
    sectionOf(await authedPost<unknown>(flightDeckServiceUrls.adminJourneySections(routeId), token, { stage, title, format, prompt: prompt.trim() || null, showSources })));
}

/** What an admin can change about a section; what is left out stays as it is. */
export function useUpdateJourneySection() {
  return useJourneyChange<{ sectionId: number; title?: string; format?: SectionFormat; prompt?: string; showSources?: boolean }, AdminSection>(async ({ sectionId, ...changes }, token) =>
    sectionOf(await authedPut<unknown>(flightDeckServiceUrls.adminJourneySection(sectionId), token, changes)));
}

/** Deletes a section, with what was written for it. */
export function useDeleteJourneySection() {
  return useJourneyChange<{ sectionId: number }, void>(({ sectionId }, token) => authedDelete(flightDeckServiceUrls.adminJourneySection(sectionId), token));
}

/** Puts the sections of a stage in a new order. */
export function useReorderJourneySections() {
  return useJourneyChange<{ routeId: number; stage: StageKey; sectionIds: number[] }, void>(async ({ routeId, stage, sectionIds }, token) => {
    await authedPut(flightDeckServiceUrls.adminJourneyOrder(routeId), token, { stage, sectionIds });
  });
}

/** Replaces the contents linked to a section. */
export function useSetJourneyContents() {
  return useJourneyChange<{ sectionId: number; contentIds: number[] }, AdminSection>(async ({ sectionId, contentIds }, token) => sectionOf(await authedPut<unknown>(flightDeckServiceUrls.adminJourneyContents(sectionId), token, { contentIds })));
}

/** Starts the writing and returns at once; the draft is saved on the server when it is done. `edit` revises the current draft as the instruction asks. */
export function useGenerateJourneySection() {
  return useJourneyChange<{ sectionId: number; prompt?: string; edit?: boolean; confirm?: boolean }, AdminSection>(async ({ sectionId, prompt, edit, confirm }, token) =>
    sectionOf(await authedPost<unknown>(flightDeckServiceUrls.adminJourneyGenerate(sectionId), token, { prompt: prompt?.trim() || null, edit: edit === true, confirm: confirm === true })));
}

/**
 * How long the contents linked to a section are together. It asks the server, which reads the index, so it is only asked while the size
 * dialog is open, and again when a summary starts or finishes (`signature` changes).
 */
export function useJourneySizePlan(sectionId: number, signature: string) {
  const { getAccessToken, userSub, ready } = useFlightDeckBasis();
  return useQuery<SizePlan>({
    queryKey: [ROOT, userSub, FAMILY, "size", sectionId, signature],
    enabled: ready,
    queryFn: async () => {
      const plan = readSizePlan(await authedGet<unknown>(flightDeckServiceUrls.adminJourneySize(sectionId), await getAccessToken()));
      if (!plan) throw new Error("The server's answer could not be read.");
      return plan;
    },
    staleTime: 0,
    gcTime: 0,
    // The check is made again when a summary starts or finishes; the last answer stays on screen until the new one is there.
    placeholderData: keepPreviousData,
    retry: httpRetry,
  });
}

/** Starts summarising the chosen contents in the background and returns at once; the summaries show on the section as they are made. */
export function useSummarizeJourneyContents() {
  return useJourneyChange<{ sectionId: number; contentIds: number[] }, AdminSection>(async ({ sectionId, contentIds }, token) =>
    sectionOf(await authedPost<unknown>(flightDeckServiceUrls.adminJourneySummarize(sectionId), token, { contentIds })));
}

/** One content an admin puts in a "contents only" section: a Library content (by id) or a link with a title. */
export type MediaInput = { kind: "content"; contentId: number } | { kind: "link"; title: string; link: string; /** A library picture or an image address; left out for the default. */ picture?: string };

/** Saves the contents of a "contents only" section as its new draft. `generatedAt` is the draft the admin looked at (none when there was none): the server refuses (409) if it has changed since. */
export function useSaveJourneyMedia() {
  return useJourneyChange<{ sectionId: number; items: MediaInput[]; generatedAt: string | null }, AdminSection>(async ({ sectionId, items, generatedAt }, token) =>
    sectionOf(await authedPut<unknown>(flightDeckServiceUrls.adminJourneyMedia(sectionId), token, { items, generatedAt })));
}

/** Saves the admin's own edit of the draft as the new draft. `generatedAt` is the draft they edited: the server refuses (409) if it has changed since. */
export function useEditJourneyDraft() {
  return useJourneyChange<{ sectionId: number; block: Record<string, unknown>; generatedAt: string }, AdminSection>(async ({ sectionId, block, generatedAt }, token) =>
    sectionOf(await authedPut<unknown>(flightDeckServiceUrls.adminJourneyDraft(sectionId), token, { block, generatedAt })));
}

/** Brings back the draft before the latest one, once. */
export function useUndoJourneySection() {
  return useJourneyChange<{ sectionId: number }, AdminSection>(async ({ sectionId }, token) => sectionOf(await authedPost<unknown>(flightDeckServiceUrls.adminJourneyUndo(sectionId), token, {})));
}

/** `generatedAt` is the draft the admin was looking at: the server refuses (409) if the draft has changed since. */
export function usePublishJourneySection() {
  return useJourneyChange<{ sectionId: number; generatedAt: string }, AdminSection>(async ({ sectionId, generatedAt }, token) => sectionOf(await authedPost<unknown>(flightDeckServiceUrls.adminJourneyPublish(sectionId), token, { generatedAt })));
}

/** Takes a section's published text away from sellers. The draft stays. */
export function useUnpublishJourneySection() {
  return useJourneyChange<{ sectionId: number }, AdminSection>(async ({ sectionId }, token) => sectionOf(await authedPost<unknown>(flightDeckServiceUrls.adminJourneyUnpublish(sectionId), token, {})));
}
