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

import { createContext, useContext } from "react";
import type { useNoveraHistory } from "./noveraHistory";

export type NoveraHistory = ReturnType<typeof useNoveraHistory>;

/** The chats NoveraHistoryProvider shares; null outside it. */
export const NoveraHistoryContext = createContext<NoveraHistory | null>(null);

/** The shared Novera chats (see NoveraHistoryProvider). Must be used inside it. */
export function useSharedNoveraHistory(): NoveraHistory {
  const history = useContext(NoveraHistoryContext);
  if (!history) throw new Error("useSharedNoveraHistory must be used inside <NoveraHistoryProvider>");
  return history;
}
