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

import { useState } from "react";
import { Alert, Box, Button, Skeleton } from "@wso2/oxygen-ui";
import { LinkIcon } from "@wso2/oxygen-ui-icons-react";
import { LinkedinIcon } from "@components/icons/LinkedinIcon";
import { useAmplifyMe } from "../api/useAmplifyData";
import type { LinkedInStatus } from "../api/amplifyTypes";
import LinkLinkedInDialog from "./LinkLinkedInDialog";
import { ReachConnectionRow } from "./ReachPanels";
import { TaggingConsentRow } from "./TaggingConsentRow";
import RemoveLinkedInDialog from "./RemoveLinkedInDialog";
import { ConnectionCard, ConnectionDetail } from "./ConnectionCard";
import { CONNECTION_BUTTON_SX } from "../util/connectionCard";
import { isAmplifyPhase3Enabled } from "../util/phase3";

const SETTINGS_PATH = "/settings";

const STATUS_LABEL: Record<LinkedInStatus, { label: string; color: "success" | "warning" | "default" }> = {
  ACTIVE: { label: "Connected", color: "success" },
  EXPIRING: { label: "Expires soon", color: "warning" },
  NEEDS_RECONNECT: { label: "Needs reconnect", color: "warning" },
  REMOVED: { label: "Not connected", color: "default" },
  NOT_CONNECTED: { label: "Not connected", color: "default" },
};

const dateOnly = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString() : null);

/**
 * Settings > My Connections: the employee's LinkedIn link for Amplify. Link me opens the consent pop-up
 * (returning here after LinkedIn), Remove connection confirms and deletes the link. Below it, Reach: whether Amplify
 * reads the impressions on the employee's reposts, and Tagging: whether colleagues may tag them in posts (both
 * optional, with the `amplifyPhase3` preview flag).
 */
export default function MyConnectionsSection() {
  const me = useAmplifyMe();
  const [linking, setLinking] = useState(false);
  const [removing, setRemoving] = useState(false);

  if (me.isPending) return <Skeleton variant="rounded" height={72} sx={{ maxWidth: 600 }} />;
  if (me.isError) return <Alert severity="warning">Couldn&apos;t load your LinkedIn connection.</Alert>;

  const status = me.data.linkedin.status;
  const connected = status === "ACTIVE" || status === "EXPIRING";
  const reconnect = status === "NEEDS_RECONNECT";
  const chip = STATUS_LABEL[status] ?? STATUS_LABEL.NOT_CONNECTED;
  const expires = dateOnly(me.data.linkedin.expiresAt);

  return (
    <Box sx={{ maxWidth: 600, display: "flex", flexDirection: "column", gap: 1.5 }}>
      <ConnectionCard
        label="LinkedIn"
        icon={<LinkedinIcon size={24} aria-hidden />}
        title="LinkedIn"
        status={chip}
        action={
          connected ? (
            <Button variant="outlined" color="error" sx={CONNECTION_BUTTON_SX} onClick={() => setRemoving(true)}>
              Remove connection
            </Button>
          ) : (
            <>
              <Button
                variant="contained"
                startIcon={<LinkIcon size={16} />}
                sx={CONNECTION_BUTTON_SX}
                onClick={() => setLinking(true)}
              >
                {reconnect ? "Link again" : "Link me"}
              </Button>
              {reconnect && (
                <Button size="small" variant="outlined" color="error" sx={CONNECTION_BUTTON_SX} onClick={() => setRemoving(true)}>
                  Remove connection
                </Button>
              )}
            </>
          )
        }
      >
        {connected && expires && <ConnectionDetail>Link renews by {expires}</ConnectionDetail>}
      </ConnectionCard>
      {isAmplifyPhase3Enabled() && <ReachConnectionRow />}
      {isAmplifyPhase3Enabled() && <TaggingConsentRow linkedInConnected={connected} />}

      <LinkLinkedInDialog
        open={linking}
        onClose={() => setLinking(false)}
        returnTo={SETTINGS_PATH}
        reconnect={reconnect}
      />
      <RemoveLinkedInDialog open={removing} onClose={() => setRemoving(false)} />
    </Box>
  );
}
