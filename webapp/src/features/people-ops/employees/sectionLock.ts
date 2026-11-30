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
import { useEffect, useRef, useState } from "react";

/** One section of a record edited at a time, as in the People App. */
export interface SectionLock {
  /** Another section is being edited. */
  locked?: boolean;
  onEditingChange?: (editing: boolean) => void;
}

export const OTHER_SECTION_EDITING = "Finish editing the other section first";
export const OPEN_SECTION_EDITING = "Finish editing the open section first";

/**
 * A card's "being edited" flag, reported to the page's section lock as it
 * changes. If the card unmounts mid-edit, it reports that it stopped, so the
 * other sections aren't left locked by an editor nobody can see.
 */
export function useEditingState(onEditingChange?: (editing: boolean) => void) {
  const [editing, setEditingState] = useState(false);
  const report = useRef(onEditingChange);
  const editingNow = useRef(false);

  useEffect(() => {
    report.current = onEditingChange;
  });
  useEffect(
    () => () => {
      if (editingNow.current) report.current?.(false);
    },
    [],
  );

  const setEditing = (value: boolean) => {
    editingNow.current = value;
    setEditingState(value);
    onEditingChange?.(value);
  };
  return [editing, setEditing] as const;
}
