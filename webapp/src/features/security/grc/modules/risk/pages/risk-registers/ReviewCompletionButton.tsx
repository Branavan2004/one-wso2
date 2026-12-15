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

import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Stack, Tooltip } from "@wso2/oxygen-ui";
import type { JSX } from "react";
import { useAuthApiClient } from "@features/security/grc/shim/useAuthApiClient";
import { fetchQuarterlyReviews } from "../../api/riskApi";
import type { QuarterlyReviewCompleted, QuarterlyReviewRegister } from "../../api/riskApi";
import ReviewCompletionDialog from "./ReviewCompletionDialog";
import { quarterName, reviewButtonLabel, reviewDisabledReason, reviewTargets } from "./reviewCompletion";
import type { ReviewTarget } from "./reviewCompletion";

interface ReviewCompletionButtonProps {
  // Told once a review has been sent, so the page can show its own banner.
  onCompleted?: (message: string) => void;
  // Bump to reload the state, e.g. after a reassessment is saved: a quarter that
  // was BLOCKED (nothing reassessed) becomes available without a page reload.
  refreshSignal?: number;
}

// "Completed the Risk Review for Qx": one button per register the caller is a
// Risk Assigner of (normally exactly one), plus the previous quarter's while it
// is still actionable. It asks the backend which registers those are, so it
// renders NOTHING for anyone who assigns no register, and for an environment
// where the feature is off — there is no privilege to check client-side.
export default function ReviewCompletionButton({ onCompleted, refreshSignal }: ReviewCompletionButtonProps): JSX.Element {
  const authFetch = useAuthApiClient();
  const [registers, setRegisters] = useState<QuarterlyReviewRegister[]>([]);
  const [selected, setSelected] = useState<ReviewTarget | null>(null);

  // Only the latest request may set state: loads overlap (refresh, stale, after
  // completing) and an older response must not undo a newer COMPLETED.
  const loadSeqRef = useRef(0);

  const load = useCallback(() => {
    const seq = ++loadSeqRef.current;
    fetchQuarterlyReviews(authFetch)
      .then((r) => {
        if (seq !== loadSeqRef.current) return;
        setRegisters(r);
        // The buttons are gone (the caller no longer assigns a register), so a
        // dialog left open would reappear on its own after a later load.
        if (reviewTargets(r).length === 0) setSelected(null);
      })
      // The button is a convenience: if its state can't be loaded it is simply
      // not drawn (nothing was loaded yet) or left as it was (a reload failed;
      // wiping it would also close an open dialog). The page is unaffected.
      .catch((e: unknown) => {
        console.error(e);
      });
  }, [authFetch]);

  // Runs on mount and again whenever the page bumps refreshSignal.
  useEffect(() => {
    load();
  }, [load, refreshSignal]);

  const targets = reviewTargets(registers);
  if (targets.length === 0) return <></>;

  const handleCompleted = (result: QuarterlyReviewCompleted, target: ReviewTarget) => {
    setSelected(null);
    load();
    onCompleted?.(
      `The ${quarterName(target.quarter)} risk review for ${target.registerName} was sent to ${result.recipient_count} ${
        result.recipient_count === 1 ? "person" : "people"
      }.`,
    );
  };

  return (
    <>
      <Stack direction="row" gap={1} flexWrap="wrap">
        {targets.map((t) => {
          const reason = reviewDisabledReason(t);
          const disabled = reason !== "";
          const label = t.quarter.state === "COMPLETED" ? `${t.quarter.quarter} risk review completed (${t.registerName})` : reviewButtonLabel(t);
          return (
            <Tooltip key={`${t.registerId}-${t.quarter.year}-${t.quarter.quarter}`} title={reason} disableHoverListener={!disabled}>
              {/* The span lets the tooltip show on a disabled button. */}
              <span>
                <Button
                  variant={disabled ? "outlined" : "contained"}
                  size="small"
                  disabled={disabled}
                  onClick={() => setSelected(t)}
                >
                  {label}
                </Button>
              </span>
            </Tooltip>
          );
        })}
      </Stack>
      <ReviewCompletionDialog
        open={selected !== null}
        target={selected}
        onClose={() => setSelected(null)}
        onCompleted={handleCompleted}
        onStale={load}
      />
    </>
  );
}
