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
import { Link as RouterLink, useParams, useSearchParams } from "react-router";
import { Box, Button, Chip, CircularProgress, Link, Typography } from "@wso2/oxygen-ui";
import { ArrowLeft, ExternalLink, Mail, WandSparkles } from "@wso2/oxygen-ui-icons-react";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import RoutedTabs from "@components/routed-tabs/RoutedTabs";
import { salesforceRecordUrl } from "@config/apiConfig";
import { HttpError } from "@api/http";
import type { IsacLeadDetail } from "../api/isacTypes";
import { useIsacLead } from "../api/useIsac";
import IsacShell from "../components/IsacShell";
import { isacErrorMessage } from "../lib/isacError";
import { formatDate, formatLocation, httpUrl, leadName } from "../lib/leadFormat";
import EnrichLeadDialog from "./EnrichLeadDialog";
import LeadHistory from "./LeadHistory";
import LeadOverview from "./LeadOverview";
import LeadSalesforceSync from "./LeadSalesforceSync";
import { LEADS_PATH, backToLeads } from "./leadFilters";
import { stageMeta } from "./leadStages";

const TABS = [
  { segment: "", label: "Overview" },
  { segment: "history", label: "History" },
] as const;

export default function IsacLeadDetailPage({ tab }: { tab: "overview" | "history" }) {
  return (
    <IsacShell title="Lead" hideHeader>
      <LeadDetail tab={tab} />
    </IsacShell>
  );
}

function LeadDetail({ tab }: { tab: "overview" | "history" }) {
  const rawId = useParams().leadId ?? "";
  const validId = /^[1-9]\d*$/.test(rawId);
  const leadId = validId ? Number(rawId) : NaN;
  const lead = useIsacLead(leadId);
  const [enriching, setEnriching] = useState(false);
  const [search] = useSearchParams();

  // Back to the list the lead was opened from, with its filters (?back=).
  const back = (
    <Button
      component={RouterLink}
      to={backToLeads(search.get("back"))}
      size="small"
      startIcon={<ArrowLeft size={16} />}
      sx={{ mb: 1 }}
    >
      Leads
    </Button>
  );

  // Checked before "pending": the lead query never runs for an id that isn't a
  // positive whole number, so it would stay pending, and spin, forever.
  if (!validId) {
    return (
      <Box>
        {back}
        <Typography variant="body2">This lead doesn't exist in ISAC.</Typography>
      </Box>
    );
  }
  if (lead.isPending) return <CircularProgress size={22} />;
  if (lead.isError) {
    const notFound = lead.error instanceof HttpError && lead.error.status === 404;
    return (
      <Box>
        {back}
        {notFound ? (
          <Typography variant="body2">This lead doesn't exist in ISAC.</Typography>
        ) : (
          <ErrorNotice onRetry={() => void lead.refetch()}>
            Couldn't load the lead. {isacErrorMessage(lead.error)}
          </ErrorNotice>
        )}
      </Box>
    );
  }

  const data = lead.data;
  const basePath = `${LEADS_PATH}/${data.id}`;
  return (
    <Box>
      {back}
      <Header lead={data} onEnrich={() => setEnriching(true)} />
      <RoutedTabs basePath={basePath} tabs={TABS} ariaLabel="Lead sections" keepSearchParams={["back"]} />
      {tab === "overview" ? <LeadOverview lead={data} /> : <LeadHistory leadId={data.id} />}
      <EnrichLeadDialog
        leadId={enriching ? data.id : null}
        leadName={leadName(data)}
        onClose={() => setEnriching(false)}
      />
    </Box>
  );
}

function Header({ lead, onEnrich }: { lead: IsacLeadDetail; onEnrich: () => void }) {
  const stage = stageMeta(lead.lead_stage);
  const location = formatLocation(lead.city, lead.state, lead.country);
  const linkedin = httpUrl(lead.linkedin_url);
  const sfUrl = lead.crm_lead_fid
    ? salesforceRecordUrl("Lead", lead.crm_lead_fid)
    : lead.crm_contact_fid
      ? salesforceRecordUrl("Contact", lead.crm_contact_fid)
      : null;
  const optOuts = [
    lead.do_not_email && "Do not email",
    lead.do_not_call && "Do not call",
    lead.opted_out && "Opted out",
  ].filter((o): o is string => Boolean(o));
  const lastActivity = formatDate(lead.last_activity_at);
  const created = formatDate(lead.created_date);

  return (
    <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap", alignItems: "flex-start", mb: 1 }}>
      <Box sx={{ flex: "1 1 320px", minWidth: 0 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
          <Typography component="h2" variant="h5">
            {leadName(lead)}
          </Typography>
          {lead.lead_stage && <Chip size="small" variant="outlined" color={stage.color} label={stage.label} />}
          {lead.enrichment_status === "enriched" && (
            <Chip size="small" variant="outlined" color="success" label="Enriched" />
          )}
        </Box>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap", mt: 0.5 }}>
          {lead.email && (
            <Link href={`mailto:${lead.email}`} variant="body2" underline="hover" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}>
              <Mail size={14} />
              {lead.email}
            </Link>
          )}
          {location && (
            <Typography variant="body2" color="text.secondary">
              {location}
            </Typography>
          )}
          {linkedin && (
            <Link href={linkedin} target="_blank" rel="noopener noreferrer" variant="body2" underline="hover">
              LinkedIn
            </Link>
          )}
        </Box>
        <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap", mt: 1 }}>
          {lead.lead_type && <Chip size="small" label={lead.lead_type} />}
          {lead.grade && <Chip size="small" label={`Grade ${lead.grade}`} />}
          {lead.source && <Chip size="small" label={lead.source} />}
          {optOuts.map((o) => (
            <Chip key={o} size="small" color="warning" variant="outlined" label={o} />
          ))}
        </Box>
      </Box>
      <Box sx={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 0.5 }}>
        <Box sx={{ display: "flex", gap: 1, alignItems: "flex-start", flexWrap: "wrap", justifyContent: "flex-end" }}>
          {sfUrl && (
            <Button
              size="small"
              variant="outlined"
              href={sfUrl}
              target="_blank"
              rel="noopener noreferrer"
              startIcon={<ExternalLink size={16} />}
            >
              Open in Salesforce
            </Button>
          )}
          <LeadSalesforceSync key={lead.id} leadId={lead.id} />
          <Button size="small" variant="contained" startIcon={<WandSparkles size={16} />} onClick={onEnrich}>
            Enrich lead
          </Button>
        </Box>
        {(lastActivity || created) && (
          <Typography variant="caption" color="text.secondary">
            {lastActivity ? `Last activity: ${lastActivity}` : `Created: ${created}`}
          </Typography>
        )}
      </Box>
    </Box>
  );
}
