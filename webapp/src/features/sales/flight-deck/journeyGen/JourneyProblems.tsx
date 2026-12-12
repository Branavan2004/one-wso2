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

import { Alert, Box, Typography } from "@wso2/oxygen-ui";

/** Why a section was not written: each linked content that can't be used, with the reason its indexing gave, the same words as the Smart Search index page. */
export default function JourneyProblems({ problems, titleOf }: { problems: { contentId: string; message: string }[]; titleOf: (contentId: string) => string }) {
  return (
    <Alert severity="warning" role="alert">
      <Typography sx={{ fontWeight: 600, mb: 0.5 }}>The section can't be written yet</Typography>
      <Typography variant="body2" sx={{ mb: 1 }}>{problems.length === 1 ? "A content linked to it can't be used:" : "Some contents linked to it can't be used:"}</Typography>
      <Box component="ul" sx={{ m: 0, pl: 2.5, display: "grid", gap: 0.75 }}>
        {problems.map((p) => (
          <li key={p.contentId}>
            <Typography component="span" sx={{ fontWeight: 600 }}>{titleOf(p.contentId)}</Typography>
            <Typography component="span" variant="body2">: {p.message}</Typography>
          </li>
        ))}
      </Box>
    </Alert>
  );
}
