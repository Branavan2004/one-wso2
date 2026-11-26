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

// The People App's "Confirm update": every field an edit of someone's record
// is about to change, before → after, so what gets written is what was meant.

import type { ReactNode } from "react";
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from "@wso2/oxygen-ui";
import { dialogPaperSx } from "@components/confirmation-dialog/dialogPaperSx";
import type { ChangeRow } from "./changeRows";

export default function ConfirmChangesDialog({
  open,
  section,
  rows,
  pending,
  confirmDisabled,
  onConfirm,
  onClose,
  children,
}: {
  open: boolean;
  /** The section being changed, as its heading reads — "Resignation details". */
  section: string;
  rows: ChangeRow[];
  pending?: boolean;
  /** Something below still has to be settled — a date to apply it on. */
  confirmDisabled?: boolean;
  onConfirm: () => void;
  onClose: () => void;
  /** Anything more to settle before saving, below the changes. */
  children?: ReactNode;
}) {
  return (
    <Dialog
      open={open}
      onClose={pending ? undefined : onClose}
      fullWidth
      maxWidth="sm"
      slotProps={{ paper: { sx: dialogPaperSx } }}
    >
      <DialogTitle>Confirm update</DialogTitle>
      <DialogContent>
        <Typography sx={{ fontSize: 14, mb: 1.5 }}>{`Update ${section}?`}</Typography>
        <Box component="dl" sx={{ m: 0 }}>
          {/* Labels can repeat — two contacts added — so the position keys them too. */}
          {rows.map((row, i) => (
            <Box key={`${i}-${row.label}`} sx={{ mb: 1.25 }}>
              <Typography component="dt" sx={{ fontSize: 12, fontWeight: 600, color: "text.secondary" }}>
                {row.label}
              </Typography>
              <Typography component="dd" sx={{ m: 0, fontSize: 14, overflowWrap: "anywhere" }}>
                <Box component="span" sx={{ color: "text.secondary" }}>
                  {row.from}
                </Box>
                {"  →  "}
                <Box component="span" sx={{ fontWeight: 600 }}>
                  {row.to}
                </Box>
              </Typography>
            </Box>
          ))}
        </Box>
        {children}
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2, gap: 1 }}>
        <Button size="small" onClick={onClose} disabled={pending}>
          Cancel
        </Button>
        <Button
          size="small"
          variant="contained"
          color="primary"
          onClick={onConfirm}
          disabled={pending || confirmDisabled}
          autoFocus
        >
          {pending ? "Saving…" : "Update"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
