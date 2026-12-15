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

import { useCallback, useEffect, useRef, useState } from "react";
import { isNetworkFailure } from "@api/errors";
import { authedDelete, authedPostForm, HttpError } from "@api/http";
import { rewardsServiceUrls } from "@config/apiConfig";
import { messageFor, messageForCode } from "../util/rewardsError";
import { useRewardsBasis } from "./rewardsBasis";
import type { RewardsEvidenceUpload } from "./rewardsTypes";

/** What the backend takes: at most three files, each at most 5 MiB, a PDF, JPG or PNG. */
export const MAX_EVIDENCE_FILES = 3;
export const MAX_EVIDENCE_BYTES = 5_242_880;
/** The file chooser's `accept` list, which is also the list of extensions the form checks. */
export const EVIDENCE_ACCEPT = ".pdf,.jpg,.jpeg,.png";

const EXTENSIONS = EVIDENCE_ACCEPT.split(",");
const CONTENT_TYPES = ["application/pdf", "image/jpeg", "image/png"];

/** "5 MB": the limit as people say it. */
const LIMIT_MB = `${MAX_EVIDENCE_BYTES / 1_048_576} MB`;

// A file that is too big has no error code to map (the backend answers 413 with none), nor has a fourth file. A file
// of the wrong kind says what `unsupported_file` says.
const TOO_BIG = `That file is over ${LIMIT_MB}. Use a smaller one.`;
// The form's own three-file limit. The backend's `upload_limit` is another one: ten unsent files across forms.
const FOURTH = "Remove a file you no longer need, then try again.";
const NO_ID = "The upload did not finish. Try again.";
// The browser's own words for a lost connection ("Failed to fetch") are nothing a person can use.
const NO_CONNECTION = "The upload could not connect. Check your connection, then use Retry.";

/** One file of the form. `id` is the backend's, present once `status` is "done". */
export interface UploadItem {
  /** Names the item in the form; the backend's `id` only exists after the upload. */
  readonly localId: string;
  readonly name: string;
  readonly size: number;
  readonly status: "uploading" | "done" | "failed";
  readonly id?: string;
  /** Why a failed upload failed, in Rewards' words, never a raw response. */
  readonly error?: string;
}

/** A picked file that was turned away before any request, and why. */
export interface UploadRefusal {
  readonly name: string;
  readonly message: string;
}

/** What {@link useEvidenceUpload} gives the form. */
export interface EvidenceUploads {
  readonly items: readonly UploadItem[];
  /** The files the last pick turned away. A pick that all got in, or a removal, clears them. */
  readonly refusals: readonly UploadRefusal[];
  /** Check each file and upload the ones that pass, at once, one request each. */
  add(files: readonly File[]): void;
  /** Drop an item, and delete its stored file when it had one. */
  remove(localId: string): void;
  /** Send a failed item's file again. */
  retry(localId: string): void;
  /**
   * Whether leaving the form keeps the stored files it holds now. `keep(true)` holds them while a claim that may
   * have taken them is being sent, and after one was; the files of earlier calls stay held. A file stored after the
   * call is not held, as no claim sent so far has it. `keep(false)` lets go of every held file, and when the form
   * has gone already, deletes them then. Leaving deletes the stored files that are not held, as nothing can send them
   * any more.
   */
  keep(kept: boolean): void;
  /**
   * A claim took these stored files (the ids it answered with): drop them from the form without deleting them, as
   * they are the claim's now. They are not in `doneIds` any more, so the next claim cannot send them, and leaving the
   * form never deletes them, whatever `keep` says. An id the form does not hold as a stored file is ignored.
   */
  release(ids: readonly string[]): void;
  /** The backend ids of the finished uploads and nothing else: what the claim may send. */
  readonly doneIds: string[];
  /** Uploads still running. */
  readonly pending: number;
  /** Uploads that failed and are neither retried nor removed. */
  readonly failed: number;
}

type Outcome = { readonly status: "done"; readonly id: string } | { readonly status: "failed"; readonly error: string };

/** Whether the extension or the kind the browser reports is one of the three; the backend judges the bytes. */
function isEvidenceKind(file: File): boolean {
  const name = file.name.toLowerCase();
  return EXTENSIONS.some((ext) => name.endsWith(ext)) || CONTENT_TYPES.includes(file.type.toLowerCase());
}

/** Why a picked file cannot join the `taken` files already in the form, or null when it can. Nothing is sent for it. */
function refusalOf(file: File, taken: number): string | null {
  if (!isEvidenceKind(file)) return messageForCode("unsupported_file") ?? "Use a PDF, JPG or PNG.";
  if (file.size > MAX_EVIDENCE_BYTES) return TOO_BIG;
  if (taken >= MAX_EVIDENCE_FILES) return FOURTH;
  return null;
}

/** A lost connection and a 413 have no error code to map: the first is read by its words, the second by its status. */
function uploadError(err: unknown): string {
  if (isNetworkFailure(err)) return NO_CONNECTION;
  return err instanceof HttpError && err.status === 413 ? TOO_BIG : messageFor(err);
}

/** The backend ids of the stored files in `list`. */
function storedIds(list: readonly UploadItem[]): string[] {
  return list.flatMap((item) => (item.status === "done" && item.id ? [item.id] : []));
}

function settled(item: UploadItem, outcome: Outcome): UploadItem {
  const { localId, name, size } = item;
  return outcome.status === "done"
    ? { localId, name, size, status: "done", id: outcome.id }
    : { localId, name, size, status: "failed", error: outcome.error };
}

/**
 * The files of the New Claim form. A file is checked before anything is sent (type, 5 MB, three in all), then
 * uploaded at once with its own request (POST /evidence), in parallel with the others. Each item has its own
 * status, so one failure leaves the rest alone and offers Retry. Only finished uploads are in `doneIds`.
 *
 * Removing an item that was stored deletes it, so a file the claimant took back is gone. Leaving the form deletes
 * every stored file that no claim sent with it may have taken, and a file that lands after the form has gone, because
 * the backend lets a person hold only ten unsent uploads for a day. A delete that failed is tried once more on leaving.
 */
export function useEvidenceUpload(): EvidenceUploads {
  const { getToken } = useRewardsBasis();
  const [items, setItems] = useState<readonly UploadItem[]>([]);
  const [refusals, setRefusals] = useState<readonly UploadRefusal[]>([]);
  // The newest list, kept beside the state so a call made before the next render (three files dropped at once, an
  // upload landing as another is removed) works from the list the last call left, not from a stale one.
  const latest = useRef<readonly UploadItem[]>([]);
  const files = useRef(new Map<string, File>());
  const serial = useRef(0);
  // Set once the form has gone: an upload that lands after that is deleted at once.
  const gone = useRef(false);
  // See `keep`: the backend ids of the stored files that leaving the form does not delete.
  const held = useRef(new Set<string>());
  // Stored files whose delete failed. They still count against the backend's ten, so leaving tries them again.
  const undeleted = useRef(new Set<string>());

  const commit = useCallback((next: readonly UploadItem[]) => {
    latest.current = next;
    setItems(next);
  }, []);

  /**
   * Delete a stored file nothing refers to. A failure is kept to try again on leaving, but not shown: nothing sends
   * this id any more, so the form has nothing to tell the claimant. A 404 is a file already gone or sent.
   */
  const discard = useCallback(
    async (id: string) => {
      try {
        await authedDelete(rewardsServiceUrls.evidenceFile(id), await getToken());
        undeleted.current.delete(id);
      } catch (err) {
        if (err instanceof HttpError && err.status === 404) undeleted.current.delete(id);
        else undeleted.current.add(id);
      }
    },
    [getToken],
  );
  // The newest `discard`, for the cleanup on leaving, which must run once and not again when the token changes.
  const discardLatest = useRef(discard);
  useEffect(() => {
    discardLatest.current = discard;
  }, [discard]);

  useEffect(() => {
    gone.current = false;
    const failedDeletes = undeleted.current;
    const heldIds = held.current;
    return () => {
      gone.current = true;
      const stored = storedIds(latest.current).filter((id) => !heldIds.has(id));
      // What is left is the held files: `keep(false)` deletes them if the claim that held them is refused later.
      latest.current = latest.current.filter((item) => item.id && heldIds.has(item.id));
      for (const id of new Set([...stored, ...failedDeletes])) void discardLatest.current(id);
    };
  }, []);

  const settle = useCallback(
    (localId: string, outcome: Outcome) => {
      // Only a failed item can be retried, so only it needs its file kept.
      if (outcome.status === "done") files.current.delete(localId);
      if (gone.current || !latest.current.some((item) => item.localId === localId)) {
        // Removed while it was still going up, or the form has gone: the file landed after nobody wanted it.
        if (outcome.status === "done") void discard(outcome.id);
        return;
      }
      commit(latest.current.map((item) => (item.localId === localId ? settled(item, outcome) : item)));
    },
    [commit, discard],
  );

  const upload = useCallback(
    async (localId: string, file: File): Promise<void> => {
      try {
        const form = new FormData();
        form.append("file", file, file.name);
        const stored = await authedPostForm<RewardsEvidenceUpload>(rewardsServiceUrls.evidence, await getToken(), form);
        if (!stored?.id) throw new Error(NO_ID);
        settle(localId, { status: "done", id: stored.id });
      } catch (err) {
        settle(localId, { status: "failed", error: uploadError(err) });
      }
    },
    [getToken, settle],
  );

  const add = useCallback(
    (picked: readonly File[]) => {
      if (picked.length === 0) return;
      let list = latest.current;
      const refused: UploadRefusal[] = [];
      const started: Array<readonly [string, File]> = [];
      for (const file of picked) {
        const message = refusalOf(file, list.length);
        if (message) {
          refused.push({ name: file.name, message });
          continue;
        }
        serial.current += 1;
        const localId = `evidence-${serial.current}`;
        files.current.set(localId, file);
        list = [...list, { localId, name: file.name, size: file.size, status: "uploading" }];
        started.push([localId, file]);
      }
      setRefusals(refused);
      if (started.length === 0) return;
      commit(list);
      for (const [localId, file] of started) void upload(localId, file);
    },
    [commit, upload],
  );

  const remove = useCallback(
    (localId: string) => {
      const item = latest.current.find((i) => i.localId === localId);
      if (!item) return;
      files.current.delete(localId);
      commit(latest.current.filter((i) => i.localId !== localId));
      setRefusals([]);
      if (item.status === "done" && item.id) void discard(item.id);
    },
    [commit, discard],
  );

  const retry = useCallback(
    (localId: string) => {
      const item = latest.current.find((i) => i.localId === localId);
      const file = files.current.get(localId);
      if (!item || item.status !== "failed" || !file) return;
      commit(
        latest.current.map((i) =>
          i.localId === localId ? { localId, name: i.name, size: i.size, status: "uploading" } : i,
        ),
      );
      void upload(localId, file);
    },
    [commit, upload],
  );

  const keep = useCallback((next: boolean) => {
    if (next) {
      for (const id of storedIds(latest.current)) held.current.add(id);
      return;
    }
    held.current.clear();
    if (!gone.current) return;
    // The form has gone while the files were held, so nothing else will delete them now.
    const left = storedIds(latest.current);
    latest.current = latest.current.filter((item) => !(item.id && left.includes(item.id)));
    for (const id of left) void discardLatest.current(id);
  }, []);

  const release = useCallback(
    (ids: readonly string[]) => {
      const taken = new Set(ids);
      const next = latest.current.filter((item) => !(item.status === "done" && item.id && taken.has(item.id)));
      if (next.length === latest.current.length) return;
      commit(next);
      // A place has come free, so the refusal of a pick that found the form full no longer holds.
      setRefusals([]);
    },
    [commit],
  );

  const doneIds = storedIds(items);
  const pending = items.filter((item) => item.status === "uploading").length;
  const failed = items.filter((item) => item.status === "failed").length;
  return { items, refusals, add, remove, retry, keep, release, doneIds, pending, failed };
}
