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


import { useMemo, useState } from "react";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  ListingTable,
  Stack,
  Typography,
  useMediaQuery,
  useTheme,
} from "@wso2/oxygen-ui";
import { ChevronDownIcon } from "@wso2/oxygen-ui-icons-react";
import TopLineTable from "./TopLineTable";
import { resolveCountryPoint } from "./topLineCountryPoint";
import { BUBBLE_STROKE, VIEW_HEIGHT, VIEW_WIDTH, noBubbleSentence, placeBubbles, unplacedSentence } from "./topLineGeoBubbles";
import { SALES_MODEL, formatCompactUsd, type GeoCountry, type SalesModel } from "./topLineGeoSpread";
import { buildMapView } from "./topLineGeoView";

// Bubble map of ARR by customer country. ARR is the bubble's area, read once, by
// size. Colour is spent on something size cannot say: whether the country earns
// direct, through partners, or both, which ties each bubble back to the table above
// it. Loaded lazily, so the geometry
// packages reach only the people who open this tab.

const MODEL_LABELS: Record<SalesModel, string> = {
  [SALES_MODEL.DIRECT_ONLY]: "100% Direct",
  [SALES_MODEL.MIXED]: "Direct + Partner",
  [SALES_MODEL.PARTNER_ONLY]: "100% Partner",
};

export default function TopLineGeoMap({
  label,
  countries,
  globalArr,
  region,
  everyPeriodsCountries,
}: {
  label: string;
  countries: readonly GeoCountry[];
  globalArr: number;
  region: string;
  /** Every period's countries, so side-by-side maps for one cut share one zoom and a bubble sits in the same place in each. */
  everyPeriodsCountries: readonly (readonly GeoCountry[])[];
}) {
  const theme = useTheme();
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const [hovered, setHovered] = useState<GeoCountry | null>(null);

  const modelColor: Record<SalesModel, string> = {
    [SALES_MODEL.DIRECT_ONLY]: theme.palette.mode === "dark" ? theme.palette.grey[400] : "#334155",
    [SALES_MODEL.MIXED]: "#2a78d6",
    [SALES_MODEL.PARTNER_ONLY]: theme.palette.primary.main,
  };

  const view = useMemo(() => buildMapView(region, everyPeriodsCountries), [region, everyPeriodsCountries]);
  const { bubbles, unplaced } = useMemo(
    () => placeBubbles(countries, resolveCountryPoint, (point) => view.projection([point[0], point[1]])),
    [countries, view],
  );

  const earningNothing = countries.filter((entry) => entry.arr <= 0).length;

  const share = (arr: number) => (globalArr > 0 ? (arr / globalArr) * 100 : 0);
  const describe = (entry: GeoCountry) =>
    `${formatCompactUsd(entry.arr)} · ${share(entry.arr).toFixed(1)}% of ${region} ARR · ${MODEL_LABELS[entry.model]}`;

  return (
    <Box>
      <Box
        sx={{
          position: "relative",
          border: 1,
          borderColor: "divider",
          borderRadius: 1,
          bgcolor: "background.default",
          overflow: "hidden",
        }}
      >
        <Box
          component="svg"
          viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
          role="img"
          aria-label={`ARR by customer country, ${label}. Every country is listed in the Countries table under the map.`}
          sx={{ display: "block", width: "100%", height: "auto" }}
        >
          <g>
            {view.paths.map((country) => (
              <Box
                component="path"
                key={country.name}
                d={country.d}
                // Low contrast on purpose: the land recedes and the bubbles carry the colour.
                sx={{ fill: theme.palette.action.hover, stroke: theme.palette.background.paper, strokeWidth: 0.5 }}
              />
            ))}
          </g>
          <g>
            {bubbles.map((bubble) => (
              <circle
                key={bubble.country}
                cx={bubble.x}
                cy={bubble.y}
                r={bubble.r}
                fill={modelColor[bubble.model]}
                fillOpacity={hovered && hovered.country !== bubble.country ? 0.3 : 0.78}
                stroke={theme.palette.background.paper}
                strokeWidth={BUBBLE_STROKE}
                onMouseEnter={() => setHovered(bubble)}
                onMouseLeave={() => setHovered(null)}
                style={{ cursor: "pointer", transition: reducedMotion ? "none" : "fill-opacity 150ms ease" }}
              >
                <title>{`${bubble.country} · ${describe(bubble)}`}</title>
              </circle>
            ))}
          </g>
        </Box>

        {hovered && (
          <Box
            sx={{
              position: "absolute",
              left: 8,
              bottom: 8,
              px: 1.25,
              py: 0.75,
              borderRadius: 1,
              bgcolor: "background.paper",
              border: 1,
              borderColor: "divider",
              pointerEvents: "none",
              maxWidth: "70%",
            }}
          >
            <Typography variant="caption" sx={{ fontWeight: 700, display: "block" }}>
              {hovered.country}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {describe(hovered)}
            </Typography>
          </Box>
        )}
      </Box>

      {/* Colour is the sales model and size is ARR. Both are named, so neither is carried by colour alone. */}
      <Stack direction="row" sx={{ flexWrap: "wrap", alignItems: "center", rowGap: 0.5, columnGap: 1.5, pt: 1 }}>
        {Object.values(SALES_MODEL).map((model) => (
          <Stack key={model} direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
            <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: modelColor[model], opacity: 0.78 }} />
            <Typography variant="caption" color="text.secondary">
              {MODEL_LABELS[model]}
            </Typography>
          </Stack>
        ))}
        <Typography variant="caption" color="text.secondary" sx={{ ml: "auto" }}>
          Bubble area ∝ ARR
        </Typography>
      </Stack>

      <Accordion
        disableGutters
        variant="outlined"
        slotProps={{ transition: { unmountOnExit: true } }}
        sx={{ mt: 1, "&:before": { display: "none" } }}
      >
        <AccordionSummary expandIcon={<ChevronDownIcon size={16} />} aria-label={`Countries, ${label}`}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            Countries
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ ml: 1 }}>
            {countries.length}
          </Typography>
        </AccordionSummary>
        <AccordionDetails sx={{ pt: 0 }}>
          <TopLineTable label={`ARR by customer country, ${label}`} minWidth={0}>
            <ListingTable.Head>
              <ListingTable.Row>
                <ListingTable.Cell scope="col">Country</ListingTable.Cell>
                <ListingTable.Cell scope="col" align="right">ARR</ListingTable.Cell>
                <ListingTable.Cell scope="col" align="right">Share of {region} ARR</ListingTable.Cell>
                <ListingTable.Cell scope="col">Sales model</ListingTable.Cell>
              </ListingTable.Row>
            </ListingTable.Head>
            <ListingTable.Body>
              {countries.map((entry) => (
                <ListingTable.Row key={entry.country}>
                  <ListingTable.Cell scope="row">{entry.country}</ListingTable.Cell>
                  <ListingTable.Cell align="right">{formatCompactUsd(entry.arr)}</ListingTable.Cell>
                  <ListingTable.Cell align="right">{share(entry.arr).toFixed(1)}%</ListingTable.Cell>
                  <ListingTable.Cell>{MODEL_LABELS[entry.model]}</ListingTable.Cell>
                </ListingTable.Row>
              ))}
            </ListingTable.Body>
          </TopLineTable>
        </AccordionDetails>
      </Accordion>

      {earningNothing > 0 && (
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", pt: 0.5 }}>
          {noBubbleSentence(earningNothing)}
        </Typography>
      )}

      {unplaced.length > 0 && (
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", pt: 0.5 }}>
          {unplacedSentence(unplaced)}
        </Typography>
      )}
    </Box>
  );
}
