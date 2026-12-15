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

import { useEffect, useRef, type JSX } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Alert, Button } from "@wso2/oxygen-ui";
import { useRewardsBasis } from "@features/rewards/api/rewardsBasis";
import { catalogMessageFor, isNotFound, isVersionConflict } from "../util/catalogForm";

interface CatalogSaveAlertProps {
  /** What the write failed with. */
  readonly error: unknown;
  /**
   * Called when the alert's button has been pressed and the dialog should go: Reload of a stale version (just after
   * the tree is read again, the unsaved edit dropped) or Close of an item that is gone.
   */
  readonly onClose: () => void;
}

/**
 * A refused catalog write, in the words of {@link catalogMessageFor}. It is the first thing in its dialog and takes
 * focus when it appears, so the refusal is read where it happened, not found below a scrolled form. When the item
 * changed since it was read (409 `version_conflict`) it carries a Reload button, which reads the tree again and
 * hands over to `onClose`: the unsaved edit is dropped, not merged, since it was made on a version that is gone.
 * When the item is gone (404) it carries a Close button, which only hands over: the tree has no more to say. In
 * both the write has already marked the tree stale, so Reload is the second read, and the way to a third when the
 * first failed.
 */
export default function CatalogSaveAlert({ error, onClose }: CatalogSaveAlertProps): JSX.Element {
  const client = useQueryClient();
  const { key } = useRewardsBasis();
  const alert = useRef<HTMLDivElement>(null);
  // The alert is mounted when a write is refused, so once is each time.
  useEffect(() => {
    alert.current?.focus();
  }, []);
  const reload = () => {
    void client.invalidateQueries({ queryKey: key("admin", "catalog") });
    onClose();
  };
  let action: JSX.Element | undefined;
  if (isVersionConflict(error)) {
    action = (
      <Button color="inherit" size="small" onClick={reload}>
        Reload
      </Button>
    );
  } else if (isNotFound(error)) {
    action = (
      <Button color="inherit" size="small" onClick={onClose}>
        Close
      </Button>
    );
  }
  return (
    <Alert ref={alert} tabIndex={-1} severity="error" action={action}>
      {catalogMessageFor(error)}
    </Alert>
  );
}
