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

import { Alert, Box, Button, CircularProgress, Stack, Typography } from "@wso2/oxygen-ui";
import FallbackImage from "../../components/FallbackImage";
import { FlightScene, sceneFor } from "../../flight/art";
import { pictureOfValue } from "../../util/contentPicture";
import { AlertCircleIcon, ExternalLinkIcon } from "@wso2/oxygen-ui-icons-react";
import { useBlockedFrames, useLinkCheck } from "../../api/useLinkCheck";
import { openTargetOf } from "../../util/contentLook";
import type { MediaItem } from "../blockShapes";
import { isVideoPlayerFrame, isWideFrame, mediaPlanOf } from "../mediaLink";

const FRAME_SX = { width: "100%", border: 0, display: "block", bgcolor: "action.hover", borderRadius: "14px" } as const;

/** What is shown in place of a frame when the content can't be framed: its cover picture (the admin's, the content's thumbnail, or one picked for it), with the way to open it. */
function CoverCard({ item, message, open }: { item: MediaItem; message: string; open: string | null }) {
  const picture = pictureOfValue(item.picture);
  const seed = String(item.contentId ?? item.link);
  const fallback = <FlightScene scene={sceneFor(seed)} pick={seed} />;
  return (
    <Box role="status" data-testid="media-cover" sx={{ position: "relative", overflow: "hidden", borderRadius: "14px", aspectRatio: "16 / 9", minHeight: 240, bgcolor: "#050A1C", color: "#fff" }}>
      <Box sx={{ position: "absolute", inset: 0 }}>
        {picture.kind === "image" ? <FallbackImage src={picture.url} fallback={fallback} /> : picture.kind === "scene" ? <FlightScene scene={picture.scene} pick={seed} /> : fallback}
      </Box>
      <Box aria-hidden sx={{ position: "absolute", inset: 0, background: "linear-gradient(rgba(5,10,28,0.55), rgba(5,10,28,0.78))" }} />
      <Stack sx={{ position: "relative", height: "100%", minHeight: 240, alignItems: "center", justifyContent: "center", gap: 1.5, textAlign: "center", p: 3 }}>
        <AlertCircleIcon size={28} aria-hidden />
        <Typography sx={{ fontWeight: 600, color: "#fff" }}>{message}</Typography>
        {open && <Button variant="contained" component="a" href={open} target="_blank" rel="noopener noreferrer" endIcon={<ExternalLinkIcon size={15} />}>Open in New Window</Button>}
      </Stack>
    </Box>
  );
}

/** One content, shown large: framed at once (YouTube, Vimeo, Google files), framed if the site allows it, or opened in a new window. */
function MediaItemView({ item }: { item: MediaItem }) {
  const blocked = useBlockedFrames();
  const plan = mediaPlanOf(item, blocked.data ?? []);
  // The list of sites that can't be framed is read first: a site on it is not asked about.
  const waitingForList = blocked.isLoading;
  const check = useLinkCheck(plan.kind === "check" && !waitingForList ? plan.link : null);
  const open = openTargetOf({ contentLink: item.link });
  const src = plan.kind === "frame" ? plan.src : plan.kind === "check" && check.data?.status === "SUCCESS" ? plan.link : null;
  const checking = plan.kind === "check" && (waitingForList || check.isPending);
  const reason = plan.kind === "tab" ? "This content opens in a new window." : check.data?.status === "RESTRICTED" ? "This site doesn't allow itself to be shown inside another page." : "This link can't be reached right now, so it can't be shown here.";

  return (
    <Box component="figure" sx={{ m: 0 }} data-testid="media-item">
      <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "space-between", mb: 1, flexWrap: "wrap" }}>
        <Typography component="figcaption" sx={{ fontWeight: 700, fontSize: 18, minWidth: 0, overflowWrap: "anywhere" }}>{item.title}</Typography>
        {item.available && open && <Button size="small" variant="outlined" component="a" href={open} target="_blank" rel="noopener noreferrer" endIcon={<ExternalLinkIcon size={14} />}>Open in New Window</Button>}
      </Stack>
      {!item.available ? (
        <Alert severity="warning">This content isn&apos;t available any more: it was deleted, or it can&apos;t be opened. Remove it from this section.</Alert>
      ) : src ? (
        <Box
          component="iframe"
          title={item.title}
          src={src}
          loading="lazy"
          allowFullScreen
          referrerPolicy={isVideoPlayerFrame(src) ? "strict-origin-when-cross-origin" : "no-referrer"}
          sandbox="allow-same-origin allow-scripts allow-presentation allow-forms"
          sx={{ ...FRAME_SX, ...(isWideFrame(src) ? { aspectRatio: "16 / 9", maxHeight: "80vh" } : { height: "clamp(480px, 75vh, 800px)" }) }}
        />
      ) : checking ? (
        <Stack aria-busy="true" aria-label="Checking the link" sx={{ ...FRAME_SX, minHeight: 240, alignItems: "center", justifyContent: "center", gap: 1.5 }}>
          <CircularProgress size={28} />
          <Typography variant="body2" color="text.secondary">Checking that it can be shown here…</Typography>
        </Stack>
      ) : (
        <CoverCard item={item} message={reason} open={open} />
      )}
    </Box>
  );
}

/** The contents of a "contents only" section, one after another, each large with its title above it. */
export default function MediaBlockView({ items }: { items: MediaItem[] }) {
  return (
    <Stack spacing={4}>
      {items.map((item, i) => <MediaItemView key={`${item.kind}-${item.contentId ?? item.link}-${i}`} item={item} />)}
    </Stack>
  );
}
