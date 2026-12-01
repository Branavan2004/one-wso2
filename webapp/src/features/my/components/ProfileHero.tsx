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

import { useState, type ReactElement } from "react";
import {
  Avatar,
  Box,
  Chip,
  IconButton,
  Skeleton,
  Tooltip,
  Typography,
} from "@wso2/oxygen-ui";
import {
  BriefcaseIcon,
  Building2Icon,
  IdCardIcon,
  MailIcon,
} from "@wso2/oxygen-ui-icons-react";
import type { Employee, UserInfo } from "../api/types";
import { display, fullName, initialsOf } from "../api/derive";
import { employeeStatusMeta } from "../my-team/util/employeeStatus";
import EmployeeQrDialog from "./EmployeeQrDialog";

// Orange-gradient hero header. Left = large avatar; right of avatar = name
// and the same chip row people-app's profile header carries: status, ID,
// designation, work email, business unit. QR icon top-right opens the
// employee QR dialog (same endpoint people-app uses: GET
// /employees/{id}/qr-code).
//
// ID, designation and email fall back to /user-info so the Me page has them
// before the employee record lands (or without it, when the people backend
// is unreachable). Status and business unit exist only on the record.
export default function ProfileHero({
  userInfo,
  employee,
  isLoading,
  showQr = true,
}: {
  userInfo?: UserInfo;
  employee?: Employee;
  isLoading?: boolean;
  /**
   * Off where the viewer can't have this person's QR code: the backend
   * serves it to admin, Service Desk and QR Export for anyone, and otherwise
   * only to the person and their lead.
   */
  showQr?: boolean;
}) {
  const name = employee
    ? fullName(employee)
    : userInfo
      ? fullName(userInfo)
      : "";
  const initials = employee
    ? initialsOf(employee)
    : userInfo
      ? initialsOf(userInfo)
      : "";
  const thumbnail =
    employee?.employeeThumbnail ?? userInfo?.employeeThumbnail ?? null;
  const designation = employee?.designation ?? userInfo?.designation ?? null;
  const employeeId = employee?.employeeId ?? userInfo?.employeeId;
  const workEmail = employee?.workEmail ?? userInfo?.workEmail;
  const status = employee?.employeeStatus
    ? employeeStatusMeta(employee.employeeStatus)
    : null;

  const chips: { key: string; icon: ReactElement; label: string }[] = [];
  if (employeeId)
    chips.push({
      key: "id",
      icon: <IdCardIcon size={14} />,
      label: `ID: ${employeeId}`,
    });
  if (designation)
    chips.push({
      key: "designation",
      icon: <BriefcaseIcon size={14} />,
      label: designation,
    });
  if (workEmail)
    chips.push({
      key: "email",
      icon: <MailIcon size={14} />,
      label: workEmail,
    });
  if (employee?.businessUnit) {
    chips.push({
      key: "businessUnit",
      icon: <Building2Icon size={14} />,
      label: employee.businessUnit,
    });
  }

  // The QR code encodes the person's house, so people-app greys the button
  // out for someone without one. Only once the record has landed — before
  // that the house is unknown, not missing.
  const noHouse = Boolean(employee) && !employee?.house;
  const qrTooltip = noHouse
    ? "QR code unavailable: no house assigned"
    : "View QR code";

  const [qrOpen, setQrOpen] = useState(false);

  return (
    <Box
      sx={{
        position: "relative",
        bgcolor: "background.paper",
        border: 1,
        borderColor: "divider",
        borderRadius: 1.5,
        p: "20px 22px",
        mb: 1.75,
        display: "flex",
        alignItems: "center",
        gap: 2.25,
        overflow: "hidden",
        // Use the palette CSS var directly, not t.palette.primary.light —
        // under CssVarsProvider the callback resolves that to the light
        // scheme's pastel pink (#FDEDE8) at theme construction, so in
        // dark mode the gradient painted a washed-out sunset over dark
        // paper. Referencing the CSS var lets the gradient adapt to the
        // active color scheme (light-mode = pastel pink, dark-mode =
        // 18%-opacity orange over #141417).
        "&::before": {
          content: '""',
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(120deg, var(--oxygen-palette-primary-light) 0%, transparent 55%)",
          pointerEvents: "none",
        },
      }}
    >
      <Avatar
        src={thumbnail ?? undefined}
        // The photo host refuses a request that carries a Referer.
        imgProps={{ referrerPolicy: "no-referrer" }}
        sx={{
          position: "relative",
          width: 78,
          height: 78,
          fontSize: 28,
          fontWeight: 700,
          background: (t) =>
            `linear-gradient(135deg, ${t.palette.primary.main}, #ff8a5c)`,
          border: "3px solid",
          borderColor: "background.paper",
          boxShadow: "0 4px 14px rgba(241,78,35,.28)",
          flexShrink: 0,
        }}
      >
        {initials || "?"}
      </Avatar>

      <Box sx={{ position: "relative", flex: 1, minWidth: 0 }}>
        {isLoading && !name ? (
          <Skeleton variant="text" width={220} height={32} sx={{ mb: 0.5 }} />
        ) : (
          <Typography variant="h5" sx={{ mb: 0.375 }}>
            {name || display(null)}
          </Typography>
        )}
        {isLoading && !employee ? (
          <Box sx={{ display: "flex", gap: 0.75, mt: 0.75 }}>
            {[70, 110, 150, 120].map((width) => (
              <Skeleton
                key={width}
                variant="rounded"
                width={width}
                height={24}
                sx={{ borderRadius: 3 }}
              />
            ))}
          </Box>
        ) : (
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75, mt: 0.75 }}>
            {status && (
              <Chip
                label={status.label}
                color={status.color}
                size="small"
                variant="outlined"
                sx={{ fontWeight: 600, borderWidth: 1.5 }}
              />
            )}
            {chips.map((chip) => (
              <Chip
                key={chip.key}
                icon={chip.icon}
                label={chip.label}
                size="small"
                variant="outlined"
                // A long work email must shorten with an ellipsis on a phone,
                // not push the QR button off the edge.
                sx={{ maxWidth: "100%" }}
              />
            ))}
          </Box>
        )}
      </Box>

      {showQr && (
        <Tooltip title={qrTooltip} placement="left">
          <span style={{ position: "relative" }}>
            <IconButton
              aria-label="View QR code"
              onClick={() => setQrOpen(true)}
              // Not until the record has loaded: before that, whether there's a
              // house (which the code needs) is unknown, and a click could only
              // fail. The People App shows the button only once it has.
              disabled={!employee || !employeeId || noHouse}
              size="small"
              sx={{
                border: 1,
                borderColor: "divider",
                borderRadius: 1.125,
                backgroundColor: "background.paper",
                width: 36,
                height: 36,
              }}
            >
              <QrIcon />
            </IconButton>
          </span>
        </Tooltip>
      )}

      <EmployeeQrDialog
        open={qrOpen}
        employeeId={employeeId}
        email={workEmail}
        // The signed-in user's own profile is the one place that passes
        // userInfo; everywhere else this is a colleague's record.
        forSelf={Boolean(userInfo)}
        onClose={() => setQrOpen(false)}
      />
    </Box>
  );
}

function QrIcon() {
  return (
    <svg
      width={19}
      height={19}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
    >
      <rect x={3} y={3} width={7} height={7} rx={1} />
      <rect x={14} y={3} width={7} height={7} rx={1} />
      <rect x={3} y={14} width={7} height={7} rx={1} />
      <path d="M14 14h3v3h-3zM20 14h1v1h-1zM14 20h1v1h-1zM17 17h4v4" />
    </svg>
  );
}
