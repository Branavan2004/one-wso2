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

import { useId, type JSX, type ReactNode } from "react";
import { Box, Typography } from "@wso2/oxygen-ui";

interface DrawerSectionProps {
  readonly title: string;
  readonly children: ReactNode;
}

/** A titled part of a claim drawer, which a reader can reach by its name. */
export default function DrawerSection({ title, children }: DrawerSectionProps): JSX.Element {
  const id = useId();
  return (
    <Box component="section" aria-labelledby={id} sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
      <Typography id={id} component="h3" variant="subtitle2" sx={{ m: 0 }}>
        {title}
      </Typography>
      {children}
    </Box>
  );
}
