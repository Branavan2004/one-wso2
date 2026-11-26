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

/**
 * The page to show: the one asked for, or the last one that has rows if the
 * list has since shrunk past it — after a save drops a row out of the view,
 * say — so a table never sits empty under a pager, as in the People App.
 */
export function lastRealPage(page: number, count: number, pageSize: number): number {
  return Math.min(page, Math.max(0, Math.ceil(count / pageSize) - 1));
}
