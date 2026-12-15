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
import { Alert, Box, Button, Chip, Skeleton, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from "@wso2/oxygen-ui";
import { PlusIcon } from "@wso2/oxygen-ui-icons-react";
import { useTestimonials } from "../api/useFlightDeckHome";
import type { FlightDeckTestimonial } from "../api/flightDeckTypes";
import ConfirmDelete from "./ConfirmDelete";
import TestimonialDialog from "./TestimonialDialog";
import { serverReason } from "./serverReason";
import { useDeleteTestimonial } from "./useStructureAdmin";

type Notify = (message: string, severity: "success" | "error") => void;

export default function TestimonialsAdminTab({ onMessage }: { onMessage: Notify }) {
  const list = useTestimonials();
  const remove = useDeleteTestimonial();
  const [editing, setEditing] = useState<FlightDeckTestimonial | "new" | null>(null);
  const [deleting, setDeleting] = useState<FlightDeckTestimonial | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const items = list.data ?? [];

  const confirmDelete = async () => {
    if (!deleting) return;
    setProblem(null);
    try {
      await remove.mutateAsync({ id: deleting.id });
      onMessage("Customer deleted.", "success");
      setDeleting(null);
    } catch (error) {
      setProblem(serverReason(error, "Couldn't delete it. Try again."));
    }
  };

  return (
    <Box>
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", mb: 2, gap: 2, flexWrap: "wrap" }}>
        <Typography variant="body2" color="text.secondary">The customers shown in Customer Spotlight on Home.</Typography>
        <Button variant="contained" startIcon={<PlusIcon size={16} />} onClick={() => setEditing("new")}>Add customer</Button>
      </Stack>

      {list.isError && !list.data ? (
        <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => void list.refetch()}>Retry</Button>}>Couldn&apos;t load the customers.</Alert>
      ) : list.isPending ? (
        <Box aria-busy="true" aria-label="Loading the customers">{[0, 1, 2].map((k) => <Skeleton key={k} variant="rectangular" height={56} sx={{ mb: 1, borderRadius: "12px" }} />)}</Box>
      ) : (
        <TableContainer sx={{ border: 1, borderColor: "divider", borderRadius: "14px" }}>
          <Table size="small" aria-label="Customers">
            <TableHead>
              <TableRow>
                <TableCell>Customer</TableCell>
                <TableCell>Website</TableCell>
                <TableCell>Link words</TableCell>
                <TableCell>Sharing</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {items.length === 0 ? (
                <TableRow><TableCell colSpan={5}><Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: "center" }}>No customers yet.</Typography></TableCell></TableRow>
              ) : (
                items.map((t) => (
                  <TableRow key={t.id} hover>
                    <TableCell sx={{ maxWidth: 280 }}>
                      <Typography sx={{ fontWeight: 600, overflowWrap: "anywhere" }}>{t.name}</Typography>
                      {t.subTitle && <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>{t.subTitle}</Typography>}
                    </TableCell>
                    <TableCell sx={{ maxWidth: 240, overflowWrap: "anywhere" }}><Typography variant="caption" color="text.secondary">{t.websiteUrl}</Typography></TableCell>
                    <TableCell sx={{ maxWidth: 240, overflowWrap: "anywhere" }}>{t.linkLabel}</TableCell>
                    <TableCell>{t.isShareable ? <Chip size="small" color="success" variant="outlined" label="Can be shared" /> : <Chip size="small" variant="outlined" label="Internal only" />}</TableCell>
                    <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                      <Button size="small" onClick={() => setEditing(t)} aria-label={`Edit ${t.name}`}>Edit</Button>
                      <Button size="small" color="error" onClick={() => { setProblem(null); setDeleting(t); }} aria-label={`Delete ${t.name}`}>Delete</Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {editing !== null && (
        <TestimonialDialog key={editing === "new" ? "new" : editing.id} testimonial={editing === "new" ? null : editing} onClose={() => setEditing(null)} onDone={(message) => onMessage(message, "success")} />
      )}
      {deleting && <ConfirmDelete title="Delete this customer?" text={`“${deleting.name}” will be removed from Customer Spotlight for good.`} busy={remove.isPending} problem={problem} onConfirm={() => void confirmDelete()} onCancel={() => setDeleting(null)} />}
    </Box>
  );
}
