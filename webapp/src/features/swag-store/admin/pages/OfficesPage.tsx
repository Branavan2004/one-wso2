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

import { useState, type JSX } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from "@wso2/oxygen-ui";
import { PlusIcon } from "@wso2/oxygen-ui-icons-react";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { useDocumentTitle } from "@hooks/useDocumentTitle";
import { visuallyHidden } from "@utils/visuallyHidden";
import type { SwagStoreAdminOffice } from "../../api/swagStoreTypes";
import TintedChip from "../../components/TintedChip";
import { messageFor } from "../../util/swagStoreError";
import { useAdminOffices } from "../api/useAdminData";
import { usePatchOffice } from "../api/useAdminMutations";
import HROfficePickerDialog from "../components/HROfficePickerDialog";
import OfficeFormDialog from "../components/OfficeFormDialog";

/**
 * `/people-ops/swag-store/locations`: where orders can be collected, for fulfilment ops. Offices are picked from
 * HR's office list; here the store's own details change (collection point, hours, lead time, sort), and an office
 * opens or closes for pickup. Closing asks first; reopening doesn't.
 */
export default function OfficesPage(): JSX.Element {
  useDocumentTitle("Pickup offices · Swag Store");
  const offices = useAdminOffices();
  const toggle = usePatchOffice();
  const [editing, setEditing] = useState<SwagStoreAdminOffice | undefined>(undefined);
  const [closing, setClosing] = useState<SwagStoreAdminOffice | undefined>(undefined);
  const [picking, setPicking] = useState(false);

  // Closing takes the office off every shopper's list, so it asks first.
  const closeOrReopen = (office: SwagStoreAdminOffice) => {
    if (office.active) setClosing(office);
    else toggle.mutate({ id: office.id, patch: { active: true } });
  };
  const close = (office: SwagStoreAdminOffice) => {
    setClosing(undefined);
    toggle.mutate({ id: office.id, patch: { active: false } });
  };

  let body: JSX.Element;
  if (offices.isPending) {
    body = <Skeleton variant="rounded" height={200} aria-label="Loading the offices" />;
  } else if (offices.isError) {
    body = (
      <ErrorNotice onRetry={() => void offices.refetch()} retrying={offices.isFetching} error={offices.error}>
        Couldn&apos;t load the offices.
      </ErrorNotice>
    );
  } else if (offices.data.length === 0) {
    body = (
      <Typography color="text.secondary">There are no pickup offices yet. Add the first one from HR&apos;s office list.</Typography>
    );
  } else {
    body = (
      <Card variant="outlined" sx={{ borderRadius: 1.5, overflowX: "auto" }}>
        <Table size="small" aria-label="Pickup offices">
          <TableHead>
            <TableRow>
              <TableCell>Office</TableCell>
              <TableCell>Country</TableCell>
              <TableCell>Collection point</TableCell>
              <TableCell>Lead time</TableCell>
              <TableCell>Status</TableCell>
              <TableCell align="right">
                <Box component="span" sx={visuallyHidden}>
                  Actions
                </Box>
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {offices.data.map((o) => (
              <TableRow key={o.id}>
                <TableCell>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                    <Box component="span" sx={{ fontWeight: 600 }}>
                      {o.name}
                    </Box>
                    {/* Typed in before offices came from HR. Adding the HR office with its name links it. */}
                    {o.hrOfficeId === null && <TintedChip label="Added by hand" />}
                  </Box>
                </TableCell>
                <TableCell>{o.country || "—"}</TableCell>
                <TableCell>{o.collectionPoint || "—"}</TableCell>
                <TableCell>{o.leadTimeDays === 1 ? "1 day" : `${o.leadTimeDays} days`}</TableCell>
                <TableCell>
                  <TintedChip color={o.active ? "success" : "default"} label={o.active ? "Active" : "Inactive"} />
                </TableCell>
                <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                  <Button size="small" onClick={() => setEditing(o)} aria-label={`Edit ${o.name}`}>
                    Edit
                  </Button>
                  <Button
                    size="small"
                    disabled={toggle.isPending}
                    onClick={() => closeOrReopen(o)}
                    aria-label={`${o.active ? "Close" : "Reopen"} ${o.name}`}
                  >
                    {o.active ? "Close" : "Reopen"}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    );
  }

  return (
    <Box>
      <Typography variant="overline" color="text.secondary" component="p" sx={{ lineHeight: 1.5 }}>
        Swag Store · Locations
      </Typography>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2, mb: 2, flexWrap: "wrap" }}>
        <Typography component="h1" variant="h5" sx={{ m: 0 }}>
          Pickup offices
        </Typography>
        <Button variant="contained" startIcon={<PlusIcon size={16} />} onClick={() => setPicking(true)}>
          Add office
        </Button>
      </Box>
      {toggle.isError && (
        <Alert severity="error" onClose={() => toggle.reset()} sx={{ mb: 2 }}>
          {messageFor(toggle.error)}
        </Alert>
      )}
      {body}
      {editing && (
        // Keyed by office, so each opening starts from that office's saved values.
        <OfficeFormDialog key={editing.id} office={editing} onClose={() => setEditing(undefined)} />
      )}
      {picking && <HROfficePickerDialog onClose={() => setPicking(false)} />}
      {closing && (
        <Dialog
          open
          onClose={() => setClosing(undefined)}
          maxWidth="xs"
          fullWidth
          aria-labelledby="swag-store-close-office"
        >
          <DialogTitle id="swag-store-close-office">Close {closing.name} for pickup?</DialogTitle>
          <DialogContent>
            <Typography variant="body2">Shoppers won&apos;t be able to choose it.</Typography>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setClosing(undefined)}>Cancel</Button>
            <Button variant="contained" color="error" onClick={() => close(closing)}>
              Close
            </Button>
          </DialogActions>
        </Dialog>
      )}
    </Box>
  );
}
