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

// Shared error helpers for the Echo feature, re-exported so call sites keep a
// short import — the same arrangement menu, leave and finance use.
//
// `describeError` prefers the server's own `{message}`. That matters here
// because the meet-app backend explains refusals in full sentences ("Insufficient
// privileges to view the attachments!"), and discarding those in favour of a
// generic line would leave someone unable to tell a permission problem from an
// outage.
import { HttpError, RequestTimeoutError, type RequestOptions } from "@api/http";
import { describeError, httpRetry } from "@api/errors";

export { describeError };

/** No retries on 4xx — a 403 on someone else's meeting will not improve. */
export const salesRetry = httpRetry;

/**
 * How long an Echo read waits for an answer before giving up and retrying.
 *
 * The backends answer in well under a second, and a cold deal read that goes to
 * Salesforce takes a few. What this is for is the request the API gateway holds
 * for a minute or more before forwarding it, then answers fine on a second try:
 * without a limit, the meeting page waited 60–125 s on one of those. Reads only;
 * a write is never abandoned (see RequestOptions in @api/http).
 */
export const ECHO_READ_TIMEOUT_MS = 15_000;

/** The options every Echo read passes to authedGet / a reading authedPost. */
export const echoRead = { timeoutMs: ECHO_READ_TIMEOUT_MS } as const;

/**
 * How long each attempt at a meet-app read waits, in order; one attempt per entry.
 *
 * Shorter first attempts than ECHO_READ_TIMEOUT_MS because of how meet-app's gateway
 * fails: about every other request is held without ever being handed to a pod, and
 * the same request sent again is answered in well under a second. Waiting 15 s on
 * one of those is what held the whole Sales perspective on "Opening Sales…", since
 * /user-info decides what the rail shows. Giving up early and asking again is cheap
 * — nothing was forwarded, and these are all GETs.
 *
 * The last attempt gets the old 15 s, so a read that is slow but healthy still comes
 * back instead of timing out on every attempt. Anything that answered under the old
 * single 15 s limit still answers; it can only take longer, and only when the
 * earlier attempts were cut short.
 */
export type TimeoutLadder = readonly number[];

/**
 * Reads that answer from meet-app's own database: /user-info, /regions, one meeting,
 * a playback URL. Its gateway logs put these under 0.7 s.
 */
export const MEET_APP_QUICK_READ: TimeoutLadder = [5_000, 5_000, ECHO_READ_TIMEOUT_MS];

/**
 * Reads that do real work: a page of meetings, a transcript, smart notes. Its gateway
 * logs put transcripts and smart notes at up to 3 s.
 */
export const MEET_APP_READ: TimeoutLadder = [10_000, 10_000, ECHO_READ_TIMEOUT_MS];

/**
 * Run `send` once per entry of `ladder`, with that entry as its timeout, until one
 * attempt finishes without timing out. Any other failure ends it at once and is
 * thrown as is: an answer — a 403, a 404, a 500 — is not something a held request
 * explains. The retries live here rather than in React Query's `retry` because a
 * query function is not told which attempt it is, so it could not pick the timeout.
 */
export async function withTimeoutLadder<T>(
  ladder: TimeoutLadder,
  send: (options: RequestOptions) => Promise<T>,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await send({ timeoutMs: ladder[attempt] });
    } catch (error: unknown) {
      if (!(error instanceof RequestTimeoutError) || attempt >= ladder.length - 1) throw error;
    }
  }
}

/**
 * The React Query `retry` for a meet-app read: salesRetry, except that a timeout is
 * final, since withTimeoutLadder has already spent every attempt on it.
 */
export function meetAppRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof RequestTimeoutError) return false;
  return salesRetry(failureCount, error);
}

/**
 * True when the failure is the backend refusing this caller outright.
 *
 * The service answers 403 on every endpoint for a caller in no authorised
 * group, so a single 403 is enough to conclude the whole app is unavailable to
 * them and show one explanation rather than an error per panel.
 */
export function isForbidden(error: unknown): boolean {
  return error instanceof HttpError && error.status === 403;
}
