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

import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Paper,
  Stack,
  Tooltip,
  Typography,
} from "@wso2/oxygen-ui";
import { X } from "@wso2/oxygen-ui-icons-react";
import { type JSX, useEffect, useState } from "react";
import { useAuthApiClient } from "@features/security/grc/shim/useAuthApiClient";
import { useIdTokenClaims } from "@features/security/grc/hooks/useIdTokenClaims";
import {
  auditorCandidates,
  createGrant,
  EXTERNAL_AUDITOR_ADMIN_ROLE,
  fetchAdminUsers,
  fetchManagedAuditors,
  revokeGrant,
  setManagedAuditors,
  type AdminUser,
  type Grant,
  type Role,
} from "../api/adminApi";
import { dialogPaperSx } from "../cardStyles";
import GrantPicker, { type PendingGrant } from "../components/GrantPicker";
import ManagedAuditorsPicker from "../components/ManagedAuditorsPicker";

interface GrantEditorDialogProps {
  open: boolean;
  user: AdminUser | null;
  roles: Role[];
  onClose: () => void;
  // Called after a successful add/revoke so the caller can refetch the user
  // list (grant ids and the up-to-date grant set live server-side; simplest
  // to just re-fetch than to reconcile local state).
  onChanged: () => void;
}

export default function GrantEditorDialog({ open, user, roles, onClose, onChanged }: GrantEditorDialogProps): JSX.Element {
  const authFetch = useAuthApiClient();
  const claims = useIdTokenClaims();
  const callerSub = typeof claims?.sub === "string" ? claims.sub : null;
  // The caller's own MANAGE_USERS grant — the SHARED role held GLOBAL — can't be
  // self-revoked: the backend refuses it, since regranting it also needs
  // MANAGE_USERS. Drop the delete affordance and say who to ask instead.
  const isOwnConsoleGrant = (g: Grant): boolean =>
    !!callerSub && user?.uuid === callerSub && g.module === "SHARED" && g.scopeType === "GLOBAL";
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingRevoke, setPendingRevoke] = useState<Grant | null>(null);
  const [revoking, setRevoking] = useState(false);
  const [revokeError, setRevokeError] = useState<string | null>(null);

  // External Auditor Admin: the managed-auditor set of a user who already
  // holds the admin role, edited in place and saved with a PUT that replaces
  // the whole set.
  const isAuditorAdmin = !!user?.grants.some((g) => g.roleName === EXTERNAL_AUDITOR_ADMIN_ROLE);
  const [managedIds, setManagedIds] = useState<number[]>([]);
  const [savedManagedIds, setSavedManagedIds] = useState<number[]>([]);
  const [candidates, setCandidates] = useState<AdminUser[]>([]);
  const [managedLoading, setManagedLoading] = useState(false);
  // True only once the current user's set loaded; editing and saving stay off
  // until then, since a save replaces the whole stored set.
  const [managedLoaded, setManagedLoaded] = useState(false);
  const [managedSaving, setManagedSaving] = useState(false);
  const [managedError, setManagedError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !user || !isAuditorAdmin) return;
    let cancelled = false;
    // Drop whatever the previous user (or a failed load) left behind, so the
    // picker can never show, or save, another admin's set.
    setManagedIds([]);
    setSavedManagedIds([]);
    setCandidates([]);
    setManagedLoaded(false);
    setManagedLoading(true);
    setManagedError(null);
    Promise.all([fetchManagedAuditors(authFetch, user.id), fetchAdminUsers(authFetch)])
      .then(([current, users]) => {
        if (cancelled) return;
        const ids = current.map((a) => a.id);
        setManagedIds(ids);
        setSavedManagedIds(ids);
        setCandidates(auditorCandidates(users, user.id));
        setManagedLoaded(true);
      })
      .catch((e) => {
        if (!cancelled) setManagedError(e instanceof Error ? e.message : "Failed to load managed auditors");
      })
      .finally(() => {
        if (!cancelled) setManagedLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, user?.id, isAuditorAdmin]);

  const managedDirty =
    managedIds.length !== savedManagedIds.length || managedIds.some((id) => !savedManagedIds.includes(id));

  const saveManaged = async () => {
    if (!user) return;
    setManagedSaving(true);
    setManagedError(null);
    try {
      const saved = await setManagedAuditors(authFetch, user.id, managedIds);
      const ids = saved.map((a) => a.id);
      setManagedIds(ids);
      setSavedManagedIds(ids);
    } catch (e) {
      setManagedError(e instanceof Error ? e.message : "Failed to save managed auditors");
    } finally {
      setManagedSaving(false);
    }
  };

  // Dialog stays mounted while closed; drop any pending revoke so reopening
  // doesn't flash a stale confirmation.
  useEffect(() => {
    if (!open) {
      setPendingRevoke(null);
      setRevokeError(null);
    }
  }, [open]);

  const handleAdd = async (grant: PendingGrant) => {
    if (!user) return;
    setError(null);
    setBusy(true);
    try {
      await createGrant(authFetch, user.id, grant);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to add grant");
    } finally {
      setBusy(false);
    }
  };

  const confirmRevoke = async () => {
    if (!user || !pendingRevoke) return;
    setRevoking(true);
    setRevokeError(null);
    try {
      await revokeGrant(authFetch, user.id, pendingRevoke.id);
      setPendingRevoke(null);
      onChanged();
    } catch (e) {
      setRevokeError(e instanceof Error ? e.message : "Failed to revoke grant");
    } finally {
      setRevoking(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth PaperProps={{ sx: dialogPaperSx }}>
      <DialogTitle sx={{ pb: 1.5 }}>
        <Stack direction="row" spacing={1} alignItems="center">
          <Typography variant="h6" component="span" fontWeight={700} lineHeight={1.3} sx={{ flex: 1, minWidth: 0 }}>
            Manage Grants
          </Typography>
          <IconButton size="small" onClick={onClose} aria-label="Close" sx={{ mr: -0.5 }}>
            <X size={16} />
          </IconButton>
        </Stack>
      </DialogTitle>
      <Divider />

      <DialogContent sx={{ pt: "20px !important" }}>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
            {error}
          </Alert>
        )}

        {user && (
          <Paper
            variant="outlined"
            sx={{ display: "flex", alignItems: "center", gap: 1.5, borderRadius: 1.5, p: 1.5, bgcolor: "action.hover" }}
          >
            <Avatar sx={{ width: 36, height: 36, fontSize: 13, flexShrink: 0 }}>
              {initials(user.displayName || user.email || "?")}
            </Avatar>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2" fontWeight={700} noWrap>
                {user.displayName || user.email || user.uuid}
              </Typography>
              {user.email && (
                <Typography variant="caption" color="text.secondary" noWrap sx={{ display: "block" }}>
                  {user.email}
                </Typography>
              )}
            </Box>
          </Paper>
        )}

        <Stack direction="row" alignItems="center" spacing={1} sx={{ mt: 2.5, mb: 1.25 }}>
          <Typography variant="body2" fontWeight={700}>
            Current grants
          </Typography>
          {!!user?.grants.length && <Chip size="small" label={user.grants.length} />}
        </Stack>

        {!user?.grants.length ? (
          <Box
            sx={{
              border: "1px dashed",
              borderColor: "divider",
              borderRadius: 1.5,
              px: 2,
              py: 2.25,
              textAlign: "center",
            }}
          >
            <Typography variant="body2" color="text.secondary">
              No grants yet
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Pick a role and scope below, then select Add.
            </Typography>
          </Box>
        ) : (
          <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
            {user.grants.map((g) => {
              const locked = isOwnConsoleGrant(g);
              const chip = (
                <Chip
                  size="small"
                  variant="outlined"
                  color={g.module === "SHARED" ? "default" : "primary"}
                  label={`${g.roleName} @ ${g.scopeType === "GLOBAL" ? "Global (ALL)" : g.scopeName || g.scopeType}`}
                  disabled={busy}
                  onDelete={locked ? undefined : () => { setRevokeError(null); setPendingRevoke(g); }}
                />
              );
              return locked ? (
                <Tooltip key={g.id} title="Ask another platform administrator to remove this role for you.">
                  <span>{chip}</span>
                </Tooltip>
              ) : (
                <span key={g.id}>{chip}</span>
              );
            })}
          </Stack>
        )}

        {isAuditorAdmin && (
          <>
            <Divider sx={{ mt: 2.5, mb: 1.5 }} />
            <Typography variant="body2" fontWeight={700}>
              Managed auditors
            </Typography>
            {managedError && (
              <Alert severity="error" sx={{ mt: 1 }} onClose={() => setManagedError(null)}>
                {managedError}
              </Alert>
            )}
            <ManagedAuditorsPicker
              candidates={candidates}
              loading={managedLoading}
              value={managedIds}
              onChange={setManagedIds}
              disabled={!managedLoaded || managedLoading || managedSaving}
            />
            <Box sx={{ display: "flex", justifyContent: "flex-end", mt: 1 }}>
              <Button
                variant="contained"
                size="small"
                onClick={saveManaged}
                disabled={!managedLoaded || !managedDirty || managedLoading || managedSaving}
              >
                {managedSaving ? "Saving…" : "Save managed auditors"}
              </Button>
            </Box>
          </>
        )}

        <Divider sx={{ mt: 2.5, mb: 1.5 }} />
        <Typography variant="body2" fontWeight={700} sx={{ mb: 0.5 }}>
          Add a grant
        </Typography>
        <GrantPicker roles={roles} onAdd={handleAdd} userType={user?.userType} targetUser={user ?? undefined} />
      </DialogContent>

      <Divider />
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>

      <Dialog
        open={open && !!pendingRevoke}
        onClose={() => (revoking ? undefined : setPendingRevoke(null))}
        maxWidth="xs"
        fullWidth
        PaperProps={{ sx: dialogPaperSx }}
      >
        <DialogTitle>Revoke grant?</DialogTitle>
        <DialogContent>
          {revokeError && (
            <Alert severity="error" sx={{ mb: 2 }} onClose={() => setRevokeError(null)}>
              {revokeError}
            </Alert>
          )}
          <Typography variant="body2">
            Revoke {pendingRevoke?.roleName} @{" "}
            {pendingRevoke?.scopeType === "GLOBAL" ? "Global (ALL)" : pendingRevoke?.scopeName || pendingRevoke?.scopeType}{" "}
            from {user?.displayName || user?.email || user?.uuid}?
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPendingRevoke(null)} disabled={revoking}>
            Cancel
          </Button>
          <Button variant="contained" disabled={revoking} onClick={confirmRevoke}>
            {revoking ? "Revoking…" : "Revoke"}
          </Button>
        </DialogActions>
      </Dialog>
    </Dialog>
  );
}

function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .map((s) => s[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
