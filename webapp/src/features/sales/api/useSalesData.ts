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

// Reads from the Echo (meet-app) backend.
//
// Every key is scoped to the signed-in subject so switching accounts in one tab
// cannot serve the previous user's meetings from cache — the list is filtered
// by the caller's own access, so the rows themselves are user-specific.

import { useMemo } from "react";
import { useQueries, useQuery, type UseQueryResult } from "@tanstack/react-query";
import { useAsgardeo } from "@asgardeo/react";
import { authedGet, HttpError, RequestTimeoutError } from "@api/http";
import { useAccessToken } from "@hooks/useAccessToken";
import {
  buildMeetingsUrl,
  salesServiceUrls,
  isSalesBackendConfigured,
} from "@config/apiConfig";
import { foldIdentityError, useAsgardeoSub } from "@hooks/useAsgardeoSub";
import {
  echoRead,
  isForbidden,
  MEET_APP_QUICK_READ,
  MEET_APP_READ,
  meetAppRetry,
  salesRetry,
  type TimeoutLadder,
  withTimeoutLadder,
} from "../util/salesError";
import { forgetSalesAccess, readSalesAccess, saveSalesAccess } from "./salesAccessCache";
import type {
  AttachmentList,
  SalesAccess,
  SalesUserInfo,
  Meeting,
  MeetingList,
  PlaybackUrl,
  Regions,
  SmartNotes,
  Transcript,
} from "./salesTypes";

export { isSalesBackendConfigured };

/** Everything every query here needs, gathered once. */
function useSalesQueryBasis() {
  const { isSignedIn } = useAsgardeo();
  const getAccessToken = useAccessToken();
  const { state: subState, retry: retryIdentity } = useAsgardeoSub();
  const userSub = subState.status === "ready" ? subState.sub : undefined;
  const ready = isSignedIn && isSalesBackendConfigured() && Boolean(userSub);
  return { getAccessToken, subState, retryIdentity, userSub, ready };
}

/**
 * authedGet for a meet-app read, one attempt per entry of `ladder` — see
 * withTimeoutLadder for why the retries on a timeout happen here.
 */
function meetAppGet<T>(url: string, getAccessToken: () => Promise<string>, ladder: TimeoutLadder): Promise<T> {
  return withTimeoutLadder(ladder, async (options) => authedGet<T>(url, await getAccessToken(), undefined, options));
}

/**
 * What the caller may do in Sales: meet-app's privileges, and their work email.
 *
 * Also the query whose 403 tells us the caller is in no authorised group, since
 * the service refuses every endpoint in that case — so the page asks this one
 * question rather than showing four copies of the same refusal.
 *
 * Starts from meet-app's last answer for this account when this browser has one
 * (salesAccessCache), so Sales opens at once instead of waiting on a request the
 * gateway may hold for 15 s, and asks again in the background once that answer is
 * older than staleTime. What happens next is decided by presentAnswer:
 *
 *   - a new answer replaces the remembered one, on screen and in storage;
 *   - a 403 wins: the remembered answer is erased and the caller sees the
 *     no-access screen, and keeps seeing it until meet-app says otherwise;
 *   - a check that got no answer (held, timed out, a network failure or a 5xx)
 *     keeps the answer already on screen rather than closing Sales over it;
 *   - any other failure (a 401, another 4xx) closes Sales as before.
 *
 * With nothing remembered (a first visit, another browser, after sign-out) it
 * waits for meet-app, as before. meet-app checks every request itself, so all of
 * this only decides what is shown.
 */
export function useSalesUserInfo(enabled = true) {
  const { getAccessToken, subState, retryIdentity, userSub, ready } = useSalesQueryBasis();
  // Read once per account, so the remembered answer and its date can't disagree (an
  // entry read just inside MAX_AGE_DAYS and again just outside it would otherwise be
  // dated "now", and count as fresh).
  const remembered = useMemo(() => (userSub ? readSalesAccess(userSub) : undefined), [userSub]);
  const query = useQuery<SalesAnswer>({
    queryKey: ["sales-user-info", userSub],
    // `enabled` lets the rail ask only while Sales is the open perspective, rather than
    // calling meet-app from every page. Same key, so the rail and the page share one request.
    enabled: ready && enabled,
    queryFn: async (): Promise<SalesAnswer> => {
      const sub = userSub as string;
      // When the question was sent: an answer to one sent before a sign-out in any
      // tab is not remembered (see saveSalesAccess).
      const askedAt = Date.now();
      try {
        const info = await meetAppGet<SalesUserInfo>(salesServiceUrls.userInfo, getAccessToken, MEET_APP_QUICK_READ);
        const access: SalesAccess = { privileges: info.privileges, workEmail: info.workEmail };
        saveSalesAccess(sub, access, Date.now(), askedAt);
        return { kind: "allowed", access };
      } catch (error) {
        if (error instanceof HttpError && isForbidden(error)) {
          forgetSalesAccess(sub);
          return { kind: "refused", error };
        }
        throw error;
      }
    },
    // Used only when the query for this account is first created. `savedAt` as the
    // update time means an answer older than staleTime is asked again on mount.
    initialData: remembered ? { kind: "allowed", access: remembered.access } : undefined,
    initialDataUpdatedAt: remembered?.savedAt,
    staleTime: 5 * 60 * 1000,
    // The app-wide client turns refetch-on-mount off. Without it a remembered answer
    // would be shown and never checked again; with it, only a stale one is re-asked.
    refetchOnMount: true,
    retry: meetAppRetry,
  });
  return foldIdentityError(presentAnswer(query), subState, retryIdentity);
}

/**
 * meet-app's last answer, as the query holds it.
 *
 * A refusal is kept as data rather than only thrown. React Query keeps the last
 * successful data through a failed fetch, so if a 403 were only an error, the
 * privileges from before it would still be in the query, and the next held
 * request would bring them back on screen. As data, the refusal is what is
 * kept, and only a new answer from meet-app replaces it.
 */
type SalesAnswer = { kind: "allowed"; access: SalesAccess } | { kind: "refused"; error: HttpError };

/**
 * True for a failure that says nothing about the caller's access, because
 * meet-app never answered: a request held past its timeout, a network failure,
 * or a 5xx, 408 or 429 from the gateway. A 401 or any other 4xx is an answer.
 */
function isUnanswered(error: unknown): boolean {
  if (error instanceof RequestTimeoutError) return true;
  if (error instanceof HttpError) return error.status >= 500 || error.status === 408 || error.status === 429;
  // fetch rejects with a TypeError when there was no response at all.
  return error instanceof TypeError;
}

/**
 * The query, as the Sales gates and page shell read it: data is the caller's
 * access, and an error is a reason to close Sales.
 */
function presentAnswer(query: UseQueryResult<SalesAnswer, Error>): UseQueryResult<SalesAccess, Error> {
  const answer = query.data;
  if (answer?.kind === "refused") {
    return {
      ...query,
      data: undefined,
      isError: true,
      isSuccess: false,
      isLoadingError: false,
      isRefetchError: query.isRefetchError,
      status: "error" as const,
      error: answer.error,
    } as unknown as UseQueryResult<SalesAccess, Error>;
  }
  if (query.isError) {
    if (answer?.kind === "allowed" && isUnanswered(query.error)) {
      return {
        ...query,
        data: answer.access,
        isError: false,
        isRefetchError: false,
        isLoadingError: false,
        isSuccess: true,
        status: "success" as const,
        error: null,
      } as unknown as UseQueryResult<SalesAccess, Error>;
    }
    return { ...query, data: undefined } as unknown as UseQueryResult<SalesAccess, Error>;
  }
  return { ...query, data: answer?.access } as unknown as UseQueryResult<SalesAccess, Error>;
}

/**
 * The regions the filter offers.
 *
 * Deployment-wide rather than per-user, but still keyed by subject: whether the
 * call succeeds at all depends on the caller's group, so a 403 cached under a
 * shared key would follow the next account into the tab.
 */
export function useSalesRegions() {
  const { getAccessToken, userSub, ready } = useSalesQueryBasis();
  return useQuery<Regions>({
    queryKey: ["sales-regions", userSub],
    enabled: ready,
    queryFn: () => meetAppGet<Regions>(salesServiceUrls.regions, getAccessToken, MEET_APP_QUICK_READ),
    // Regions change about never; an hour keeps the filter from re-fetching on
    // every visit to the page.
    staleTime: 60 * 60 * 1000,
    retry: meetAppRetry,
  });
}

export interface MeetingsQueryParams {
  /** Title search. Sent as `searchString`; see buildMeetingsUrl for why. */
  search: string | null;
  /** Region name, or null for every region. */
  region: string | null;
  /** True for the Echo scope: only meetings the calendar add-on registered. */
  echoOnly: boolean;
  page: number;
  pageSize: number;
  /** False while another source serves the list (the Echo scope from the Echo backend). */
  enabled?: boolean;
}

/**
 * One page of meetings.
 *
 * Paging is server-side: the key carries every filter AND the page, so moving
 * between pages is a cache hit on the way back rather than a refetch, and
 * changing a filter is a different key rather than a mutation of this one.
 *
 * `refetchOnMount` is opted back in because the app-wide client disables it.
 * A meeting list that never refreshed on returning to the page would show a
 * cancelled meeting as active for as long as the tab stayed open.
 */
export function useMeetings(params: MeetingsQueryParams) {
  const { getAccessToken, subState, retryIdentity, userSub, ready } = useSalesQueryBasis();
  const { search, region, echoOnly, page, pageSize, enabled = true } = params;

  const query = useQuery<MeetingList>({
    // Every scope lists only meetings that have already ended. The cutoff is "now", and
    // it is produced inside the fetch rather than passed in: a caller computing it once
    // would freeze the list at the moment the scope was chosen, and as part of the key it
    // would make every render a new key. Each fetch recomputes the cutoff below. There is
    // no polling: an open page refreshes on a filter, page or search change, or on remount.
    queryKey: ["sales-meetings", userSub, search, region, echoOnly, page, pageSize],
    enabled: ready && enabled,
    queryFn: () =>
      meetAppGet<MeetingList>(
        buildMeetingsUrl({
          searchString: search,
          region,
          endTime: new Date().toISOString(),
          source: echoOnly ? "echo" : null,
          limit: pageSize,
          offset: page * pageSize,
        }),
        getAccessToken,
        MEET_APP_READ,
      ),
    staleTime: 60 * 1000,
    refetchOnMount: true,

    // Keeps the previous page's rows on screen while the next one loads, so
    // paging doesn't collapse the table to a spinner and back — but only for the
    // same signed-in user. previousData is whatever the LAST key showed, even one
    // keyed to another account, so without this check a change of subject would
    // briefly show the previous user's meetings.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1] === userSub ? previous : undefined,
    
    retry: meetAppRetry,
  });
  return foldIdentityError(query, subState, retryIdentity);
}

/**
 * One meeting's Drive attachments, fetched only once a row is opened.
 *
 * `enabled` on a non-null id rather than a separate imperative fetch, so the
 * dialog gets React Query's loading and error states for free and a second
 * open of the same row is instant.
 *
 * Worth knowing: this GET has a side effect on the server — it grants the host
 * editor permission on any video/mp4 attachment. That is why it is not
 * prefetched for every visible row.
 */
export function useMeetingAttachments(meetingId: number | null) {
  const { getAccessToken, userSub, ready } = useSalesQueryBasis();
  return useQuery<AttachmentList>({
    queryKey: ["sales-attachments", userSub, meetingId],
    enabled: ready && meetingId !== null,
    queryFn: async () =>
      authedGet<AttachmentList>(
        salesServiceUrls.attachments(meetingId as number),
        await getAccessToken(),
        undefined,
        echoRead,
      ),
    staleTime: 5 * 60 * 1000,
    retry: salesRetry,
  });
}

/**
 * A signed URL for streaming one meeting's recording.
 *
 * `enabled` on a non-null id, so nothing is requested until someone actually opens a
 * recording.
 *
 * `staleTime: 0` and no caching beyond the component's life: the URL expires, and a cached
 * one handed to a player an hour later is a token that fails on its first range request.
 
 * No retry on an answer: the failures here are 404 (playback not configured, or no
 * recording attached yet) and 403 (not your meeting), both final. A timeout is retried
 * inside meetAppGet, since it says nothing about the answer.
 */
export function useRecordingPlayback(meetingId: number | null, recordingId?: number) {
  const { getAccessToken, userSub, ready } = useSalesQueryBasis();
  return useQuery<PlaybackUrl>({
    // The part is in the key: each recording of a call has its own file and its own URL.
    queryKey: ["sales-playback", userSub, meetingId, recordingId ?? null],
    enabled: ready && meetingId !== null,
    queryFn: () =>
      meetAppGet<PlaybackUrl>(
        salesServiceUrls.playback(meetingId as number, recordingId),
        getAccessToken,
        MEET_APP_QUICK_READ,
      ),
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
}

/**
 * One meeting, resolved from its id alone.
 *
 * What the detail page loads from. Deliberately not read out of the list's cache: a page
 * reached by a shared link or a refresh has no list behind it, and a page that only worked
 * when you arrived by clicking would be a page that breaks exactly when someone shares it.
 */
export function useMeeting(meetingId: number | null) {
  const { getAccessToken, subState, retryIdentity, userSub, ready } = useSalesQueryBasis();
  const query = useQuery<Meeting>({
    queryKey: ["sales-meeting", userSub, meetingId],
    enabled: ready && meetingId !== null,
    queryFn: () =>
      meetAppGet<Meeting>(
        salesServiceUrls.meetingById(meetingId as number),
        getAccessToken,
        MEET_APP_QUICK_READ,
      ),
    staleTime: 60 * 1000,
    retry: meetAppRetry,
  });
  return foldIdentityError(query, subState, retryIdentity);
}

/**
 * The transcript, as timed lines.
 *
 * `enabled` on a non-null id so nothing is fetched until the tab is openedd.
 *
 * No retry on an answer: the failures are 404 (no timed transcript for this meeting) and
 * 403 (not yours), both final. A timeout is retried inside meetAppGet.
 */
export function useTranscript(meetingId: number | null, transcriptId?: number) {
  const { getAccessToken, userSub, ready } = useSalesQueryBasis();
  return useQuery<Transcript>(transcriptQuery(getAccessToken, userSub, ready, meetingId, transcriptId));
}

/**
 * Every transcript of a call, one query each, in the order given.
 *
 * Shares its cache with useTranscript: the same part fetched by the timeline and the
 * Transcript tab is one request. An empty list asks for the backend's default transcript,
 * as a meeting from before parts were listed had only that one.
 */
export function useTranscripts(meetingId: number | null, transcriptIds: readonly number[]) {
  const { getAccessToken, userSub, ready } = useSalesQueryBasis();
  const ids: (number | undefined)[] = transcriptIds.length > 0 ? [...transcriptIds] : [undefined];
  return useQueries({
    queries: ids.map((id) => transcriptQuery(getAccessToken, userSub, ready, meetingId, id)),
  });
}

function transcriptQuery(
  getAccessToken: () => Promise<string>,
  userSub: string | undefined,
  ready: boolean,
  meetingId: number | null,
  transcriptId: number | undefined,
) {
  return {
    queryKey: ["sales-transcript", userSub, meetingId, transcriptId ?? null],
    enabled: ready && meetingId !== null,
    queryFn: () =>
      meetAppGet<Transcript>(
        salesServiceUrls.transcript(meetingId as number, transcriptId),
        getAccessToken,
        MEET_APP_READ,
      ),
    // A finished meeting's transcript never changes, so it is worth holding for the visit.
    staleTime: 30 * 60 * 1000,
    retry: false,
  };
}

/** One smart notes of the call, as plain text. Same gating and reasoning as useTranscript. */
export function useSmartNotes(meetingId: number | null, smartNoteId?: number) {
  const { getAccessToken, userSub, ready } = useSalesQueryBasis();
  return useQuery<SmartNotes>({
    queryKey: ["sales-smart-notes", userSub, meetingId, smartNoteId ?? null],
    enabled: ready && meetingId !== null,
    queryFn: () =>
      meetAppGet<SmartNotes>(
        salesServiceUrls.smartNotes(meetingId as number, smartNoteId),
        getAccessToken,
        MEET_APP_READ,
      ),
    staleTime: 30 * 60 * 1000,
    retry: false,
  });
}
