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

// Master Data → Leadership Attributes, the People App's screen: the
// attributes an employee can hold (Leadership Group, Senior Leadership …),
// how many hold each, and adding, renaming and retiring them. Admin only.

import { useState } from "react";
import {
  Box,
  Button,
  Chip,
  IconButton,
  InputAdornment,
  MenuItem,
  Select,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@wso2/oxygen-ui";
import { InboxIcon, PencilIcon, PlusIcon, SearchIcon, XIcon } from "@wso2/oxygen-ui-icons-react";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { useNotifications } from "@context/notifications/NotificationsContext";
import PeopleOpsShell from "../components/PeopleOpsShell";
import { MASTER_DATA_EYEBROW } from "../reports/reportRoutes";
import { useAllLeadershipAttributes, useSaveLeadershipAttribute } from "../api/useMasterDataLists";
import NameStatusDialog from "../masterdata/NameStatusDialog";
import {
  ATTRIBUTE_NAME_MAX_LENGTH,
  attributeNameProblem,
  attributePatch,
  retireBlocked,
  visibleAttributes,
  type AttributeStatusFilter,
  type LeadershipAttribute,
} from "../masterdata/leadershipAttributes";

export default function LeadershipAttributesPage() {
  return (
    <PeopleOpsShell
      eyebrow={MASTER_DATA_EYEBROW}
      title="Leadership Attributes"
      subtitle="The leadership attributes an employee can hold, and how many hold each. Retire one once nobody holds it."
    >
      <LeadershipAttributes />
    </PeopleOpsShell>
  );
}

function LeadershipAttributes() {
  const attributes = useAllLeadershipAttributes();
  const save = useSaveLeadershipAttribute();
  const { showSuccess } = useNotifications();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<AttributeStatusFilter>("all");
  // null: closed; "new": adding; otherwise the one being changed.
  const [dialog, setDialog] = useState<LeadershipAttribute | "new" | null>(null);

  const all = attributes.data ?? [];
  const rows = visibleAttributes(all, search, status);
  const editing = dialog && dialog !== "new" ? dialog : null;

  return (
    <Box sx={{ maxWidth: 720 }}>
      <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 1.5, mb: 1.5 }}>
        <TextField
          size="small"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search leadership attributes"
          sx={{ flex: "1 1 240px", maxWidth: 340 }}
          slotProps={{
            htmlInput: { "aria-label": "Search leadership attributes" },
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon size={16} />
                </InputAdornment>
              ),
              endAdornment: search ? (
                <InputAdornment position="end">
                  <IconButton size="small" aria-label="Clear search" onClick={() => setSearch("")}>
                    <XIcon size={14} />
                  </IconButton>
                </InputAdornment>
              ) : null,
            },
          }}
        />
        <Select
          size="small"
          value={status}
          onChange={(e) => setStatus(e.target.value as AttributeStatusFilter)}
          aria-label="Filter by status"
          sx={{ minWidth: 130 }}
        >
          <MenuItem value="all">All</MenuItem>
          <MenuItem value="active">Active</MenuItem>
          <MenuItem value="retired">Retired</MenuItem>
        </Select>
        <Box sx={{ flex: 1 }} />
        <Button variant="contained" startIcon={<PlusIcon size={16} />} onClick={() => setDialog("new")}>
          Add leadership attribute
        </Button>
      </Box>

      {attributes.isError && (
        <ErrorNotice error={attributes.error} onRetry={() => void attributes.refetch()} sx={{ mb: 1.5 }}>
          Couldn&apos;t load the leadership attributes.
        </ErrorNotice>
      )}

      <TableContainer sx={{ border: 1, borderColor: "divider", borderRadius: 1 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell sx={{ fontWeight: 700 }}>Name</TableCell>
              <TableCell sx={{ fontWeight: 700, width: 160 }} align="right">
                <Tooltip title="Active and Marked-leaver employees holding it">
                  <span>Current holders</span>
                </Tooltip>
              </TableCell>
              <TableCell sx={{ fontWeight: 700, width: 110 }} align="center">
                Status
              </TableCell>
              <TableCell sx={{ width: 60 }} />
            </TableRow>
          </TableHead>
          <TableBody>
            {attributes.isPending ? (
              Array.from({ length: 3 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={4}>
                    <Skeleton variant="text" width="60%" />
                  </TableCell>
                </TableRow>
              ))
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} sx={{ borderBottom: 0 }}>
                  <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1, py: 5, color: "text.disabled" }}>
                    <InboxIcon size={32} />
                    <Typography variant="body2">
                      {all.length ? "No leadership attributes match." : "No leadership attributes yet."}
                    </Typography>
                  </Box>
                </TableCell>
              </TableRow>
            ) : (
              rows.map((a) => (
                <TableRow key={a.id} hover>
                  <TableCell
                    sx={{
                      fontWeight: 500,
                      // Retired ones read as such at a glance, as in the People App.
                      color: a.isActive ? "text.primary" : "text.disabled",
                      textDecoration: a.isActive ? "none" : "line-through",
                    }}
                  >
                    {a.name}
                  </TableCell>
                  <TableCell align="right" sx={{ fontVariantNumeric: "tabular-nums" }}>
                    {a.holderCount}
                  </TableCell>
                  <TableCell align="center">
                    <Chip
                      label={a.isActive ? "Active" : "Retired"}
                      size="small"
                      variant="outlined"
                      color={a.isActive ? "success" : "default"}
                      sx={{ fontWeight: 600 }}
                    />
                  </TableCell>
                  <TableCell align="center">
                    <Tooltip title={`Edit ${a.name}`}>
                      <IconButton size="small" aria-label={`Edit ${a.name}`} onClick={() => setDialog(a)}>
                        <PencilIcon size={15} />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {dialog && (
        <NameStatusDialog
          title={editing ? `Edit leadership attribute: ${editing.name}` : "Add leadership attribute"}
          nameLabel="Leadership attribute name"
          nameMaxLength={ATTRIBUTE_NAME_MAX_LENGTH}
          initialName={editing?.name ?? ""}
          initialActive={editing?.isActive}
          offLabel="Retired"
          nameProblem={(name) => attributeNameProblem(name, all, editing?.id)}
          blockedReason={(activeNow) => retireBlocked(editing, activeNow)}
          renameHint="Renaming updates it on every holder's profile, the reports and the CSV column."
          onSave={async (name, isActive) => {
            if (editing) {
              await save.mutateAsync({ id: editing.id, body: attributePatch(editing, name, isActive) });
              showSuccess("Leadership attribute updated");
            } else {
              await save.mutateAsync({ body: { name } });
              showSuccess("Leadership attribute created");
            }
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </Box>
  );
}
