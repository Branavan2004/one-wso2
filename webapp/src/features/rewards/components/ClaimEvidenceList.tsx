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

import type { JSX, ReactNode } from "react";
import { Box, Link, Typography } from "@wso2/oxygen-ui";
import { FileTextIcon, LinkIcon } from "@wso2/oxygen-ui-icons-react";
import type { RewardsClaimEvidence } from "../api/rewardsTypes";
import { isValidHttpsLink } from "../util/claimForm";
import { isWebUrl } from "../util/claimView";
import { formatFileSize } from "../util/fileSize";
import DrawerSection from "./DrawerSection";

const ICON_SIZE = 18;

/** One row of the evidence: a mark, what it is, and (for a file) its size. */
function EvidenceRow({
  icon,
  children,
  aside,
}: {
  readonly icon: ReactNode;
  readonly children: ReactNode;
  readonly aside?: string;
}): JSX.Element {
  return (
    <Box
      component="li"
      sx={{
        listStyle: "none",
        display: "flex",
        alignItems: "center",
        gap: 1.25,
        px: 1.5,
        py: 1.25,
        border: 1,
        borderColor: "divider",
        borderRadius: 1,
      }}
    >
      <Box sx={{ display: "flex", color: "text.secondary", flexShrink: 0 }}>{icon}</Box>
      <Box sx={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{children}</Box>
      {aside ? (
        <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: "nowrap" }}>
          {aside}
        </Typography>
      ) : null}
    </Box>
  );
}

/** A new tab, and nothing of this page handed to it. */
const NEW_TAB = { target: "_blank", rel: "noopener noreferrer" } as const;

interface ClaimEvidenceListProps {
  readonly files: readonly RewardsClaimEvidence[];
  readonly links: readonly string[];
}

/**
 * The files and links the claim was sent with. A file opens from the short-lived URL the backend signed for this
 * read, in a new tab, when that is an http or https address; with no URL (evidence storage is off), or any other
 * kind, it is a name and a note. A link the employee typed is a link only if it is an https one: anything else is
 * shown as the text it is, so it is never one to click. Nothing is shown when there is neither.
 */
export default function ClaimEvidenceList({ files, links }: ClaimEvidenceListProps): JSX.Element | null {
  if (files.length === 0 && links.length === 0) return null;
  return (
    <DrawerSection title="Evidence">
      <Box component="ul" role="list" sx={{ m: 0, p: 0, display: "flex", flexDirection: "column", gap: 1 }}>
        {files.map((file) => (
          <EvidenceRow
            key={file.id}
            icon={<FileTextIcon size={ICON_SIZE} aria-hidden="true" />}
            aside={formatFileSize(file.sizeBytes)}
          >
            {file.url && isWebUrl(file.url) ? (
              <Link href={file.url} variant="body2" {...NEW_TAB}>
                {file.fileName}
              </Link>
            ) : (
              <>
                <Typography variant="body2">{file.fileName}</Typography>
                <Typography variant="caption" color="text.secondary" component="div">
                  Can&apos;t open this file right now
                </Typography>
              </>
            )}
          </EvidenceRow>
        ))}
        {links.map((link, i) => (
          <EvidenceRow key={`${i}-${link}`} icon={<LinkIcon size={ICON_SIZE} aria-hidden="true" />}>
            {isValidHttpsLink(link) ? (
              <Link href={link.trim()} variant="body2" {...NEW_TAB}>
                {link}
              </Link>
            ) : (
              <Typography variant="body2">{link}</Typography>
            )}
          </EvidenceRow>
        ))}
      </Box>
    </DrawerSection>
  );
}
