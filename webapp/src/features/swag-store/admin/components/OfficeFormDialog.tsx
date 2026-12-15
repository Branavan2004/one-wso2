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

import { useState, type FormEvent, type JSX } from "react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
  Typography,
} from "@wso2/oxygen-ui";
import type { SwagStoreAdminOffice } from "../../api/swagStoreTypes";
import { messageFor } from "../../util/swagStoreError";
import { usePatchOffice } from "../api/useAdminMutations";

/** What an office's collection point is when HR doesn't give one and nobody has changed it. */
export const DEFAULT_COLLECTION_POINT = "Reception";

/** The backend's limits on an office's own fields. */
const MAX_TEXT = 200;
const MAX_LEAD_TIME_DAYS = 60;
const MIN_SORT = -2147483648;
const MAX_SORT = 2147483647;

const WHOLE = /^\d+$/;
const INTEGER = /^-?\d+$/;

/** Fits the backend's limit, counted in characters as it counts them, after trimming. */
const fits = (text: string) => [...text.trim()].length <= MAX_TEXT;

interface OfficeFormDialogProps {
  readonly office: SwagStoreAdminOffice;
  readonly onClose: () => void;
}

/**
 * Edit what the store keeps of its own for a pickup office: the collection point, opening hours, lead time and sort
 * order. Name, address and country come from HR's office list and are shown read-only. The dialog can't be closed
 * while saving; the backend's refusal shows inline.
 */
export default function OfficeFormDialog({ office, onClose }: OfficeFormDialogProps): JSX.Element {
  const save = usePatchOffice();
  const [collectionPoint, setCollectionPoint] = useState(office.collectionPoint);
  const [hours, setHours] = useState(office.hours);
  const [leadTime, setLeadTime] = useState(String(office.leadTimeDays));
  const [sort, setSort] = useState(String(office.sort));
  const held = save.isPending;

  const collectionPointOk = fits(collectionPoint);
  const hoursOk = fits(hours);
  const leadTimeOk = WHOLE.test(leadTime.trim()) && Number(leadTime) <= MAX_LEAD_TIME_DAYS;
  const sortOk = INTEGER.test(sort.trim()) && Number(sort) >= MIN_SORT && Number(sort) <= MAX_SORT;
  const valid = collectionPointOk && hoursOk && leadTimeOk && sortOk;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (held || !valid) return;
    const patch = {
      // An empty collection point is saved as Reception.
      collectionPoint: collectionPoint.trim(),
      hours: hours.trim(),
      leadTimeDays: Number(leadTime),
      sort: Number(sort),
    };
    save.mutate({ id: office.id, patch }, { onSuccess: onClose });
  };

  return (
    <Dialog open onClose={held ? undefined : onClose} maxWidth="sm" fullWidth aria-labelledby="swag-store-office-form">
      <Box component="form" onSubmit={submit} noValidate>
        <DialogTitle id="swag-store-office-form">Edit {office.name}</DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: "8px !important" }}>
          <Box component="dl" sx={{ m: 0, display: "grid", gridTemplateColumns: "auto 1fr", columnGap: 2, rowGap: 0.5 }}>
            <Typography component="dt" variant="body2" color="text.secondary">
              Address
            </Typography>
            <Typography component="dd" variant="body2" sx={{ m: 0 }}>
              {office.address || "—"}
            </Typography>
            <Typography component="dt" variant="body2" color="text.secondary">
              Country
            </Typography>
            <Typography component="dd" variant="body2" sx={{ m: 0 }}>
              {office.country || "—"}
            </Typography>
          </Box>
          {office.hrOfficeId !== null ? (
            <Typography variant="body2" color="text.secondary">
              Name, address and country come from HR&apos;s office list. After they change in the People app, refresh
              this office: pick it again from the Add office list.
            </Typography>
          ) : (
            <Typography variant="body2" color="text.secondary">
              This office was added by hand, before offices came from HR&apos;s office list, so its name, address and
              country can&apos;t change here. Adding the HR office with the same name links it to this one. Otherwise,
              close this office.
            </Typography>
          )}
          <TextField
            label="Collection point"
            size="small"
            disabled={held}
            value={collectionPoint}
            onChange={(e) => setCollectionPoint(e.target.value)}
            error={!collectionPointOk}
            helperText={
              collectionPointOk
                ? `Where shoppers collect their orders. Left empty, it is ${DEFAULT_COLLECTION_POINT}.`
                : `At most ${MAX_TEXT} characters.`
            }
          />
          <TextField
            label="Hours"
            size="small"
            disabled={held}
            value={hours}
            onChange={(e) => setHours(e.target.value)}
            error={!hoursOk}
            helperText={
              hoursOk ? "Opening hours, as shoppers see them at checkout. Can be left empty." : `At most ${MAX_TEXT} characters.`
            }
          />
          <TextField
            label="Lead time (working days)"
            size="small"
            disabled={held}
            value={leadTime}
            onChange={(e) => setLeadTime(e.target.value)}
            error={!leadTimeOk}
            helperText={
              leadTimeOk ? "From payment to ready for pickup." : `A whole number from 0 to ${MAX_LEAD_TIME_DAYS}.`
            }
            slotProps={{ htmlInput: { inputMode: "numeric" } }}
          />
          <TextField
            label="Sort"
            size="small"
            disabled={held}
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            error={!sortOk}
            helperText={
              sortOk
                ? "Lower numbers list first; offices with the same number go by name."
                : `A whole number from ${MIN_SORT} to ${MAX_SORT}.`
            }
            slotProps={{ htmlInput: { inputMode: "numeric" } }}
          />
          {save.isError && <Alert severity="error">{messageFor(save.error)}</Alert>}
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={held}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={held || !valid}
            startIcon={held ? <CircularProgress size={16} color="inherit" /> : undefined}
          >
            {held ? "Saving…" : "Save"}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
