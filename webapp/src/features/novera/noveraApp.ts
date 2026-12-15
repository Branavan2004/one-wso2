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

// Novera's place in One WSO2 as an app: its key and path in the perspective
// registry (constants/perspectives.ts) and its New chat rail row. Shared by the
// registry, the rail (useNoveraRail) and the layout, so they can't drift apart.
// Plain values only: the registry imports this, so no hooks or history here.

import { PlusIcon } from "@wso2/oxygen-ui-icons-react";
import type { PerspectiveSection } from "@constants/perspectives";

/** Novera's key in the perspective registry. */
export const NOVERA_PERSPECTIVE_KEY = "novera";

/** Novera's page. */
export const NOVERA_PATH = "/novera";

/** The rail row that starts a new chat, first in Novera's rail. */
export const NOVERA_NEW_CHAT_ID = "novera-new-chat";

export const NOVERA_NEW_CHAT_SECTION: PerspectiveSection = {
  id: NOVERA_NEW_CHAT_ID,
  label: "New chat",
  icon: PlusIcon,
  path: NOVERA_PATH,
};
