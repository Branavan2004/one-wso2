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
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography } from "@wso2/oxygen-ui";
import { PlusIcon } from "@wso2/oxygen-ui-icons-react";
import { humanizeHttpError } from "@api/http";
import { useFlightDeckAdminGate } from "../admin/useFlightDeckAdminGate";
import { useCreateJourney } from "../api/useJourney";
import { productCodeFrom } from "../journey/productCode";

function NewJourneyDialog({ taken, onClose }: { taken: string[]; onClose: () => void }) {
  const [name, setName] = useState("");
  const create = useCreateJourney();
  const code = productCodeFrom(name);
  const clash = taken.includes(code);
  return (
    <Dialog open onClose={create.isPending ? undefined : onClose} fullWidth maxWidth="xs" aria-labelledby="new-journey-title">
      <DialogTitle id="new-journey-title">New sales journey</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ pt: 0.5 }}>
          <TextField autoFocus fullWidth size="small" label="Product name" value={name} onChange={(e) => setName(e.target.value)} slotProps={{ htmlInput: { maxLength: 100 } }} />
          <Typography variant="caption" color="text.secondary">It starts with the standard stages and is a draft until you publish it.</Typography>
          {name.trim() !== "" && code === "" && <Alert severity="warning">The name has to give an address that starts with a letter (a to z) and has at least two characters, for example &quot;Suite 365&quot; rather than &quot;365 Suite&quot;.</Alert>}
          {code !== "" && <Typography variant="caption" color="text.secondary">Its address will be <strong>{code}</strong>. The address is permanent: it can&apos;t be changed or reused later.</Typography>}
          {clash && <Alert severity="warning">A journey with this name already exists.</Alert>}
          {create.error && <Alert severity="error">{humanizeHttpError(create.error)}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={create.isPending}>Cancel</Button>
        <Button variant="contained" disabled={name.trim() === "" || code === "" || clash || create.isPending}
          onClick={() => create.mutate({ code, name: name.trim() }, { onSuccess: onClose })}>{create.isPending ? "Creating…" : "Create journey"}</Button>
      </DialogActions>
    </Dialog>
  );
}

/** "New journey" for Sales Admins: starts a journey for a new product. Nothing for anyone else. */
export default function NewJourneyButton({ taken }: { taken: string[] }) {
  const gate = useFlightDeckAdminGate(true);
  const [adding, setAdding] = useState(false);
  // A failed access check is not the same as "not an admin": say so and let the person try again.
  if (gate.isError) return <Button size="small" color="warning" variant="outlined" onClick={gate.retry}>Couldn&apos;t check your access. Retry</Button>;
  if (!gate.isAdmin) return null;
  return (
    <>
      <Button size="small" variant="outlined" startIcon={<PlusIcon size={14} />} onClick={() => setAdding(true)}>New journey</Button>
      {adding && <NewJourneyDialog taken={taken} onClose={() => setAdding(false)} />}
    </>
  );
}
