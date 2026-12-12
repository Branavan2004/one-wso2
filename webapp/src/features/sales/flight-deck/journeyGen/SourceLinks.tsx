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

import { createContext, useContext } from "react";
import { Link } from "react-router";
import { Box } from "@wso2/oxygen-ui";
import { flightDeckPagePath } from "../flightDeckPaths";
import type { JourneySource } from "./journeyTypes";

/** The sources of the section being drawn (source 1 is the first), and whether the reader is shown them. */
export interface SourcesValue {
  sources: JourneySource[];
  show: boolean;
}

/** The sources of the section being drawn, and whether to show them, for the parts that cite them. */
export const SourcesContext = createContext<SourcesValue>({ sources: [], show: false });

/** Where a source's content is: its page, with the content picked out, or nothing when its place is not known (or the reader can't open it). */
export function sourceHref(source: JourneySource): string | null {
  if (!source.path) return null;
  const id = Number(source.contentId);
  const base = flightDeckPagePath(source.path);
  if (!Number.isInteger(id) || id < 1) return base;
  return `${base}&contentId=${id}${source.sectionId ? `&sectionId=${source.sectionId}` : ""}`;
}

const chip = { display: "inline-flex", alignItems: "baseline", gap: "4px", maxWidth: "100%", fontSize: 12, lineHeight: 1.4, color: "var(--fd-accent-text)", overflowWrap: "anywhere" } as const;

/** One source, as a link to its content, or as plain text when it has no place to go. */
export function SourceChip({ number, source }: { number: number; source: JourneySource }) {
  const href = sourceHref(source);
  const label = <><span aria-hidden>[{number}]</span>{source.title}</>;
  return href ? (
    <Box component={Link} to={href} title={`Open ${source.title} on its page`} sx={{ ...chip, textDecoration: "underline" }}>{label}</Box>
  ) : (
    <Box component="span" sx={{ ...chip, color: "text.secondary" }}>{label}</Box>
  );
}

/** The sources of one part of a section, under it. Nothing when they are hidden or the part names none. */
export function PartSources({ numbers }: { numbers: number[] }) {
  const { sources, show } = useContext(SourcesContext);
  if (!show) return null;
  const used = numbers.flatMap((n) => (sources[n - 1] ? [{ n, source: sources[n - 1] }] : []));
  if (used.length === 0) return null;
  return (
    <Box component="span" role="group" aria-label="Sources" sx={{ display: "flex", flexWrap: "wrap", gap: "2px 12px", mt: 0.5 }}>
      {used.map(({ n, source }) => <SourceChip key={n} number={n} source={source} />)}
    </Box>
  );
}
