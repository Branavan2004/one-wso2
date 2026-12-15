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

import { useEffect, useMemo, useState } from "react";
import type { PageRequest } from "../types";

/** How many rows a page holds until the person picks another size. */
const DEFAULT_PAGE_SIZE = 15;

/**
 * Which page of a list is open and how many rows a page holds. Another filter or size goes back to the first page.
 *
 * @param scope - A value that, once it changes, takes the list back to the first page, such as the committed search
 */
export function usePaging(scope?: string) {
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [lastScope, setLastScope] = useState(scope);
  if (scope !== lastScope) {
    setLastScope(scope);
    setPage(0);
  }
  const request = useMemo<PageRequest>(() => ({ limit: pageSize, offset: page * pageSize }), [page, pageSize]);
  return {
    request,
    page,
    pageSize,
    goTo: setPage,
    resize: (size: number) => {
      setPageSize(size);
      setPage(0);
    },
    reset: () => setPage(0),
  };
}

/** Goes back a page when the open page, loaded fresh, has no rows left, for example after its last request was decided. */
export function useStepBackWhenEmpty({ page, goTo }: { page: number; goTo: (page: number) => void }, empty: boolean) {
  useEffect(() => {
    if (empty && page > 0) goTo(page - 1);
  }, [empty, page, goTo]);
}
