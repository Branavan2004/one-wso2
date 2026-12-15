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
  FormControl,
  FormControlLabel,
  FormLabel,
  Radio,
  RadioGroup,
  Skeleton,
  Typography,
} from "@wso2/oxygen-ui";
import { HttpError } from "@api/http";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import type { SwagStoreHROffice } from "../../api/swagStoreTypes";
import { errorCodeOf, messageFor } from "../../util/swagStoreError";
import { useAdminHROffices } from "../api/useAdminData";
import { usePickHROffice } from "../api/useAdminMutations";
import { DEFAULT_COLLECTION_POINT } from "./OfficeFormDialog";

/**
 * Why a pick failed. HR being down gets its own line, not the shopper's employee-record one, and so does an office
 * that has left HR's list since the dialog read it.
 */
function hrMessage(err: unknown): string {
  if (errorCodeOf(err) === "hr_unavailable") {
    return "HR's office list can't be reached right now. Try again in a minute.";
  }
  if (err instanceof HttpError && err.status === 404) return "That office is no longer on HR's list.";
  return messageFor(err);
}

/** HR's name for an office, or the backend's stand-in when HR's is blank. */
const officeName = (o: SwagStoreHROffice) => o.name.trim() || `Office ${o.hrOfficeId}`;

/** True when the HR office is already an open pickup office: picking it again refreshes it from HR. */
const isOpen = (o: SwagStoreHROffice) => o.pickupOfficeId !== null && o.active;

/** What the list says under an HR office that is already a pickup office. */
function pickedNote(o: SwagStoreHROffice): string | undefined {
  if (!o.pickupOfficeId) return undefined;
  return o.active
    ? "Open for pickup. Picking it refreshes its name, address and country from HR."
    : "Closed for pickup. Adding it opens it again.";
}

interface HROfficePickerDialogProps {
  readonly onClose: () => void;
}

/**
 * "Add office": pick one of HR's offices. Offices come only from HR's list (kept in the People app), so nobody types
 * one in here. A new pickup office takes HR's name, address and country and is collected at Reception. Picking an
 * office that is already open refreshes those details from HR.
 */
export default function HROfficePickerDialog({ onClose }: HROfficePickerDialogProps): JSX.Element {
  const hrOffices = useAdminHROffices();
  const pick = usePickHROffice();
  const [chosen, setChosen] = useState("");
  const held = pick.isPending;
  // Read from the list as shown: an office that has left HR's list since it was chosen can't be picked.
  const chosenOffice = hrOffices.isError ? undefined : hrOffices.data?.find((o) => String(o.hrOfficeId) === chosen);
  const refreshing = chosenOffice !== undefined && isOpen(chosenOffice);

  const choose = (value: string) => {
    setChosen(value);
    // An earlier pick's error was about another office.
    pick.reset();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (held || !chosenOffice) return;
    pick.mutate(chosenOffice.hrOfficeId, { onSuccess: onClose });
  };

  let body: JSX.Element;
  if (hrOffices.isPending) {
    body = <Skeleton variant="rounded" height={160} aria-label="Loading HR's offices" />;
  } else if (hrOffices.isError) {
    body = (
      <ErrorNotice onRetry={() => void hrOffices.refetch()} retrying={hrOffices.isFetching} error={hrOffices.error}>
        Couldn&apos;t load HR&apos;s offices.
      </ErrorNotice>
    );
  } else if (hrOffices.data.length === 0) {
    body = <Typography color="text.secondary">HR&apos;s office list is empty.</Typography>;
  } else {
    body = (
      <FormControl component="fieldset" sx={{ width: "100%" }} disabled={held}>
        <FormLabel component="legend" sx={{ mb: 1, fontWeight: 600, color: "text.primary" }}>
          HR office
        </FormLabel>
        <RadioGroup value={chosenOffice ? chosen : ""} onChange={(e) => choose(e.target.value)} sx={{ gap: 1 }}>
          {hrOffices.data.map((o) => {
            const note = pickedNote(o);
            return (
              <FormControlLabel
                key={o.hrOfficeId}
                value={String(o.hrOfficeId)}
                disabled={held}
                control={<Radio size="small" />}
                sx={{
                  m: 0,
                  p: 1.5,
                  alignItems: "flex-start",
                  border: 1,
                  borderColor: String(o.hrOfficeId) === chosen ? "primary.main" : "divider",
                  borderRadius: 1.5,
                  ".MuiRadio-root": { pt: 0.25 },
                }}
                label={
                  <Box sx={{ display: "flex", flexDirection: "column", gap: 0.25 }}>
                    <Typography component="span" sx={{ fontWeight: 600 }}>
                      {officeName(o)}
                      {o.country && ` · ${o.country}`}
                    </Typography>
                    {o.addresses.length > 0 && (
                      <Typography component="span" variant="body2" color="text.secondary">
                        {o.addresses.join("; ")}
                      </Typography>
                    )}
                    {note && (
                      <Typography component="span" variant="body2">
                        {note}
                      </Typography>
                    )}
                  </Box>
                }
              />
            );
          })}
        </RadioGroup>
      </FormControl>
    );
  }

  return (
    <Dialog open onClose={held ? undefined : onClose} maxWidth="sm" fullWidth aria-labelledby="swag-store-hr-office-picker">
      <Box component="form" onSubmit={submit} noValidate>
        <DialogTitle id="swag-store-hr-office-picker">Add office</DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: "8px !important" }}>
          <Typography variant="body2" color="text.secondary">
            Offices come from HR&apos;s office list. To add an office that isn&apos;t listed, add it in the People app
            first. A new pickup office is collected at {DEFAULT_COLLECTION_POINT}; you can change that after. Picking
            an open office again refreshes its name, address and country from HR.
          </Typography>
          {body}
          {pick.isError && <Alert severity="error">{hrMessage(pick.error)}</Alert>}
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={held}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={held || !chosenOffice}
            startIcon={held ? <CircularProgress size={16} color="inherit" /> : undefined}
          >
            {refreshing ? (held ? "Refreshing…" : "Refresh from HR") : held ? "Adding…" : "Add office"}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
