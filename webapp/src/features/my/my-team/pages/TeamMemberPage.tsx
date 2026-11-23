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
import { Box, Button } from "@wso2/oxygen-ui";
import { ArrowLeftIcon } from "@wso2/oxygen-ui-icons-react";
import { Link as RouterLink, useParams } from "react-router";
import { HttpError } from "@api/http";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import SectionHeader from "../../../people-ops/components/SectionHeader";
import { usePeopleOpsGate } from "../../../people-ops/api/usePeopleOpsGate";
import PendingChangesBanner from "../../../people-ops/components/PendingChangesBanner";
import { useUserInfo } from "@api/useUserInfo";
import ProfileHero from "../../components/ProfileHero";
import GeneralInfo from "../../components/GeneralInfo";
import ResignationDetails from "../../components/ResignationDetails";
import PersonalInfo from "../../components/PersonalInfo";
import EmergencyContacts from "../../components/EmergencyContacts";
import CollapsibleSection from "../../components/CollapsibleSection";
import EmployeeHistory from "../../history/EmployeeHistory";
import FieldHistory from "../../history/FieldHistory";
import { useEmployeeHistory } from "../../api/useEmployeeHistory";
import type { FieldHistoryRenderer } from "../../components/fieldHistory";
import { useMePersonalInfo } from "../../api/useMeProfile";
import { useTeamMember, useTeamMemberReportingLine } from "../api/useTeamSearch";
import ReportingLineNote from "../components/ReportingLineNote";

// One team member's record, read-only — people-app's own profile view, which
// is what its team-member page is: the Me component given an employee id and
// `readOnly`. So this composes the Me page's cards rather than a thinner page
// of its own: the header with the QR code, General information, resignation
// details, and History.
//
// There is no client-side lead check on the record: the server's rule is more
// specific than ours — admin, yourself, or someone in your own subtree — so we
// ask and then handle its answer. The QR code and History are served to a lead
// for their current reports by the same rule.
//
// Personal information and emergency contacts are a different matter. The
// backend serves them only to admin, Employee View and Resignation
// (canReadAnyEmployee), never to a lead as such, so people-app shows them only
// to a lead who also holds one of those roles, or who is looking at their own
// record — and so does this page. For everyone else the sections are not
// rendered and the request is never made; otherwise it waits until a section
// is opened.
export default function TeamMemberPage() {
  const { employeeId } = useParams<{ employeeId: string }>();
  // Keyed by the member, so moving to another one — the reporting-line note
  // links to a colleague's page — starts from closed sections. Otherwise a
  // section opened for one person would open, and fetch, for the next.
  return <TeamMemberRecord key={employeeId} employeeId={employeeId} />;
}

function TeamMemberRecord({ employeeId }: { employeeId: string | undefined }) {
  const member = useTeamMember(employeeId);
  // Fetched alongside the record, never instead of it: a failure here leaves
  // the note out and nothing else.
  const reportingLine = useTeamMemberReportingLine(employeeId);

  const gate = usePeopleOpsGate();
  // A lead can sit in their own chain, so their own row opens here. That's
  // their own record, which the backend serves them — the People App treats
  // it as the self view and shows it, and so does this page.
  const viewer = useUserInfo();
  const isSelf = Boolean(employeeId) && viewer.data?.employeeId === employeeId;
  const canSeePersonal = gate.canReadAnyEmployee || isSelf;

  // Each field's history icon, as the People App gives a lead for a report —
  // not on their own record. Read from the history fetched once with the page
  // (the History section shares it); "View full history" opens that section.
  const showFieldHistory = Boolean(employeeId) && !isSelf;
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
  const [wantsPersonal, setWantsPersonal] = useState(false);
  const personal = useMePersonalInfo(
    employeeId,
    canSeePersonal && wantsPersonal && Boolean(employeeId),
  );
  const openPersonal = () => setWantsPersonal(true);

  const back = (
    <Button
      component={RouterLink}
      to="/me/my-team"
      size="small"
      startIcon={<ArrowLeftIcon size={16} />}
      sx={{ textTransform: "none", alignSelf: "flex-start", mb: 1 }}
    >
      My Team
    </Button>
  );

  if (member.isError) {
    const status = member.error instanceof HttpError ? member.error.status : undefined;
    return (
      <Box>
        {back}
        <ErrorNotice
          severity={status === 403 || status === 404 ? "info" : "error"}
          error={status === 403 || status === 404 ? undefined : member.error}
          onRetry={status === 403 || status === 404 ? undefined : () => member.refetch()}
        >
          {status === 403
            ? "You don't have access to this employee's record."
            : status === 404
              ? "That employee doesn't exist."
              : "Couldn't load this employee."}
        </ErrorNotice>
      </Box>
    );
  }

  const e = member.data;
  const isLoading = member.isPending;

  return (
    <Box>
      {back}

      {/* userInfo is deliberately not passed: ProfileHero falls back to it for
          the name and photo, which would paint the viewer over their colleague
          while the record is still loading. */}
      <ProfileHero employee={e} isLoading={isLoading} />
      <Box sx={{ mt: -0.75, mb: 1 }}>
        <ReportingLineNote line={reportingLine.data} />
      </Box>

      {/* As in the People App: what's queued for this report, for a lead who
          also holds a People Ops role (the backend refuses a plain lead), and
          never with a cancel — nothing is edited from My Team. */}
      {employeeId && !isSelf && (
        <PendingChangesBanner employeeId={employeeId} canCancel={false} enabled={gate.canReadAnyEmployee} />
      )}

      <SectionHeader>General information</SectionHeader>
      <GeneralInfo employee={e} isLoading={isLoading} fieldHistory={fieldHistory} />

      {/* Renders nothing unless the member is leaving or has left. */}
      <ResignationDetails employee={e} fieldHistory={fieldHistory} />

      {canSeePersonal && (
        <>
          <CollapsibleSection title="Personal information" onOpen={openPersonal}>
            {personal.isError ? (
              <ErrorNotice
                error={personal.error}
                onRetry={() => personal.refetch()}
                retrying={personal.isFetching}
              >
                Couldn&apos;t load this employee&apos;s personal information.
              </ErrorNotice>
            ) : (
              <PersonalInfo personalInfo={personal.data} isLoading={personal.isPending} viewOnly />
            )}
          </CollapsibleSection>

          <CollapsibleSection title="Emergency contacts" onOpen={openPersonal}>
            {personal.isError ? (
              <ErrorNotice
                error={personal.error}
                onRetry={() => personal.refetch()}
                retrying={personal.isFetching}
              >
                Couldn&apos;t load this employee&apos;s emergency contacts.
              </ErrorNotice>
            ) : (
              <EmergencyContacts
                contacts={personal.data?.emergencyContacts ?? undefined}
                isLoading={personal.isPending}
                viewOnly
              />
            )}
          </CollapsibleSection>
        </>
      )}

      {/* Mounted only once opened, so the timeline is fetched on demand.
          Personal-info changes follow the Personal information rule above:
          a lead who can't open that section doesn't read it here either. */}
      <CollapsibleSection title="History" openRequest={historyOpenRequest}>
        <EmployeeHistory employeeId={employeeId} showPersonalInfo={canSeePersonal} />
      </CollapsibleSection>
    </Box>
  );
}
