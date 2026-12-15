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

import { useState } from "react";
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Grid, IconButton, Skeleton, Stack, Typography } from "@wso2/oxygen-ui";
import { XIcon } from "@wso2/oxygen-ui-icons-react";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { formatCount } from "../insights/insightsMath";
import type { ContentRow } from "../insights/insightsTypes";
import VisitorsDialog from "../insights/VisitorsDialog";

function Figure({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <Box sx={{ p: 1.5, border: 1, borderColor: "divider", borderRadius: "12px", height: "100%" }}>
      <Typography variant="caption" color="text.secondary" sx={{ textTransform: "uppercase", letterSpacing: 0.5, fontWeight: 600 }}>{label}</Typography>
      <Typography component="div" sx={{ fontSize: 26, fontWeight: 700, lineHeight: 1.15 }}>{value}</Typography>
      <Typography variant="caption" color="text.secondary">{hint}</Typography>
    </Box>
  );
}

export interface PerformanceRead {
  /** `null` is a successful answer with no row for this content (no activity yet, shown as zeros); `undefined` is no answer at all, which is an error once loading ends, never zero views. */
  data: ContentRow | null | undefined;
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  error: unknown;
  refetch: () => unknown;
}

export default function ContentPerformanceDialog({ title, perf, retired, onClose }: { title: string; perf: PerformanceRead; retired: boolean; onClose: () => void }) {
  const [who, setWho] = useState(false);
  const row = perf.data ?? null;
  const n = (v: number | undefined) => formatCount(v ?? 0);
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="content-performance-title">
      <DialogTitle component="div" sx={{ pr: 6 }}>
        <Typography id="content-performance-title" component="h2" variant="h6" sx={{ fontWeight: 600 }}>Content performance</Typography>
        <Typography variant="body2" color="text.secondary" noWrap>{title} · last 30 days</Typography>
        <IconButton aria-label="Close" onClick={onClose} sx={{ position: "absolute", right: 12, top: 12 }}><XIcon size={18} aria-hidden /></IconButton>
      </DialogTitle>
      <DialogContent dividers>
        {retired ? (
          <Typography variant="body2" color="text.secondary">Numbers aren&apos;t counted for retired content. Restore it to count its views again.</Typography>
        ) : perf.isPending ? (
          <Skeleton variant="rectangular" height={150} role="status" aria-label="Loading" sx={{ borderRadius: "14px" }} />
        ) : perf.isError || perf.data === undefined ? (
          <ErrorNotice error={perf.error} onRetry={() => void perf.refetch()} retrying={perf.isFetching}>Couldn&apos;t load this content&apos;s numbers.</ErrorNotice>
        ) : (
          <>
            <Grid container spacing={1.5}>
              <Grid size={{ xs: 6 }}><Figure label="Total views" value={n(row?.totalViews)} hint="Times it was opened" /></Grid>
              <Grid size={{ xs: 6 }}><Figure label="Unique views" value={n(row?.uniqueViews)} hint="Different people who opened it" /></Grid>
              <Grid size={{ xs: 6 }}><Figure label="Preview clicks" value={n(row?.previewClicks)} hint="Watched in the preview for 10 seconds or more" /></Grid>
              <Grid size={{ xs: 6 }}><Figure label="Outlinks" value={n(row?.outlinkClicks)} hint="Opened in a new tab" /></Grid>
            </Grid>
            {!row && <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>Nobody opened it in the last 30 days.</Typography>}
            {row && row.uniqueViews > 0 && (
              <Stack sx={{ mt: 1.5 }}>
                <Button size="small" onClick={() => setWho(true)} sx={{ alignSelf: "flex-start", textTransform: "none" }}>See who opened it</Button>
              </Stack>
            )}
            <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1.5 }}>Counted the same way as Insights, for all of Flight Deck, leaving out admins&apos; own opens.</Typography>
          </>
        )}
      </DialogContent>
      <DialogActions><Button onClick={onClose}>Close</Button></DialogActions>
      {who && row && <VisitorsDialog title={title} subtitle="People who opened this content in the last 30 days" visitors={row.visitors} count={row.uniqueViews} onClose={() => setWho(false)} />}
    </Dialog>
  );
}
