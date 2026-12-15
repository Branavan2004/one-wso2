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


import type { ReactNode } from "react";
import { Box, Typography } from "@wso2/oxygen-ui";
import type { LucideIcon } from "@wso2/oxygen-ui-icons-react";

/** The top of an admin page: a tinted icon square, the title and one line under it, and anything that goes at the end (a note, a button). */
export default function AdminPageHeader({ icon: Icon, title, text, aside }: { icon: LucideIcon; title: string; text: string; aside?: ReactNode }) {
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap", rowGap: 1, mb: 4 }}>
      <Box aria-hidden sx={{ flex: "none", width: 52, height: 52, borderRadius: "14px", display: "grid", placeItems: "center", color: "var(--fd-blue)", bgcolor: "var(--fd-blue-tint)" }}>
        <Icon size={24} />
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography component="h1" sx={{ m: 0, fontSize: { xs: 26, md: 32 }, lineHeight: 1.15, overflowWrap: "anywhere" }}>{title}</Typography>
        <Typography sx={{ color: "var(--fd-muted)", mt: 0.5 }}>{text}</Typography>
      </Box>
      {aside}
    </Box>
  );
}
