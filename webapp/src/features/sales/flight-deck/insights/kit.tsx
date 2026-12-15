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

import type { ReactNode } from "react";
import { Box, Card, CardContent, Chip, IconButton, Skeleton, Stack, Tooltip, Typography } from "@wso2/oxygen-ui";
import { InfoIcon, XIcon } from "@wso2/oxygen-ui-icons-react";
import type { ExportCardKey } from "./exportView";
import ErrorNotice from "@components/error-notice/ErrorNotice";

export function StatCard({ label, value, hint, info, onClick, ariaLabel, exportId }: { label: string; value: ReactNode; hint?: ReactNode; info?: string; onClick?: () => void; ariaLabel?: string; exportId?: ExportCardKey }) {
  const body = (
    <CardContent sx={{ "&:last-child": { pb: 2 } }}>
      <Stack direction="row" spacing={0.5} sx={{ alignItems: "center", justifyContent: "space-between" }}>
        <Typography variant="caption" color="text.secondary" sx={{ textTransform: "uppercase", letterSpacing: 0.5, fontWeight: 600 }}>{label}</Typography>
        {info && (
          <Tooltip title={info} placement="top" arrow>
            <IconButton size="small" aria-label={`What ${label} counts`} sx={{ p: 0.25 }} onClick={(e) => e.stopPropagation()}>
              <InfoIcon size={15} aria-hidden />
            </IconButton>
          </Tooltip>
        )}
      </Stack>
      <Typography component="div" sx={{ fontSize: 28, fontWeight: 700, lineHeight: 1.15, mt: 0.5 }}>{value}</Typography>
      <Typography variant="caption" color="text.secondary" component="div" sx={{ minHeight: 18 }}>{hint}</Typography>
    </CardContent>
  );
  return (
    <Card variant="outlined" data-export-id={exportId} sx={{ height: "100%", borderRadius: "14px", position: "relative", overflow: "hidden" }}>
      <Box aria-hidden sx={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 3, bgcolor: "primary.main", opacity: 0.85 }} />
      {onClick ? (
        <Box
          role="button"
          tabIndex={0}
          aria-label={ariaLabel}
          onClick={onClick}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onClick();
            }
          }}
          sx={{ cursor: "pointer", height: "100%", "&:hover": { bgcolor: "action.hover" }, "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: -2 } }}
        >
          {body}
        </Box>
      ) : (
        body
      )}
    </Card>
  );
}

export function SectionCard({ title, subtitle, action, ownFilter, children, exportId }: { title: string; subtitle?: string; action?: ReactNode; ownFilter?: ReactNode; children: ReactNode; exportId?: ExportCardKey }) {
  return (
    <Card variant="outlined" data-export-id={exportId} sx={{ height: "100%", borderRadius: "14px", position: "relative" }}>
      <CardContent sx={{ p: { xs: 2, md: 2.5 }, "&:last-child": { pb: { xs: 2, md: 2.5 } } }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: "flex-start", justifyContent: "space-between", flexWrap: "wrap", rowGap: 1, mb: 1.75 }}>
          <Box sx={{ minWidth: 0 }}>
            <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 600, lineHeight: 1.3 }}>{title}</Typography>
            {subtitle && <Typography variant="caption" color="text.secondary" component="div">{subtitle}</Typography>}
            {ownFilter}
          </Box>
          {action}
        </Stack>
        {children}
      </CardContent>
    </Card>
  );
}

/** A failed read is never drawn as an empty table or a flat line: it says it failed and offers to ask again. */
export function CardBody<T>({ query, isEmpty, empty, height = 180, children }: {
  query: { data: T | undefined; isPending: boolean; isError: boolean; isFetching: boolean; error: unknown; refetch: () => unknown };
  isEmpty?: (data: T) => boolean;
  empty: string;
  height?: number;
  children: (data: T) => ReactNode;
}) {
  if (query.isPending) return <Skeleton variant="rectangular" height={height} aria-label="Loading" role="status" sx={{ borderRadius: "14px" }} />;
  if (query.isError || query.data === undefined) {
    return <ErrorNotice error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching}>Couldn&apos;t load these numbers.</ErrorNotice>;
  }
  if (isEmpty?.(query.data)) return <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: "center" }}>{empty}</Typography>;
  return <>{children(query.data)}</>;
}

export function Footnote({ children }: { children: ReactNode }) {
  return <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1.5 }}>{children}</Typography>;
}

export function OwnFilterChip({ onReset }: { onReset: () => void }) {
  return <Chip size="small" variant="outlined" color="info" label="Own filter" onDelete={onReset} deleteIcon={<XIcon size={12} role="img" aria-label="Use the page filter again" />} sx={{ mt: 0.75, height: 22, fontSize: 12 }} />;
}
