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

// Attaching each field's history control to a FieldGrid's fields — kept apart
// from the grid itself so that file exports only a component.

import type { ReactNode } from "react";
import type { FieldDef } from "./FieldGrid";

/** Hands back the history control for a field's audit column(s), or nothing. */
export type FieldHistoryRenderer = (field: string | readonly string[], label: string) => ReactNode;

/** Adds each field's history control, for the fields `auditFields` names. */
export function withFieldHistory(
  fields: FieldDef[],
  auditFields: Readonly<Record<string, string | readonly string[]>>,
  render: FieldHistoryRenderer | undefined,
): FieldDef[] {
  if (!render) return fields;
  return fields.map((f) => (auditFields[f.label] ? { ...f, history: render(auditFields[f.label], f.label) } : f));
}
