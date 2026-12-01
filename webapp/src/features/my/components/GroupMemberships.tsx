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

import { Card, Chip, CircularProgress, Stack, Typography } from "@wso2/oxygen-ui";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { useAsgardeoGroups } from "@hooks/useAsgardeoGroups";

const GROUP_LIST_MAX_HEIGHT = 320;

// The Asgardeo groups the signed-in user belongs to, read-only. Group names are
// text written in an external system, so they are rendered as children, never
// as markup.
export default function GroupMemberships() {
  const { ready, groups, error, retry } = useAsgardeoGroups();

  if (!ready) {
    return (
      <Card variant="outlined" sx={{ p: 2, display: "flex", justifyContent: "center" }}>
        <CircularProgress size={20} aria-label="Loading your groups" />
      </Card>
    );
  }

  if (error) {
    return <ErrorNotice onRetry={retry}>{error}</ErrorNotice>;
  }

  if (groups.length === 0) {
    return (
      <Card variant="outlined" sx={{ p: 2 }}>
        <Typography sx={{ fontSize: 13, color: "text.secondary" }}>You're not in any groups.</Typography>
      </Card>
    );
  }

  const listedGroups = [...new Set(groups)].sort((a, b) => a.localeCompare(b));

  return (
    <Card variant="outlined" sx={{ p: 2, maxHeight: GROUP_LIST_MAX_HEIGHT, overflowY: "auto" }}>
      <Stack component="ul" direction="row" useFlexGap sx={{ flexWrap: "wrap", gap: 1, m: 0, p: 0, listStyle: "none" }}>
        {listedGroups.map((group) => (
          <li key={group}>
            <Chip label={group} size="small" variant="outlined" />
          </li>
        ))}
      </Stack>
    </Card>
  );
}
