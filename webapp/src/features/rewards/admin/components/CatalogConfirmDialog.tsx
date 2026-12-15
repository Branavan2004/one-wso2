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

import { useId, useRef, useState, type JSX } from "react";
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from "@wso2/oxygen-ui";
import { dialogPaperSx } from "@components/confirmation-dialog/dialogPaperSx";
import { useCatalogAction } from "../api/useCatalogMutations";
import { isNotFound, isVersionConflict } from "../util/catalogForm";
import type { CatalogNode } from "../util/catalogTree";
import CatalogSaveAlert from "./CatalogSaveAlert";

/** The three actions that ask first: each changes what employees see, or removes something for good. */
export type CatalogConfirmAction = "retire" | "restore" | "delete";

/** What each action says it does (plan's call). */
const TEXT: Readonly<Record<CatalogConfirmAction, string>> = {
  retire:
    "Employees stop seeing it within 5 minutes. Claims already sent keep it, waiting ones can still be decided, " +
    "and you can restore it later.",
  restore: "Employees see it again within 5 minutes.",
  delete: "No claim has used it, so it is removed for good. This can't be undone.",
};

/**
 * What the question says. Only a delete reads by the kind of item: an activity can have been claimed, so what lets
 * it go is that no claim has used it; a category or sub-category cannot be claimed, so what lets it go is that it is
 * empty (the menu offers the delete of nothing else).
 */
function textFor(action: CatalogConfirmAction, kind: CatalogNode["kind"]): string {
  if (action === "delete" && kind !== "ACTIVITY") {
    return "It is empty, so it is removed for good. This can't be undone.";
  }
  return TEXT[action];
}

const LABEL: Readonly<Record<CatalogConfirmAction, string>> = {
  retire: "Retire",
  restore: "Restore",
  delete: "Delete",
};

/** The button while the request is in flight. */
const PENDING_LABEL: Readonly<Record<CatalogConfirmAction, string>> = {
  retire: "Retiring…",
  restore: "Restoring…",
  delete: "Deleting…",
};

interface CatalogConfirmDialogProps {
  readonly action: CatalogConfirmAction;
  /** The item, as the manager read it: its `version` is what the write is checked against. */
  readonly node: CatalogNode;
  /** Called when the dialog should go: Cancel, a click outside, Escape, a finished write, Reload or Close. */
  readonly onClose: () => void;
}

/**
 * "Retire Fire marshal?", "Restore …?" or "Delete …?": the question that stands between a manager and a write that
 * changes what employees see, or removes an item for good. It is mounted only while it is asked, so each ask starts
 * clean, and it sends the version the item had when it was opened, kept as it was then even if the tree behind it
 * is read again: a later render holding another person's newer version must not make a second press overwrite their
 * change unseen. While the request is in flight the action reads "Retiring…" and is disabled, and nothing can close
 * the dialog: Cancel is disabled, and Escape and a click outside are ignored. That is kept in a ref set the moment
 * the action is pressed, not read from the render: a second press or a click outside can come before the dialog has
 * drawn the first.
 *
 * A write that went through closes it, once the tree has been read again (the hook settles after that). A 404 does
 * not close it silently: the item is gone, and a manager who pressed Retire or Restore of something that just
 * vanished is told so, in the catalog's one wording for it, with a Close (the tree was read again by the write, so
 * there is nothing to reload); a Delete is told too, though its goal is met, so every action answers a 404 the same
 * way. A stale version (409 `version_conflict`) shows the server's message with a Reload that reads the tree again
 * and closes. In both the action waits, since it would only be refused again. Any other refusal stays here in an
 * alert, in the form's words for a rule (a child, a claim, a retired parent) or the server's own, with the action
 * ready: a busy catalog (503) is tried again with a press. The alert is first in the dialog and takes focus.
 */
export default function CatalogConfirmDialog({ action, node, onClose }: CatalogConfirmDialogProps): JSX.Element {
  const titleId = useId();
  const textId = useId();
  const send = useCatalogAction();
  // What was opened. Its version is read once, here.
  const [opened] = useState(node);
  // True from the press that sends the request until it settles.
  const inFlight = useRef(false);

  const pending = send.isPending;
  // The action would only be refused again: the item changed (Reload answers) or is gone (Close does).
  const blocked = send.isError && (isVersionConflict(send.error) || isNotFound(send.error));

  // Cancel, Escape and a click outside all end here, so none of them can close the dialog on a request in flight.
  const close = () => {
    if (!inFlight.current) onClose();
  };

  const confirm = () => {
    if (inFlight.current || blocked) return;
    inFlight.current = true;
    send.mutate(
      { kind: opened.kind, id: opened.id, version: opened.version, action },
      {
        onSuccess: onClose,
        onSettled: () => {
          inFlight.current = false;
        },
      },
    );
  };

  return (
    <Dialog
      open
      onClose={close}
      maxWidth="xs"
      fullWidth
      aria-labelledby={titleId}
      aria-describedby={textId}
      slotProps={{ paper: { sx: dialogPaperSx } }}
    >
      <DialogTitle id={titleId} component="h2">
        {LABEL[action]} {opened.name}?
      </DialogTitle>
      <DialogContent>
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
          {send.isError ? <CatalogSaveAlert error={send.error} onClose={onClose} /> : null}
          <Typography id={textId} variant="body2" color="text.secondary">
            {textFor(action, opened.kind)}
          </Typography>
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={close} disabled={pending}>
          Cancel
        </Button>
        <Button
          variant="contained"
          color={action === "delete" ? "error" : "primary"}
          onClick={confirm}
          disabled={pending || blocked}
        >
          {pending ? PENDING_LABEL[action] : LABEL[action]}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
