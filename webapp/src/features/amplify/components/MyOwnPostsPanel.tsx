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

import { Box, Link, Typography } from "@wso2/oxygen-ui";
import { ExternalLinkIcon, ImageIcon } from "@wso2/oxygen-ui-icons-react";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import type { OwnPost } from "../api/amplifyTypes";
import { useMyOwnPosts } from "../api/useAmplifyData";
import { shortDate } from "../util/dashboardFormat";
import { isAllowedLink } from "../util/linkedinPost";
import { WRITTEN_POST_FAILURES, WRITTEN_POST_STATUS_LABELS, photoRefusedNote } from "../util/ownPosts";
import { AMPLIFY_RADIUS } from "../util/radius";
import { PlainStatus, SoftPill } from "./AmplifyTone";
import { SectionLabel } from "./DashboardParts";

/** One own post: when it was written, where it is, and the post on LinkedIn or why it wasn't posted. */
function WrittenPost({ post }: { post: OwnPost }) {
  const url = post.linkedinUrl;
  const failure =
    post.status !== "FAILED"
      ? null
      : post.photoRefused
        ? photoRefusedNote(post.photoCount)
        : WRITTEN_POST_FAILURES[post.failureReason ?? "RETRIES_EXHAUSTED"];
  return (
    <Box
      component="li"
      sx={{ display: "flex", alignItems: "flex-start", gap: 2, py: 1.25, borderTop: "1px solid", borderColor: "divider" }}
    >
      <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: "nowrap", minWidth: 72 }}>
        {shortDate(post.requestedAt)}
      </Typography>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        {post.status === "QUEUED" ? (
          <SoftPill>{WRITTEN_POST_STATUS_LABELS.QUEUED}</SoftPill>
        ) : (
          <PlainStatus muted={post.status === "FAILED"}>{WRITTEN_POST_STATUS_LABELS[post.status]}</PlainStatus>
        )}
        {post.hasPhoto && (
          <Typography
            component="span"
            variant="caption"
            color="text.secondary"
            sx={{ display: "inline-flex", alignItems: "center", gap: 0.5, ml: 1 }}
          >
            <ImageIcon size={13} aria-hidden="true" />{" "}
            {(post.photoCount ?? 1) > 1 ? `With ${post.photoCount} photos` : "With photo"}
          </Typography>
        )}
        {failure && (
          <Typography variant="body2" color="text.secondary">
            {failure}
          </Typography>
        )}
      </Box>
      {url && isAllowedLink(url) && (
        <Link
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          underline="hover"
          sx={{ display: "inline-flex", alignItems: "center", gap: 0.5, fontSize: 13, fontWeight: 600, flexShrink: 0 }}
        >
          Open on LinkedIn
          <ExternalLinkIcon size={13} aria-hidden="true" />
        </Link>
      )}
    </Box>
  );
}

/**
 * Your posts on My points & Coins: the own posts the caller wrote in Amplify (GET /me/own-posts), newest first, each
 * Posting, On LinkedIn (with a link) or Not posted (with why). Their points show in Activity once posted. Nothing
 * while there are none.
 */
export default function MyOwnPostsPanel() {
  const mine = useMyOwnPosts();
  const posts = mine.data?.items ?? [];
  if (!mine.isError && posts.length === 0) return null;
  return (
    <Box
      component="section"
      aria-label="Your posts"
      sx={{ border: "1px solid", borderColor: "divider", borderRadius: AMPLIFY_RADIUS, pt: 2, pb: 1, px: 2, mb: 3 }}
    >
      <SectionLabel>Your posts</SectionLabel>
      {mine.isError ? (
        <ErrorNotice error={mine.error} onRetry={() => void mine.refetch()} severity="warning" sx={{ mt: 1.5, mb: 1 }}>
          Couldn&apos;t load the posts you wrote in Amplify.
        </ErrorNotice>
      ) : (
        <Box component="ul" sx={{ listStyle: "none", p: 0, m: 0, mt: 1.5 }}>
          {posts.map((post) => (
            <WrittenPost key={post.id} post={post} />
          ))}
        </Box>
      )}
    </Box>
  );
}
