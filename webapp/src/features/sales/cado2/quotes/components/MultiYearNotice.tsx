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
import { Alert, AlertTitle, Box, type SxProps, type Theme } from "@wso2/oxygen-ui";
import { useFeatureFlags } from "@features/sales/cado2/quotes/api/useQuoteApi";

/**
 * What happens to a multi-year quote in Salesforce for now (D189, D194):
 * written once, here and in the Make primary dialog, so both say the same.
 */
export const MULTI_YEAR_SALESFORCE_NOTE =
  "QuickQuote doesn't write multi-year quotes to Salesforce for now; RevOps updates the opportunity.";

/**
 * The multi-year notice: shown only for two or more years, and only while
 * the CPQ backend turns it on (CPQ_MULTI_YEAR_NOTICE, read from GET
 * /feature-flags; D193), in the backend's wording (CPQ_MULTI_YEAR_NOTICE_TEXT).
 * Hidden while that loads or fails, a failed re-read included (its earlier
 * answer isn't trusted). Named for screen readers by its title, or its
 * message without one.
 */
export default function MultiYearNotice({
  yearCount,
  sx,
  note,
}: {
  yearCount: number;
  sx?: SxProps<Theme>;
  /**
   * A further paragraph in the same box (2026-12-08: the Submit dialog's
   * "not written to Salesforce", D194). Shown with or without the notice.
   */
  note?: string;
}): JSX.Element | null {
  const flags = useFeatureFlags();
  const notice = flags.isError ? undefined : flags.data?.multiYearNotice;
  const message = notice?.message ?? "";
  if (yearCount < 2 || (!message && !note)) return null;
  // Without the notice, the note alone, under the notice's usual title.
  const title = message ? notice?.title : "Multi-year deal";
  return (
    <Alert severity="warning" aria-label={title || message || note} sx={sx}>
      {title ? <AlertTitle>{title}</AlertTitle> : null}
      {message}
      {note ? (
        <Box component="p" sx={{ m: 0, mt: message ? 1 : 0 }}>
          {note}
        </Box>
      ) : null}
    </Alert>
  );
}
