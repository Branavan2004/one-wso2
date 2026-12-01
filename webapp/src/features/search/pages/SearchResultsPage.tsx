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

import { useId, useMemo, useState, type JSX } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { Box, Button, Chip, Paper, Typography } from "@wso2/oxygen-ui";
import { useUserInfo } from "@api/useUserInfo";
import { capabilitiesFromPrivileges } from "@constants/appMenu";
import AppChip from "@components/ask-novera/AppChip";
import AppIconBadge from "@components/ask-novera/AppIconBadge";
import ResultList from "@components/ask-novera/ResultList";
import { rankApps, type AppMatch, type AppResult } from "@components/ask-novera/appSearch";
import { useSearchScreenGate } from "@components/ask-novera/useSearchScreenGate";

/** How many apps, and features in an app's view, show before "View all". */
const TOP_ROWS = 5;
/** How many features Top Results lists before "View more". */
const TOP_FEATURES = 5;

/** A feature in Top Results' single Features list, with the app it belongs to. */
type FeatureOfApp = AppResult & { app: AppResult };

// The query string's `view` values besides an app's key.
const APPS = "apps";
const OTHER = "other";

/**
 * Every search result for ?q=, opened by Enter in the top-bar search or by
 * "Show all results" in its dropdown. The "Search Results" list on the left:
 * Top Results; Apps, with the number of apps the text matched; then each of
 * those apps (Legal, Finance…) with the number of its features found; and More
 * results for entries that belong to no app.
 *
 * Top Results shows the Apps first (opening one opens the app), then the best
 * matching features from every app in one list ranked by score (5, then "View
 * more"), each row naming its app (icon and name) on the right, then More
 * results. Choosing Apps lists every matching app; choosing an app lists all
 * of its features, the matching ones first. Same search and scoreEntry()
 * ranking as the dropdown.
 */
export default function SearchResultsPage(): JSX.Element {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const query = (params.get("q") ?? "").trim();
  const userInfo = useUserInfo();
  const userCaps = useMemo(() => capabilitiesFromPrivileges(userInfo.data?.privileges), [userInfo.data?.privileges]);
  const gate = useSearchScreenGate(Boolean(query));
  const ranking = useMemo(() => rankApps(query, userCaps, gate), [query, userCaps, gate]);
  // The chosen view: Apps, More results or one matching app; anything else
  // (an unknown or stale ?view=) falls back to Top Results.
  const requested = params.get("view") ?? "";
  const view =
    (requested === APPS && ranking.apps.length > 0) ||
    (requested === OTHER && ranking.others.length > 0) ||
    ranking.apps.some((m) => m.app.id === requested)
      ? requested
      : "";

  const open = (entry: AppResult) => {
    if (entry.isExternal) window.open(entry.href, "_blank", "noopener,noreferrer");
    else navigate(entry.href);
  };
  const select = (next: string) => {
    const p = new URLSearchParams(params);
    if (next) p.set("view", next);
    else p.delete("view");
    setParams(p);
  };
  // An app's features here: the ones the text matched, or, when only the app's
  // own name matched, all of them.
  const features = (m: AppMatch) => (m.matched.length > 0 ? m.matched : m.screens);
  // Top Results' Features: every matching app's features in one list, ranked
  // by their own score, best first (a tie keeps the apps' order). Not grouped
  // by app: each row names its app instead. An app found by its name alone
  // ("people" → Me) adds all of its features with score 0, so they come after
  // every feature the text matched, as the left panel's count says. The id is
  // made unique per app: two apps can each have a feature of the same name (Due
  // Diligence is in Legal and in Finance).
  const allFeatures = useMemo<FeatureOfApp[]>(
    () =>
      ranking.apps
        .flatMap((m) =>
          features(m).map((f) => ({ feature: { ...f, id: `${m.app.id}/${f.id}`, app: m.app }, score: m.scores.get(f.id) ?? 0 })),
        )
        .sort((a, b) => b.score - a.score)
        .map((x) => x.feature),
    [ranking],
  );
  // "View more" holds for the query it was chosen for; a new search starts short again.
  const [allFeaturesFor, setAllFeaturesFor] = useState<string | null>(null);
  const featuresListId = useId();
  const showAllFeatures = allFeaturesFor === query;
  const current = ranking.apps.find((m) => m.app.id === view);
  const nothing = ranking.apps.length === 0 && ranking.others.length === 0;
  const title = current ? current.app.title : view === APPS ? "Apps" : view === OTHER ? "More results" : "Top Results";

  const navItem = (key: string, label: string, count?: number, indent = false) => {
    const active = view === key;
    return (
      <Box
        component="button"
        type="button"
        key={key || "top"}
        aria-current={active ? "page" : undefined}
        onClick={() => select(key)}
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1,
          width: "100%",
          pl: indent ? 3.5 : 2,
          pr: 2,
          py: 1.1,
          border: 0,
          borderLeft: 3,
          borderLeftColor: active ? "primary.main" : "transparent",
          bgcolor: active ? "action.selected" : "transparent",
          color: "text.primary",
          font: "inherit",
          fontSize: 14,
          fontWeight: active ? 600 : 400,
          textAlign: "left",
          cursor: "pointer",
          "&:hover": { bgcolor: "action.hover" },
        }}
      >
        <Box component="span" sx={{ flex: 1, minWidth: 0 }}>
          {label}
        </Box>
        {count !== undefined ? (
          <Chip label={count} size="small" variant="outlined" sx={{ height: 20, fontSize: 11 }} />
        ) : null}
      </Box>
    );
  };

  // The Apps section: one row per app; the row opens the app.
  const appsSection = (apps: readonly AppMatch[], viewAll: boolean) => (
    <Paper variant="outlined" sx={{ borderRadius: "12px", overflow: "hidden" }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, px: 2, pt: 1.5, pb: 1 }}>
        <Typography component="h2" sx={{ fontWeight: 700, fontSize: 17 }}>
          Apps
        </Typography>
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          {ranking.apps.length} {ranking.apps.length === 1 ? "result" : "results"}
        </Typography>
        {viewAll ? (
          <Button size="small" onClick={() => select(APPS)} sx={{ ml: "auto", textTransform: "none" }}>
            View all
          </Button>
        ) : null}
      </Box>
      <Box component="ul" aria-label="Apps" sx={{ listStyle: "none", m: 0, p: 0 }}>
        {apps.map((m) => (
          <Box component="li" key={m.app.id} sx={{ borderTop: 1, borderColor: "divider" }}>
            <Box
              component="button"
              type="button"
              onClick={() => open(m.app)}
              aria-label={m.app.label}
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1.5,
                width: "100%",
                px: 2,
                py: 1.25,
                border: 0,
                bgcolor: "transparent",
                color: "inherit",
                font: "inherit",
                textAlign: "left",
                cursor: "pointer",
                "&:hover": { bgcolor: "action.hover" },
              }}
            >
              {m.app.appKey ? <AppIconBadge appKey={m.app.appKey} icon={m.app.icon} size={32} /> : null}
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                  <Typography sx={{ fontWeight: 600, fontSize: 14.5, color: "primary.main" }}>{m.app.title}</Typography>
                  <AppChip />
                </Box>
                {m.app.hint ? (
                  <Typography noWrap sx={{ fontSize: 12.5, color: "text.secondary" }}>
                    {m.app.hint}
                  </Typography>
                ) : null}
              </Box>
            </Box>
          </Box>
        ))}
      </Box>
    </Paper>
  );

  // What an app's header says: all of its features, and how many of them the
  // text matched ("8 features · 1 match"). The sidebar's number is the
  // matches, or all of them when only the app's own name matched.
  const featureCount = (m: AppMatch) => {
    const all = `${m.screens.length} ${m.screens.length === 1 ? "feature" : "features"}`;
    const matched = m.matched.length;
    return matched > 0 ? `${all} · ${matched} ${matched === 1 ? "match" : "matches"}` : all;
  };

  // The app a feature belongs to, at the right end of its row: the app's icon and name.
  const appTag = (app: AppResult) => (
    <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}>
      {app.appKey ? <AppIconBadge appKey={app.appKey} icon={app.icon} size={22} /> : null}
      <Typography sx={{ fontSize: 12.5, fontWeight: 600, color: "text.secondary" }}>{app.title}</Typography>
    </Box>
  );

  // Top Results' Features: one list across the apps; each row names its app on
  // the right. The best TOP_FEATURES, then "View more".
  const topFeaturesSection = (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: "12px" }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }}>
        <Typography component="h2" sx={{ fontWeight: 700, fontSize: 17 }}>
          Features
        </Typography>
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          {allFeatures.length} {allFeatures.length === 1 ? "result" : "results"}
        </Typography>
        {allFeatures.length > TOP_FEATURES ? (
          <Button
            size="small"
            // It expands the list in place: screen readers announce the state.
            aria-expanded={showAllFeatures}
            aria-controls={featuresListId}
            onClick={() => setAllFeaturesFor(showAllFeatures ? null : query)}
            sx={{ ml: "auto", textTransform: "none" }}
          >
            {showAllFeatures ? "View less" : "View more"}
          </Button>
        ) : null}
      </Box>
      <ResultList
        id={featuresListId}
        label="Features"
        items={showAllFeatures ? allFeatures : allFeatures.slice(0, TOP_FEATURES)}
        showCategory={false}
        onOpen={open}
        trailing={(f) => appTag(f.app)}
      />
    </Paper>
  );

  // One app's own view (chosen on the left): all of its features; a feature opens its screen.
  const featuresSection = (m: AppMatch, items: readonly AppResult[]) => (
    <Paper key={m.app.id} variant="outlined" sx={{ p: 2, borderRadius: "12px" }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, mb: 1 }}>
        {m.app.appKey ? <AppIconBadge appKey={m.app.appKey} icon={m.app.icon} size={28} /> : null}
        <Typography component="h2" sx={{ fontWeight: 700, fontSize: 17 }}>
          {m.app.title}
        </Typography>
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          {featureCount(m)}
        </Typography>
      </Box>
      <ResultList heading="Features" label={`${m.app.title} features`} items={items} showCategory={false} onOpen={open} />
    </Paper>
  );

  // Nothing to search for (/search, or ?q= of spaces): say how to search
  // rather than "Top Results for “”".
  if (!query) {
    return (
      <Box sx={{ display: "flex", flexDirection: "column", gap: 1, width: "100%", minWidth: 0 }}>
        <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
          Search
        </Typography>
        <Typography sx={{ color: "text.secondary" }}>Type in the search bar to find apps.</Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ display: "flex", gap: 3, alignItems: "flex-start", width: "100%", minWidth: 0 }}>
      <Paper
        component="nav"
        aria-label="Search results"
        variant="outlined"
        sx={{ width: 260, flexShrink: 0, borderRadius: "12px", overflow: "hidden", display: { xs: "none", md: "block" } }}
      >
        <Typography sx={{ px: 2, py: 1.75, fontWeight: 700, fontSize: 15 }}>Search Results</Typography>
        {navItem("", "Top Results")}
        {ranking.apps.length > 0 ? navItem(APPS, "Apps", ranking.apps.length) : null}
        {ranking.apps.map((m) => navItem(m.app.id, m.app.title, features(m).length, true))}
        {ranking.others.length > 0 ? navItem(OTHER, "More results", ranking.others.length) : null}
      </Paper>

      <Box sx={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 3 }}>
        <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
          {title}
          <Typography component="span" sx={{ ml: 1, color: "text.secondary", fontWeight: 400 }}>
            for &ldquo;{query}&rdquo;
          </Typography>
        </Typography>

        {nothing ? (
          <Typography sx={{ color: "text.secondary" }}>No results found for &ldquo;{query}&rdquo;.</Typography>
        ) : null}

        {/* Top Results: the Apps first, then one list of their features. */}
        {!view && ranking.apps.length > 0 ? appsSection(ranking.apps.slice(0, TOP_ROWS), ranking.apps.length > TOP_ROWS) : null}
        {!view && allFeatures.length > 0 ? topFeaturesSection : null}

        {/* Apps: every app the text matched. */}
        {view === APPS ? appsSection(ranking.apps, false) : null}

        {/* One app: all of its features, the matching ones first. */}
        {current ? featuresSection(current, current.screens) : null}

        {/* Entries that belong to no app (Settings & Preferences…). */}
        {(view === OTHER || !view) && ranking.others.length > 0 ? (
          <ResultList heading="More results" label="More results" items={ranking.others} onOpen={open} />
        ) : null}
      </Box>
    </Box>
  );
}
