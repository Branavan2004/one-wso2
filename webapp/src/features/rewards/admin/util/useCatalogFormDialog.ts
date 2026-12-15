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

import { useEffect, useRef, useState, type FormEvent } from "react";
import { dialogPaperSx } from "@components/confirmation-dialog/dialogPaperSx";
import type { RewardsCatalogKind } from "@features/rewards/api/rewardsTypes";
import { fieldRefusalOf, isNotFound, isVersionConflict, type CatalogFieldRefusal } from "./catalogForm";

/**
 * The dialog's paper is the form, with the app's opaque paper. `noValidate` is a form attribute the slot's types do
 * not list, so it comes by spread: the browser's own bubbles on a required field would stand in for the form's checks.
 */
export const FORM_PAPER = { component: "form", noValidate: true, sx: dialogPaperSx } as const;

/** What focus is moved to: a field's input, or the Approver select, which hands the focus to what it shows. */
interface Focusable {
  focus: () => void;
}

/** What the dialog needs of its write: the state a mutation reports, and a way to forget a refusal. */
interface FormSave {
  readonly isPending: boolean;
  readonly isError: boolean;
  readonly error: unknown;
  readonly reset: () => void;
}

/** The callbacks a dialog gives its write: close on success, and let the dialog go again once it settles. */
export interface FormSendDone {
  readonly onSuccess: () => void;
  readonly onSettled: () => void;
}

interface CatalogFormDialogOptions<F extends string> {
  /** The dialog's write (the mutation of its kind of item). */
  readonly save: FormSave;
  /** What the dialog adds or edits: it decides which backend field codes belong to one of its fields. */
  readonly kind: RewardsCatalogKind;
  /** The form's fields that can be wrong, top to bottom: the first of them is where focus goes. */
  readonly fieldOrder: readonly F[];
  /** Called when the dialog should go. */
  readonly onClose: () => void;
}

/** What {@link useCatalogFormDialog} hands the dialog. */
export interface CatalogFormDialog<F extends string> {
  /** Whether the request is in flight. */
  readonly pending: boolean;
  /**
   * Whether Save would only be refused again: the item changed since it was opened (409 `version_conflict`, which
   * Reload answers) or is gone (404, which Close answers). Save waits, and nothing more is sent.
   */
  readonly blocked: boolean;
  /** The field the backend refused the last save on, with the form's words for it. */
  readonly refusal: CatalogFieldRefusal | undefined;
  /** Whether Save has been pressed: from then on the form is checked as it is typed. */
  readonly attempted: boolean;
  /** The `ref` of a field's input, so a refusal or a failed check can take focus to it. */
  readonly refOf: (field: F) => (element: Focusable | null) => void;
  /** Cancel, Escape and a click outside: closes, unless a request is in flight. */
  readonly close: () => void;
  /** Called when a field is edited, any field of the form: a refusal of that very field is answered by editing it. */
  readonly edited: (field: string) => void;
  /**
   * The form's `onSubmit`. It sends nothing while a request is in flight or the dialog is blocked; it checks the
   * form, taking focus to the first field that is wrong; and only then calls `send`, with the callbacks that close
   * the dialog on success and release it once the write settles.
   */
  readonly submit: (
    event: FormEvent,
    check: () => Partial<Record<F, string>>,
    send: (done: FormSendDone) => void,
  ) => void;
}

/**
 * What the dialogs that add or edit a catalog item share: the in-flight guard, closing, the checks on Save, and
 * taking focus to a field that is wrong. The guard is a ref set the moment Save is pressed, not read from the
 * render, as a second press or a click outside can come before the dialog has drawn the first. The dialog keeps its
 * values and its fields.
 */
export function useCatalogFormDialog<F extends string>({
  save,
  kind,
  fieldOrder,
  onClose,
}: CatalogFormDialogOptions<F>): CatalogFormDialog<F> {
  // Once Save has been pressed, the form is checked as it is typed, not only on the next press.
  const [attempted, setAttempted] = useState(false);
  const fields = useRef<Record<string, Focusable | null>>({});
  // True from the press that sends the request until it settles.
  const inFlight = useRef(false);

  const pending = save.isPending;
  const blocked = save.isError && (isVersionConflict(save.error) || isNotFound(save.error));
  const refusal = fieldRefusalOf(save.error, kind);

  // A field the backend refused is read from the field, so the reader is taken to it.
  const refusedField = refusal?.field;
  useEffect(() => {
    if (refusedField) fields.current[refusedField]?.focus();
  }, [refusedField]);

  // Cancel, Escape and a click outside all end here, so none of them can close the dialog on a request in flight.
  const close = () => {
    if (!inFlight.current) onClose();
  };

  const refOf = (field: F) => (element: Focusable | null) => {
    fields.current[field] = element;
  };

  const edited = (field: string) => {
    if (refusal?.field === field) save.reset();
  };

  const submit: CatalogFormDialog<F>["submit"] = (event, check, send) => {
    event.preventDefault();
    if (inFlight.current || blocked) return;
    setAttempted(true);
    const found = check();
    const first = fieldOrder.find((field) => found[field]);
    if (first) {
      fields.current[first]?.focus();
      return;
    }
    inFlight.current = true;
    send({
      onSuccess: onClose,
      onSettled: () => {
        inFlight.current = false;
      },
    });
  };

  return { pending, blocked, refusal, attempted, refOf, close, edited, submit };
}
