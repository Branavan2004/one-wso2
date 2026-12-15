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

import { Box, Link } from "@wso2/oxygen-ui";
import { Link as RouterLink, useLocation } from "react-router";
import { SALES_ADMIN_EDITOR_PATH, SALES_ADMIN_SEARCH_INDEX_PATH } from "./adminPaths";

const SCREENS = [
  { path: SALES_ADMIN_EDITOR_PATH, label: "Flight Deck Editor" },
  { path: SALES_ADMIN_SEARCH_INDEX_PATH, label: "Smart Search Index" },
] as const;

/**
 * The way between Flight Deck's admin screens. The menu has one Admin row, so the screens
 * beneath it are reached from here.
 */
export default function AdminScreensNav() {
  const { pathname } = useLocation();
  return (
    <Box component="nav" aria-label="Admin screens" sx={{ display: "flex", gap: 3, mb: 2 }}>
      {SCREENS.map((screen) => (
        <Link
          key={screen.path}
          component={RouterLink}
          to={screen.path}
          underline={screen.path === pathname ? "always" : "hover"}
          aria-current={screen.path === pathname ? "page" : undefined}
          sx={{ fontWeight: screen.path === pathname ? 700 : 400 }}
        >
          {screen.label}
        </Link>
      ))}
    </Box>
  );
}
