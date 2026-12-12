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
import { Alert, Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, FormControlLabel, LinearProgress, Skeleton, Stack, Typography } from "@wso2/oxygen-ui";
import { serverReason } from "../../admin/serverReason";
import { useJourneySizePlan, useSummarizeJourneyContents } from "../useJourney";
import { CHARS_PER_PAGE, CHARS_PER_WORD, formatChars, planSummaries } from "../summaryPlan";
import type { AdminSection, JourneySummary, SizeContent } from "../journeyTypes";

const pages = (chars: number): string => {
  const n = Math.max(1, Math.round(chars / CHARS_PER_PAGE));
  return `about ${formatChars(n)} ${n === 1 ? "page" : "pages"}`;
};

/** What a content is now: its full text, a summary being made or ready, a summary that is out of date, or a summary that could not be made. */
function ContentState({ content, summary }: { content: SizeContent; summary: JourneySummary | undefined }) {
  if (summary?.status === "summarizing") {
    const done = Math.min(summary.partsDone, summary.partsTotal);
    return (
      <Box sx={{ minWidth: 190 }}>
        <Typography variant="caption" color="text.secondary">Summarising: {done} of {summary.partsTotal} parts</Typography>
        <LinearProgress variant="determinate" value={summary.partsTotal > 0 ? (done / summary.partsTotal) * 100 : 0} aria-label={`Summarising ${content.title}`} />
      </Box>
    );
  }
  if (summary?.status === "failed") return <Chip size="small" color="error" variant="outlined" label="Not summarised" />;
  if (content.state === "summarized") return <Chip size="small" color="success" label={`Summary of ${formatChars(summary?.summaryChars ?? content.effectiveChars)} characters`} />;
  if (content.state === "stale") return <Chip size="small" color="warning" variant="outlined" label="Summary out of date" />;
  return <Chip size="small" variant="outlined" label="Full text" />;
}

/**
 * Shown when the linked contents are too long to be read together. They are never cut: the admin sees them longest first, chooses the ones
 * to summarise, and the AI shortens each to its share of the room that is left. The summaries then stand in for the full text.
 */
export default function JourneySizeDialog({ section, onWrite, onNotice, onClose }: { section: AdminSection; onWrite: () => void; onNotice: (message: string, severity: "success" | "error") => void; onClose: () => void }) {
  // A new check is made when a summary starts or finishes, not at every step of its progress.
  const signature = section.summaries.map((s) => `${s.contentId}:${s.status}:${s.summaryChars ?? 0}`).join("|");
  const sizes = useJourneySizePlan(section.sectionId, signature);
  const summarize = useSummarizeJourneyContents();
  const [chosen, setChosen] = useState<number[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const working = section.summaries.some((s) => s.status === "summarizing");
  const busy = working || summarize.isPending;
  const plan = sizes.data;

  const rows = plan ? [...plan.contents].sort((a, b) => b.chars - a.chars || a.title.localeCompare(b.title)) : [];
  const picked = plan ? chosen.filter((id) => plan.contents.some((c) => c.contentId === id)) : [];
  const choice = plan && picked.length > 0 ? planSummaries(plan, picked) : null;
  const toRead = plan && choice?.feasible ? Object.keys(choice.targets).reduce((sum, id) => sum + (plan.contents.find((c) => c.contentId === Number(id))?.chars ?? 0), 0) : 0;
  const failed = section.summaries.filter((s) => s.status === "failed" && s.message);

  const toggle = (id: number, on: boolean) => setChosen((now) => (on ? [...new Set([...now, id])] : now.filter((x) => x !== id)));

  const start = async () => {
    if (!choice?.feasible || busy) return;
    setFailure(null);
    try {
      await summarize.mutateAsync({ sectionId: section.sectionId, contentIds: picked });
      setChosen([]);
      onNotice("The AI is summarising. You can close this window: it carries on in the background.", "success");
    } catch (error) {
      setFailure(serverReason(error, "Couldn't start summarising. Try again."));
    }
  };

  const write = () => {
    onClose();
    onWrite();
  };

  let body: React.ReactNode;
  if (sizes.isPending) {
    body = <Box aria-busy="true" aria-label="Checking how long the contents are"><Skeleton variant="rectangular" height={160} sx={{ borderRadius: "12px" }} /></Box>;
  } else if (sizes.isError || !plan) {
    body = <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => void sizes.refetch()}>Retry</Button>}>{serverReason(sizes.error, "Couldn't check how long the contents are.")}</Alert>;
  } else {
    body = (
      <Stack spacing={2}>
        {plan.fits && !working && (
          <Alert severity="success">
            {plan.usesSummaries
              ? `Everything fits now: the AI will read about ${formatChars(plan.effectiveTotal)} of ${formatChars(plan.limit)} characters, using the summaries below.`
              : `These contents fit whole: ${formatChars(plan.fullTotal)} of ${formatChars(plan.limit)} characters. Nothing needs to be summarised.`}
          </Alert>
        )}
        {!plan.fits && !working && (
          <Alert severity="warning">
            Together the linked contents have {formatChars(plan.fullTotal)} characters, and the AI can read {formatChars(plan.limit)} at most. Choose one or more to summarise, starting with the longest. The AI shortens each one without adding anything, and the summaries are used when the section is written. Your contents are not changed.
          </Alert>
        )}
        {working && <Alert severity="info">The AI is summarising. You can close this window: it carries on in the background, and Write it with AI works when it is done.</Alert>}
        <Box component="ul" aria-label="Linked contents, longest first" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1 }}>
          {rows.map((content) => {
            const summary = section.summaries.find((s) => s.contentId === content.contentId);
            const unavailable = !content.canSummarize;
            return (
              <Box component="li" key={content.contentId} sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2, flexWrap: "wrap", border: "1px solid", borderColor: "divider", borderRadius: 2, px: 1.5, py: 0.75 }}>
                <FormControlLabel
                  sx={{ minWidth: 0, flex: "1 1 260px", m: 0 }}
                  disabled={busy || unavailable}
                  control={<Checkbox size="small" checked={picked.includes(content.contentId)} onChange={(_, on) => toggle(content.contentId, on)} />}
                  label={
                    <Box sx={{ minWidth: 0 }}>
                      <Typography component="span" sx={{ display: "block", fontWeight: 600, overflowWrap: "anywhere" }}>{content.title}</Typography>
                      <Typography component="span" variant="caption" color="text.secondary" sx={{ display: "block" }}>
                        {formatChars(content.chars)} characters · {pages(content.chars)}
                        {unavailable ? ". Too long to summarise: split it into smaller contents, or take it out." : ""}
                      </Typography>
                    </Box>
                  }
                />
                <ContentState content={content} summary={summary} />
              </Box>
            );
          })}
        </Box>
        {failed.map((s) => {
          const title = plan.contents.find((c) => c.contentId === s.contentId)?.title ?? `Content ${s.contentId}`;
          return <Alert key={s.contentId} severity="error">{title}: {s.message}</Alert>;
        })}
        {!plan.fits && !working && picked.length > 0 && choice && (
          choice.feasible ? (
            <Alert severity="info">
              {rows.filter((c) => choice.targets[c.contentId]).map((c) => (
                <Box key={c.contentId} component="span" sx={{ display: "block" }}>
                  {c.title}: from {formatChars(c.chars)} to about {formatChars(choice.targets[c.contentId])} characters (about {formatChars(Math.floor(choice.targets[c.contentId] / CHARS_PER_WORD))} words)
                </Box>
              ))}
              <Box component="span" sx={{ display: "block", mt: 0.5 }}>Afterwards the AI reads about {formatChars(choice.afterTotal)} of {formatChars(plan.limit)} characters.</Box>
              <Box component="span" sx={{ display: "block" }}>It reads about {formatChars(toRead)} characters of text to do this, which can take a few minutes.</Box>
            </Alert>
          ) : (
            <Alert severity="warning">{choice.reason}</Alert>
          )
        )}
        {failure && <Alert severity="error">{failure}</Alert>}
      </Stack>
    );
  }

  return (
    <Dialog open onClose={summarize.isPending ? undefined : onClose} fullWidth maxWidth="md" scroll="paper" aria-labelledby="journey-size-dialog-title">
      <DialogTitle id="journey-size-dialog-title">{plan?.fits ? "The linked contents" : "These contents are too long together"}</DialogTitle>
      <DialogContent dividers>
        <DialogContentText component="div" sx={{ mb: 2 }}>The AI is given the text of every content linked to “{section.title}”.</DialogContentText>
        {body}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={summarize.isPending}>Close</Button>
        {plan && !plan.fits && (
          <Button variant="contained" onClick={() => void start()} disabled={busy || !choice?.feasible}>
            {summarize.isPending ? "Starting…" : picked.length > 0 ? `Summarise ${picked.length} selected` : "Summarise selected"}
          </Button>
        )}
        {plan?.fits && !working && <Button variant="contained" onClick={write}>Write it with AI</Button>}
      </DialogActions>
    </Dialog>
  );
}
