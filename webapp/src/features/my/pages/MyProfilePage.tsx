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

import { Alert, Box, Card, Typography } from "@wso2/oxygen-ui";
import { UserSearchIcon } from "@wso2/oxygen-ui-icons-react";
import { useState } from "react";
import { HttpError } from "@api/http";
import ProfileHero from "../components/ProfileHero";
import GeneralInfo from "../components/GeneralInfo";
import ResignationDetails from "../components/ResignationDetails";
import PersonalInfo from "../components/PersonalInfo";
import EmergencyContacts from "../components/EmergencyContacts";
import ConnectedServices from "../components/ConnectedServices";
import EmployeeHistory from "../history/EmployeeHistory";
import GroupMemberships from "../components/GroupMemberships";
import SectionHeader from "../../people-ops/components/SectionHeader";
import { isPeopleBackendConfigured, useMeProfile, useMePersonalInfo } from "../api/useMeProfile";
import CollapsibleSection from "../components/CollapsibleSection";
import ErrorNotice from "@components/error-notice/ErrorNotice";

// The Me home landing: own profile + the cross-app "More about you"
// aggregation.
export default function MyProfilePage() {
  const backendConfigured = isPeopleBackendConfigured();
  const { data, isLoading, isError, error, refetch, isFetching } = useMeProfile();

  const userInfo = data?.userInfo;
  const employee = data?.employee;
  const firstName = employee?.firstName ?? userInfo?.firstName ?? "";

  // Personal details and emergency contacts come from one request, and it is
  // not made until a reader opens one of the two sections that show them.
  // Either section opening is enough: they read the same payload, so React
  // Query serves the second from the first one's result.
  const [wantsPersonal, setWantsPersonal] = useState(false);
  const personal = useMePersonalInfo(undefined, wantsPersonal);
  const personalInfo = personal.data;

  // A section can't be closed while its card is being edited: closing it would
  // unmount the editor and lose the changes without asking.
  // And one card is edited at a time, as on an employee's record: the other's
  // Edit waits until it's saved or discarded.
  const [editingPersonal, setEditingPersonal] = useState(false);
  const [editingContacts, setEditingContacts] = useState(false);

  // people-app's "Profile Not Found". The backend answers 404 when it has no
  // employee record for the signed-in person — typically a new joiner whose
  // record isn't set up yet. That is not a fault to retry, so they are told
  // what to do instead of being shown an error and an empty page.
  if (isError && error instanceof HttpError && error.status === 404) {
    return <ProfileNotFound />;
  }

  return (
    <Box>
      <Typography variant="h5" sx={{ mb: 2.25 }}>
        Welcome back{firstName ? `, ${firstName}` : ""}
      </Typography>

      {!backendConfigured && (
        <Alert severity="info" sx={{ mb: 2 }}>
          Live profile data isn't loaded because <code>ONE_WSO2_PEOPLE_BACKEND_URL</code> isn't set in{" "}
          <code>public/config.js</code>. Add the people-app backend URL (same value people-app itself uses for{" "}
          <code>REACT_APP_BACKEND_BASE_URL</code>) and reload.
        </Alert>
      )}

      {backendConfigured && isError && (
        <ErrorNotice
          error={error}
          onRetry={() => refetch()}
          retrying={isFetching}
          sx={{ mb: 2 }}
        >
          Couldn&apos;t load your profile.
        </ErrorNotice>
      )}

      <ProfileHero userInfo={userInfo} employee={employee} isLoading={isLoading} />

      <SectionHeader>General information</SectionHeader>
      <GeneralInfo employee={employee} isLoading={isLoading} />

      {/* Renders nothing unless the employee is leaving or has left. */}
      <ResignationDetails employee={employee} />

      <CollapsibleSection
        title="Personal information"
        rememberAs="me-personal"
        onOpen={() => setWantsPersonal(true)}
        holdOpen={editingPersonal}
      >
        {/* The personal request is its own query, so its failure needs its own
            notice — the profile's ErrorNotice above knows nothing about it, and
            without this a failed fetch reads as "no personal information". */}
        {personal.isError ? (
          <ErrorNotice
            error={personal.error}
            onRetry={() => personal.refetch()}
            retrying={personal.isFetching}
          >
            Couldn't load your personal information.
          </ErrorNotice>
        ) : (
          <PersonalInfo
            personalInfo={personalInfo}
            employeeId={userInfo?.employeeId ?? employee?.employeeId}
            isLoading={personal.isPending}
            onEditingChange={setEditingPersonal}
            locked={editingContacts}
          />
        )}
      </CollapsibleSection>

      <CollapsibleSection
        title="Emergency contacts"
        rememberAs="me-emergency"
        onOpen={() => setWantsPersonal(true)}
        holdOpen={editingContacts}
      >
        {personal.isError ? (
          <ErrorNotice
            error={personal.error}
            onRetry={() => personal.refetch()}
            retrying={personal.isFetching}
          >
            Couldn't load your emergency contacts.
          </ErrorNotice>
        ) : (
          <EmergencyContacts
            contacts={personalInfo?.emergencyContacts ?? undefined}
            employeeId={userInfo?.employeeId ?? employee?.employeeId}
            isLoading={personal.isPending}
            onEditingChange={setEditingContacts}
            locked={editingPersonal}
          />
        )}
      </CollapsibleSection>

      {/* Mounted only once opened, so the timeline is fetched on demand — the
          request people-app makes when its History accordion first expands. */}
      <CollapsibleSection title="History" rememberAs="me-history">
        <EmployeeHistory employeeId={userInfo?.employeeId ?? employee?.employeeId} />
      </CollapsibleSection>

      <CollapsibleSection title="Your groups" rememberAs="me-groups">
        <GroupMemberships />
      </CollapsibleSection>

      {/* Main dropped the dead scroll-anchor ids from these headers; the rail
          never targeted them. Only the label changes here. */}
      <SectionHeader>More about you</SectionHeader>
      <ConnectedServices />
    </Box>
  );
}

function ProfileNotFound() {
  return (
    <Card variant="outlined" sx={{ p: { xs: 2.5, sm: 3.5 }, display: "flex", gap: 2.5, alignItems: "flex-start" }}>
      <Box
        sx={{
          flexShrink: 0,
          width: 56,
          height: 56,
          borderRadius: "50%",
          display: "grid",
          placeItems: "center",
          border: 2,
          borderStyle: "dashed",
          borderColor: "primary.main",
          color: "primary.main",
        }}
      >
        <UserSearchIcon size={26} />
      </Box>
      <Box>
        <Typography component="h1" variant="h5" sx={{ mb: 0.75 }}>
          Profile not found
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.7 }}>
          We couldn't find your employee profile yet. Please contact the{" "}
          <Box component="span" sx={{ fontWeight: 600, color: "primary.main" }}>
            People Operations
          </Box>{" "}
          team to set up your profile, then try signing in again.
        </Typography>
      </Box>
    </Card>
  );
}
