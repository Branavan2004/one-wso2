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

import type { JSX } from "react";
import { Link as RouterLink } from "react-router";
import { Tab, Tabs } from "@wso2/oxygen-ui";
import { rewardsAdminPaths } from "../rewardsAdminItems";

/** The Catalog screen's two tabs. */
export type CatalogTab = "activities" | "history";

/** Each tab, in order, with the route it is. */
const TABS: readonly { readonly tab: CatalogTab; readonly label: string; readonly to: string }[] = [
  { tab: "activities", label: "Activities", to: rewardsAdminPaths.catalog },
  { tab: "history", label: "History", to: rewardsAdminPaths.catalogHistory() },
];

/** The Catalog screen's tabs, "Activities" and "History". They are routes, so each has an address of its own. */
export default function CatalogTabs({ current }: { readonly current: CatalogTab }): JSX.Element {
  return (
    <Tabs value={current} aria-label="Catalog">
      {TABS.map(({ tab, label, to }) => (
        <Tab key={tab} value={tab} label={label} component={RouterLink} to={to} />
      ))}
    </Tabs>
  );
}
