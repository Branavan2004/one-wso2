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

import { Typography } from "@wso2/oxygen-ui";
import { textLimitMessage, textLimitNotice } from "../util/textLimit";

/** The line under a text box: how long the text is against its limit, from the first character; in red, what stops it
 * saving once it's over the limit or has too much formatting. */
export default function ParTextLimit({ value, limit }: { value: string; limit: number }) {
  const notice = textLimitNotice(value, limit);
  return (
    <Typography
      variant="caption"
      component="div"
      color={notice.kind === "length" ? "text.secondary" : "error"}
      sx={{ mt: 0.5 }}
    >
      {textLimitMessage(notice)}
    </Typography>
  );
}
