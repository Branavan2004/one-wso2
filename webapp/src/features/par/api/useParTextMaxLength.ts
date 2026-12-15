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

import { useQuery } from "@tanstack/react-query";
import { useAsgardeo } from "@asgardeo/react";
import { authedGet } from "@api/http";
import { useAccessToken } from "@hooks/useAccessToken";
import { parBackendUrl, parServiceUrls } from "@config/apiConfig";
import { digiopsHeaders } from "@features/my/util/digiopsHeaders";
import { DEFAULT_TEXT_MAX_LENGTH } from "../util/textLimit";
import { REFETCH_WHEN_STALE } from "./refreshParViews";
import type { ParAppConfig } from "./types";

// The longest text anyone can save in PAR, from the backend's settings: the same for every text box. Until the
// settings arrive, or if they can't be read, the backend's default.
export function useParTextMaxLength(): number {
  const { isSignedIn } = useAsgardeo();
  const getAccessToken = useAccessToken();
  const config = useQuery<ParAppConfig>({
    // Shared with the Drive picker, which reads its client ID from the same settings.
    queryKey: ["par-app-config"],
    ...REFETCH_WHEN_STALE,
    enabled: isSignedIn && Boolean(parBackendUrl),
    queryFn: async () =>
      authedGet<ParAppConfig>(parServiceUrls.parAppConfig(), await getAccessToken(), digiopsHeaders()),
    // A setting of the deployment: it doesn't change while the app is open.
    staleTime: Infinity,
  });
  return config.data?.textMaxLength ?? DEFAULT_TEXT_MAX_LENGTH;
}
