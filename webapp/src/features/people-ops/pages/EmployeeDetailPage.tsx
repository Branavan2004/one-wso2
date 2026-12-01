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
import { Alert, Box, Button, Tooltip } from "@wso2/oxygen-ui";
import { ArrowLeftIcon } from "@wso2/oxygen-ui-icons-react";
import { useLocation, useNavigate, useParams } from "react-router";
import { useMeProfile, useMePersonalInfo } from "@features/my/api/useMeProfile";
import ProfileHero from "@features/my/components/ProfileHero";
import PersonalInfo from "@features/my/components/PersonalInfo";
import EmergencyContacts from "@features/my/components/EmergencyContacts";
import CollapsibleSection from "@features/my/components/CollapsibleSection";
import EmployeeHistory from "@features/my/history/EmployeeHistory";
import FieldHistory from "@features/my/history/FieldHistory";
import { useEmployeeHistory } from "@features/my/api/useEmployeeHistory";
import type { FieldHistoryRenderer } from "@features/my/components/fieldHistory";
import { describeError } from "@api/errors";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import PeopleOpsShell from "../components/PeopleOpsShell";
import { usePeopleOpsGate } from "../api/usePeopleOpsGate";
import { useUserInfo } from "@api/useUserInfo";
import PendingChangesBanner from "../components/PendingChangesBanner";
import ResignEmployeeDialog from "../employees/ResignEmployeeDialog";
import EditableResignationDetails from "../employees/EditableResignationDetails";
import EditableGeneralInfo from "../employees/EditableGeneralInfo";
import { OPEN_SECTION_EDITING } from "../employees/sectionLock";
import SectionHeader from "../components/SectionHeader";
import { ALL_EMPLOYEES_PATH, EMPLOYEES_EYEBROW } from "../reports/reportRoutes";

// One employee's full record, reached by clicking a row in a report.
//
// This is the same reuse people-app makes: its EmployeeDetail is a one-liner
// that renders the Me profile view with an employee id and `readOnly`. So this
// composes the same profile cards rather than duplicating them — header,
// General information, Resignation details, Personal information, Emergency
// contacts and History, in the People App's order.
//
// Editing follows the People App's roles, never on your own record: admin
// changes every section (General information now or on a later date), and
// Resignation records a departure (Resign) or corrects one. Employee View only
// reads. One section is edited at a time.
//
// ConnectedServices is deliberately NOT here, unlike on the Me page. It reads
// the signed-in user from useUserInfo internally, so it would render the
// viewer's own vehicles and promotions beside a colleague's profile. Its
// vehicles card could not work here anyway: GET /employees/{email}/vehicles is
// self-only server-side, with no admin bypass.
export default function EmployeeDetailPage() {
  const { employeeId } = useParams<{ employeeId: string }>();
  // Held until the access check has actually passed — admin, Employee View or
  // Resignation, the people-app roles that may read any employee's record
  // (canReadAnyEmployee in its backend). PeopleOpsShell gates its
  // CHILDREN, so a fetch started here would already have completed by the
  // time the shell decided to hide the page — a guard in appearance only.
  // The backend permits a lead to read their own subordinate, so a lead
  // reaching this URL got a 200 and a cached record for a page they were not
  // allowed to see. Nothing they could not read on My Team, but the request
  // should not have been made.
  const gate = usePeopleOpsGate();
  // `Boolean(employeeId)` as well as the gate: both hooks fall back to the
  // viewer's own employee id when none is passed, so an empty :employeeId would
  // fetch and cache the viewer's own record behind a page that says no employee
  // was specified.
  const wanted = gate.canReadAnyEmployee && Boolean(employeeId);
  const viewer = useUserInfo();
  const isSelf = Boolean(employeeId) && viewer.data?.employeeId === employeeId;

  // Each field's history icon, as in the People App — on anyone's record but
  // your own. They read the history fetched once, with the page, which the
  // History section below shares; "View full history" opens that section.
  const showFieldHistory = wanted && !isSelf;
  const history = useEmployeeHistory(showFieldHistory ? employeeId : undefined);
  const [historyOpenRequest, setHistoryOpenRequest] = useState(0);
  const fieldHistory: FieldHistoryRenderer | undefined = showFieldHistory
    ? (field, label) => (
        <FieldHistory
          events={history.data?.events ?? []}
          field={field}
          label={label}
          onViewAll={() => setHistoryOpenRequest((n) => n + 1)}
        />
      )
    : undefined;
  const { data, isLoading, isError, error } = useMeProfile(employeeId, wanted);
  const navigate = useNavigate();
  const location = useLocation();

  const employee = data?.employee;
  // Personal details are their own request, made once Personal information or
  // Emergency contacts is opened — collapsed, as the People App has them, so a
  // look at someone's job record doesn't also fetch their NIC and address.
  const [wantsPersonal, setWantsPersonal] = useState(false);
  const personal = useMePersonalInfo(employeeId, wanted && wantsPersonal);
  const personalInfo = personal.data;
  const openPersonal = () => setWantsPersonal(true);

  // The People App's Resign: admin and Resignation (the backend's PATCH
  // /resignation), for an active employee only — a leaver's departure is
  // changed in Resignation details — and never on your own record.
  const canResign = gate.canRecordResignation && employee?.employeeStatus === "Active" && !isSelf;
  const [resignOpen, setResignOpen] = useState(false);

  const canEditPersonal = gate.isAdmin && !isSelf;

  // One section at a time, as in the People App: two open editors could each
  // save over the record the other read.
  const [editingSection, setEditingSection] = useState<string | null>(null);
  const sectionLock = (section: string) => ({
    locked: editingSection !== null && editingSection !== section,
    onEditingChange: (editing: boolean) => setEditingSection(editing ? section : null),
  });

  // The employee list and both reports link here, so a fixed path would send
  // someone back to the wrong one — and either way, a fresh link
  // loses the search and filters they had set. Going back through history
  // returns them to the exact list they left.
  //
  // `location.key` is "default" only on a first entry with no history to pop
  // (a pasted URL, a new tab). There, fall back to the employee list, which
  // is where a record sits.
  const cameFromAList = location.key !== "default";
  const goBack = () =>
    cameFromAList ? navigate(-1) : navigate(ALL_EMPLOYEES_PATH);

  return (
    <PeopleOpsShell
      eyebrow={EMPLOYEES_EYEBROW}
      access="readAnyEmployee"
      title={employee ? `${employee.firstName} ${employee.lastName}` : "Employee"}
      // "Loading…" only while something is loading: a refused or failed
      // request left it up for good.
      subtitle={employee?.workEmail ?? (isLoading ? "Loading employee record…" : undefined)}
    >
      <Box sx={{ mb: 2, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
        <Button size="small" onClick={goBack} startIcon={<ArrowLeftIcon size={16} />}>
          {cameFromAList ? "Back" : "Back to all employees"}
        </Button>
        {canResign && (
          // Held back while a section is edited: its editor keeps the record as
          // it was, and saving it after a resignation would undo the
          // resignation (the status back to Active).
          <Tooltip title={editingSection !== null ? OPEN_SECTION_EDITING : ""}>
            <span>
              <Button
                size="small"
                variant="outlined"
                color="error"
                disabled={editingSection !== null}
                onClick={() => setResignOpen(true)}
              >
                Resign
              </Button>
            </span>
          </Tooltip>
        )}
      </Box>

      {canResign && employeeId && employee && (
        <ResignEmployeeDialog
          open={resignOpen}
          employeeId={employeeId}
          employeeName={`${employee.firstName} ${employee.lastName}`}
          onClose={() => setResignOpen(false)}
        />
      )}

      {/* A missing :employeeId means the route matched with an empty param —
          say so rather than firing a request for undefined. */}
      {!employeeId && <Alert severity="warning">No employee was specified.</Alert>}

      {isError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          Couldn't load this employee. {describeError(error)}
        </Alert>
      )}

      {employeeId && !isError && (
        <>
          {/* userInfo is intentionally omitted: ProfileHero falls back to it
              for name/avatar, which would paint the VIEWER's identity over a
              colleague's record whenever the employee fetch is still in
              flight or came back empty. */}
          {/* Employee View and Resignation can read the record but not the
              QR code — the People App showed them a button that failed. */}
          <ProfileHero employee={employee} isLoading={isLoading} showQr={isSelf || gate.canViewAnyQr} />

          {/* Not on your own record, as in the People App; cancelling is the
              same permission as editing — admin. */}
          {!isSelf && (
            <PendingChangesBanner employeeId={employeeId} canCancel={gate.isAdmin} enabled={wanted} />
          )}

          {/* Admin edits it in place, as in the People App — now or on a
              later date — but not on their own record. */}
          <SectionHeader>General information</SectionHeader>
          <EditableGeneralInfo
            employee={employee}
            isLoading={isLoading}
            employeeId={employeeId}
            canEdit={gate.isAdmin && !isSelf}
            fieldHistory={fieldHistory}
            {...sectionLock("general")}
          />

          {/* Renders nothing unless the employee is leaving or has left.
              Admin and Resignation correct it in place, as in the People App
              — not on their own record. */}
          <EditableResignationDetails
            employee={employee}
            employeeId={employeeId}
            canEdit={gate.canRecordResignation && !isSelf}
            asAdmin={gate.isAdmin}
            fieldHistory={fieldHistory}
            {...sectionLock("resignation")}
          />

          {/* Its own request, so its own failure. Without the notice a failed
              fetch reads as an employee with no personal details on file. */}
          <CollapsibleSection
            title="Personal information"
            onOpen={openPersonal}
            holdOpen={editingSection === "personal"}
          >
            {personal.isError ? (
              <ErrorNotice error={personal.error} onRetry={() => personal.refetch()} retrying={personal.isFetching}>
                Couldn&apos;t load this employee&apos;s personal information.
              </ErrorNotice>
            ) : (
              // Admin changes these as the People App lets them — identity
              // fields included — but not on their own record.
              <PersonalInfo
                personalInfo={personalInfo}
                employeeId={employeeId}
                isLoading={personal.isPending}
                viewOnly={!canEditPersonal}
                canEditIdentity={canEditPersonal}
                fieldHistory={fieldHistory}
                {...sectionLock("personal")}
              />
            )}
          </CollapsibleSection>

          <CollapsibleSection
            title="Emergency contacts"
            onOpen={openPersonal}
            holdOpen={editingSection === "contacts"}
          >
            {personal.isError ? (
              <ErrorNotice error={personal.error} onRetry={() => personal.refetch()} retrying={personal.isFetching}>
                Couldn&apos;t load this employee&apos;s emergency contacts.
              </ErrorNotice>
            ) : (
              <EmergencyContacts
                contacts={personalInfo?.emergencyContacts ?? undefined}
                employeeId={employeeId}
                isLoading={personal.isPending}
                viewOnly={!canEditPersonal}
                listChanges
                {...sectionLock("contacts")}
              />
            )}
          </CollapsibleSection>

          {/* The whole timeline, who-did-what included: these roles get the
              backend's full projection. Mounted only once opened. */}
          <CollapsibleSection title="History" openRequest={historyOpenRequest}>
            <EmployeeHistory employeeId={employeeId} />
          </CollapsibleSection>
        </>
      )}
    </PeopleOpsShell>
  );
}
