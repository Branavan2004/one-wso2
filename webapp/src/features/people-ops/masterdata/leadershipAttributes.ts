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

// The People App's Leadership Attributes rules. The backend enforces the same
// ones; these let the dialog say so first.

export interface LeadershipAttribute {
  id: number;
  name: string;
  isActive: boolean;
  /** Active and Marked-leaver employees holding it. */
  holderCount: number;
}

export type AttributeStatusFilter = "all" | "active" | "retired";

export const ATTRIBUTE_NAME_MAX_LENGTH = 100;

/**
 * The backend's rule: start with a letter, then letters, numbers, spaces, &,
 * -, ' and . — the name becomes a CSV column header, so it can never start
 * like a spreadsheet formula, and holders' attributes travel comma-joined, so
 * no commas.
 */
const NAME_PATTERN = /^\p{L}[\p{L}\p{M}\p{N} &'.-]*$/u;
export const NAME_RULE = "Must start with a letter and use only letters, numbers, spaces, &, -, ' and .";

/** Active first, each group by name; retired ones stay listed unless filtered out. */
export function visibleAttributes(
  attributes: LeadershipAttribute[],
  query: string,
  status: AttributeStatusFilter,
): LeadershipAttribute[] {
  const q = query.trim().toLowerCase();
  return attributes
    .filter((a) => {
      if (status === "active" && !a.isActive) return false;
      if (status === "retired" && a.isActive) return false;
      return !q || a.name.toLowerCase().includes(q);
    })
    .sort((a, b) => (a.isActive !== b.isActive ? (a.isActive ? -1 : 1) : a.name.localeCompare(b.name)));
}

/** A name is unique across every attribute, retired ones included. */
export function attributeNameProblem(name: string, all: LeadershipAttribute[], excludeId?: number): string | undefined {
  const trimmed = name.trim();
  if (!trimmed) return "Name is required";
  if (trimmed.length > ATTRIBUTE_NAME_MAX_LENGTH) return `Name must be at most ${ATTRIBUTE_NAME_MAX_LENGTH} characters`;
  if (!NAME_PATTERN.test(trimmed)) return NAME_RULE;
  if (all.some((a) => a.id !== excludeId && a.name.trim().toLowerCase() === trimmed.toLowerCase())) {
    return "A leadership attribute with this name already exists.";
  }
  return undefined;
}

/** Why it can't be retired now: someone still holds it. A retired one can always come back. */
export function retireBlocked(attribute: LeadershipAttribute | null | undefined, activeNow: boolean): string | null {
  if (!attribute || !activeNow || attribute.holderCount === 0) return null;
  const n = attribute.holderCount;
  return `Held by ${n} current employee${n === 1 ? "" : "s"}. Remove it from them before retiring it.`;
}

export interface AttributePatch {
  name?: string;
  isActive?: boolean;
}

/** Only what changed: a rename never carries a status that could trip the retire check. */
export function attributePatch(attribute: LeadershipAttribute, name: string, isActive: boolean): AttributePatch {
  return {
    ...(name.trim() !== attribute.name && { name: name.trim() }),
    ...(isActive !== attribute.isActive && { isActive }),
  };
}
