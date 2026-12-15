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

import { useCallback, useState } from "react";

/**
 * For an error notice's Retry that should be busy for the read the person asked for, and no other. `ask` starts the
 * read (a query's `refetch` or `fetchNextPage`) and `asked` is true until it has ended, however it ended: the query
 * keeps the error for the notice to show. A query that is read again every so often (Payments' 30 seconds) is
 * `isFetching` on every beat, which would turn the button busy and back with no click.
 *
 * @returns Whether a read the person asked for is under way, and the function that starts one
 */
export function useAskedRead(): {
  readonly asked: boolean;
  readonly ask: (read: () => Promise<unknown>) => void;
} {
  const [asked, setAsked] = useState(false);
  const ask = useCallback((read: () => Promise<unknown>) => {
    setAsked(true);
    const ended = () => setAsked(false);
    void read().then(ended, ended);
  }, []);
  return { asked, ask };
}
