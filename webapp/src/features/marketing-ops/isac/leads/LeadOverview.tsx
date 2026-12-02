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

import type { ReactNode } from "react";
import { Box, Chip, Link, Paper, Typography } from "@wso2/oxygen-ui";
import { isacUrl } from "@config/apiConfig";
import type { IsacLeadDetail } from "../api/isacTypes";
import { formatDate, formatLocation, httpUrl } from "../lib/leadFormat";
import { SOURCE_LABEL } from "./historyEvents";
import { STAGE_ORDER, stageMeta, stagePaletteColor } from "./leadStages";

const ENRICHABLE = [
  "first_name", "last_name", "job_title", "seniority", "department", "linkedin_url",
  "phone", "mobile_phone", "city", "state", "country",
] as const;

function profileFill(lead: IsacLeadDetail): number {
  return ENRICHABLE.filter((f) => Boolean(lead[f])).length;
}

export default function LeadOverview({ lead }: { lead: IsacLeadDetail }) {
  const stage = stageMeta(lead.lead_stage);
  const stageIdx = STAGE_ORDER.indexOf(lead.lead_stage as (typeof STAGE_ORDER)[number]);
  const filled = profileFill(lead);
  const linkedin = httpUrl(lead.linkedin_url);
  const website = httpUrl(lead.website);
  const companyUrl = lead.company_id && httpUrl(isacUrl) ? `${isacUrl.replace(/\/+$/, "")}/companies/${lead.company_id}` : null;
  const companyName = lead.company_name || lead.raw_company_name;
  const dnc = (flag: boolean | null) => (flag ? <Chip size="small" color="warning" variant="outlined" label="Do not call" /> : null);

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 1.5 }}>
        <Metric label="Stage" value={lead.lead_stage ? stage.label : null} />
        <Metric label="Lead type" value={lead.lead_type} />
        <Metric label="Grade" value={lead.grade} />
        <Metric label="Rating" value={lead.rating} />
        <Metric label="Seniority" value={lead.seniority} />
        <Metric
          label="Profile"
          value={`${filled}/${ENRICHABLE.length}`}
          sub={filled >= 7 ? "Rich" : filled >= 3 ? "Partial" : "Sparse"}
        />
        <Metric label="Enriched by" value={lead.enrichments.length || null} sub={lead.enrichments.length ? "sources" : undefined} />
      </Box>

      {stageIdx >= 0 && (
        <Section title="Funnel position">
          <Box sx={{ display: "flex", gap: 0.5 }}>
            {STAGE_ORDER.map((s, i) => {
              const meta = stageMeta(s);
              const color = i <= stageIdx ? stagePaletteColor(meta.color) : "action.disabledBackground";
              return (
                <Box key={s} sx={{ flex: 1, textAlign: "center" }}>
                  <Box sx={{ height: 6, borderRadius: 3, bgcolor: color, opacity: i < stageIdx ? 0.5 : 1 }} />
                  <Typography
                    variant="caption"
                    sx={{ fontWeight: i === stageIdx ? 700 : 400 }}
                    color={i <= stageIdx ? "text.primary" : "text.disabled"}
                  >
                    {meta.label}
                  </Typography>
                </Box>
              );
            })}
          </Box>
        </Section>
      )}

      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" }, gap: 2 }}>
        <Section title="Lead details">
          <Row label="Email" value={lead.email} />
          <Row label="Phone" value={lead.phone} empty="Not available" extra={dnc(lead.direct_phone_do_not_call)} />
          <Row label="Mobile" value={lead.mobile_phone} empty="Not available" extra={dnc(lead.mobile_phone_do_not_call)} />
          <Row label="Match quality" value={lead.match_confidence != null ? `${Math.round(lead.match_confidence)} / 100` : null} />
          <Row label="Title" value={lead.job_title} />
          <Row label="Seniority" value={lead.seniority} />
          <Row label="Department" value={lead.department} />
          <Row label="Region" value={lead.region} />
          <Row label="Location" value={formatLocation(lead.city, lead.state, lead.country)} />
          <Row label="Industry" value={lead.industry} />
          <Row label="Employees" value={lead.employees?.toLocaleString()} />
          <Row label="Annual revenue" value={lead.annual_revenue?.toLocaleString()} />
          <Row label="Website" value={website ? <ExternalLink href={website}>{website}</ExternalLink> : lead.website} />
          <Row label="LinkedIn" value={linkedin && <ExternalLink href={linkedin}>View profile</ExternalLink>} />
        </Section>

        <Section title="Engagement and company">
          <Row
            label="Company"
            value={companyUrl ? <ExternalLink href={companyUrl}>{companyName || `Company #${lead.company_id}`}</ExternalLink> : companyName}
            empty="Not linked to a company"
          />
          <Row label="Lead status" value={lead.lead_status} />
          <Row label="Lead type" value={lead.lead_type} />
          <Row label="Grade" value={lead.grade} />
          <Row label="Campaign" value={lead.campaign} />
          <Row label="Source" value={lead.source} />
          <Row label="Converted" value={lead.is_converted ? "Yes" : null} />
          <Row label="Created" value={formatDate(lead.created_date)} />
          <Row label="Last activity" value={formatDate(lead.last_activity_at)} />
        </Section>
      </Box>

      <Section title="Marketing consent">
        <Row label="Website" value={lead.website_consent_status} empty="—" />
        <Row label="Choreo" value={lead.choreo_consent_status} empty="—" />
        <Row label="Asgardeo" value={lead.asgardeo_consent_status} empty="—" />
      </Section>

      {lead.enrichments.length > 0 && (
        <Section title="Enrichment sources">
          {lead.enrichments.map((e, i) => (
            <Box key={i} sx={{ display: "flex", alignItems: "flex-start", gap: 1, py: 0.75, flexWrap: "wrap" }}>
              <Chip size="small" variant="outlined" label={SOURCE_LABEL[e.source] ?? e.source} />
              <Typography variant="body2" sx={{ flex: 1, minWidth: 160 }}>
                {(e.fields ?? []).map((f) => f.replace(/_/g, " ")).join(", ") || "—"}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {e.status}
                {e.enriched_at ? ` · ${formatDate(e.enriched_at)}` : ""}
              </Typography>
            </Box>
          ))}
        </Section>
      )}
    </Box>
  );
}

function Metric({ label, value, sub }: { label: string; value: ReactNode; sub?: string }) {
  return (
    <Paper variant="outlined" sx={{ p: 1.5, minWidth: 0 }}>
      <Typography variant="h6" noWrap sx={{ lineHeight: 1.2 }}>
        {value === null || value === undefined || value === "" ? "—" : value}
      </Typography>
      <Typography variant="caption" color="text.secondary" component="div">
        {label}
      </Typography>
      {sub && (
        <Typography variant="caption" color="text.disabled">
          {sub}
        </Typography>
      )}
    </Paper>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Typography component="h2" variant="subtitle2" sx={{ mb: 1 }}>
        {title}
      </Typography>
      {children}
    </Paper>
  );
}

function Row({ label, value, empty, extra }: { label: string; value: ReactNode; empty?: string; extra?: ReactNode }) {
  const missing = value === null || value === undefined || value === "" || value === false;
  if (missing && !empty) return null;
  return (
    <Box sx={{ display: "flex", gap: 1, py: 0.5, alignItems: "center", borderBottom: 1, borderColor: "divider", "&:last-child": { borderBottom: 0 } }}>
      <Typography variant="body2" color="text.secondary" sx={{ width: 120, flexShrink: 0 }}>
        {label}
      </Typography>
      <Typography
        variant="body2"
        component="div"
        sx={{ flex: 1, minWidth: 0, wordBreak: "break-word" }}
        color={missing ? "text.disabled" : "text.primary"}
      >
        {missing ? empty : value}
      </Typography>
      {!missing && extra}
    </Box>
  );
}

function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} target="_blank" rel="noopener noreferrer" underline="hover">
      {children}
    </Link>
  );
}
