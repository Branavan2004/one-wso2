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

/** Small helpers for editing a list without changing the one that was given. */

export const copyOf = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** A copy of a list with the item at `index` (from 0) replaced. */
export const replaceAt = <T,>(list: readonly T[], index: number, item: T): T[] => list.map((x, i) => (i === index ? item : x));

/** A copy of a list without the item at `index` (from 0). */
export const without = <T,>(list: readonly T[], index: number): T[] => list.filter((_, i) => i !== index);

/** A copy of a list with the item at `index` (from 0) swapped with its neighbour, the one before it (-1) or after it (1). `index + by` must be inside the list. */
export const moved = <T,>(list: readonly T[], index: number, by: -1 | 1): T[] => {
  const next = [...list];
  [next[index], next[index + by]] = [next[index + by], next[index]];
  return next;
};
