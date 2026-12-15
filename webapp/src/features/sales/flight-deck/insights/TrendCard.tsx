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

import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from "recharts";
import { Box, Button, Checkbox, Collapse, FormControlLabel, Popover, Stack, Table, TableBody, TableCell, TableHead, TableRow, ToggleButton, ToggleButtonGroup, Typography } from "@wso2/oxygen-ui";
import { ChevronDownIcon, ChevronUpIcon, TableIcon } from "@wso2/oxygen-ui-icons-react";
import { chartChrome, seriesColor } from "@components/charts/chartPalette";
import { useLiveScheme } from "@components/charts/useLiveScheme";
import type { CardScope } from "./cardScope";
import CardFilterButton from "./CardFilterButton";
import { buildTrend, formatAverage, formatCount, suggestGranularity, trendHasActivity, trendWindow, type Granularity, type TrendPoint } from "./insightsMath";
import { useReportView } from "./exportView";
import { DEFAULT_METRICS, METRICS, type Metric, type MetricId } from "./trendMetrics";
import { CardBody, Footnote, OwnFilterChip, SectionCard } from "./kit";
import { useTrends } from "./useInsights";

const GRANULARITIES: { id: Granularity; label: string }[] = [
  { id: "daily", label: "Daily" },
  { id: "weekly", label: "Weekly" },
  { id: "monthly", label: "Monthly" },
  { id: "quarterly", label: "Quarterly" },
];

function TrendTooltip({ active, payload, metrics, colors, unit }: { active?: boolean; payload?: { payload: TrendPoint }[]; metrics: Metric[]; colors: Record<string, string>; unit: string }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <Box sx={{ bgcolor: "background.default", border: 1, borderColor: "divider", borderRadius: "12px", px: 1.5, py: 1, fontSize: 12, maxWidth: 280, minWidth: 170 }}>
      <Typography variant="caption" component="div" color="text.secondary">{p.title}</Typography>
      {metrics.map((m) => {
        const v = m.pick(p);
        return (
          <Stack key={m.id} direction="row" spacing={0.75} sx={{ alignItems: "baseline" }}>
            <Box aria-hidden sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: colors[m.id], flexShrink: 0, alignSelf: "center" }} />
            <Typography variant="body2" component="span" sx={{ fontWeight: 700 }}>{v === null ? "Not available" : m.show(v)}</Typography>
            <Typography variant="body2" component="span">{m.label.toLowerCase()}</Typography>
          </Stack>
        );
      })}
      {p.partial && <Typography variant="caption" component="div" color="text.secondary">Only {p.days} of {p.wholeDays} days of this {unit} are in the period.</Typography>}
    </Box>
  );
}

export default function TrendCard({ scope }: { scope: CardScope }) {
  const { filters, today, showTime } = scope;
  const q = useTrends(filters);
  const mode = useLiveScheme();
  const chrome = chartChrome(mode);
  const [picked, setPicked] = useState<MetricId[]>(DEFAULT_METRICS);
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [chosen, setChosen] = useState<{ forPeriod: string; granularity: Granularity } | null>(null);
  const [table, setTable] = useState(false);
  const metrics = showTime ? METRICS : METRICS.filter((m) => m.id !== "time");
  // The measures drawn, always in the same order. Time spent goes when time is hidden; if that leaves nothing, the pair comes back.
  const chosen0 = metrics.filter((m) => picked.includes(m.id));
  const active = chosen0.length ? chosen0 : metrics.filter((m) => DEFAULT_METRICS.includes(m.id));
  const colors = Object.fromEntries(METRICS.map((m) => [m.id, seriesColor(m.slot, mode)])) as Record<string, string>;
  const toggleMetric = (id: MetricId) => setPicked(() => {
    const current = active.map((m) => m.id);
    if (current.includes(id)) return current.length > 1 ? current.filter((x) => x !== id) : current;
    return [...current, id];
  });
  const hasRight = active.some((m) => m.right);
  const leftActive = active.filter((m) => !m.right);
  const leftWhole = leftActive.every((m) => m.whole);
  const periodKey = JSON.stringify(filters.period);

  const model = useMemo(() => {
    if (!q.data) return null;
    const window = trendWindow(filters.period, today, q.data);
    if (!window) return { window: null, granularity: "daily" as Granularity, points: [] as TrendPoint[] };
    // A granularity picked for one period isn't carried to another: a change of period suggests a fresh one.
    const granularity = chosen && chosen.forPeriod === periodKey ? chosen.granularity : suggestGranularity(window);
    return { window, granularity, points: buildTrend(q.data, window, granularity) };
  }, [q.data, filters.period, today, chosen, periodKey]);
  useReportView("trend", { granularity: model?.granularity ?? "daily", metrics: active.map((m) => m.id) });

  return (
    <SectionCard
      title="Metrics over time"
      exportId="trend"
      subtitle={model?.window ? `${model.window.start} to ${model.window.end}` : undefined}
      ownFilter={scope.own ? <OwnFilterChip onReset={() => scope.setOwn(null)} /> : undefined}
      action={
        <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }}>
          <ToggleButtonGroup exclusive size="small" aria-label="Group by" value={model?.granularity ?? "daily"} onChange={(_, g: Granularity | null) => g && setChosen({ forPeriod: periodKey, granularity: g })} sx={{ "& .MuiToggleButton-root": { px: 1.25, py: 0.25, textTransform: "none", fontSize: 12.5 } }}>
            {GRANULARITIES.map((g) => <ToggleButton key={g.id} value={g.id}>{g.label}</ToggleButton>)}
          </ToggleButtonGroup>
          <CardFilterButton scope={scope} name="Metrics over time" />
        </Stack>
      }
    >
      <Stack direction="row" spacing={1.5} useFlexGap sx={{ flexWrap: "wrap", alignItems: "center", mb: 1.5 }}>
        <Button size="small" variant="outlined" onClick={(e) => setMenu(e.currentTarget)} endIcon={menu ? <ChevronUpIcon size={14} aria-hidden /> : <ChevronDownIcon size={14} aria-hidden />} aria-haspopup="true" aria-expanded={Boolean(menu)} sx={{ textTransform: "none", whiteSpace: "nowrap", flexShrink: 0 }}>Choose metrics</Button>
        <Stack direction="row" spacing={1.5} useFlexGap role="group" aria-label="Metrics shown" sx={{ flexWrap: "wrap", alignItems: "center" }}>
          {active.map((m) => (
            <Stack key={m.id} direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
              <Box aria-hidden sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: colors[m.id] }} />
              <Typography variant="caption">{m.label}</Typography>
            </Stack>
          ))}
        </Stack>
        <Popover open={Boolean(menu)} anchorEl={menu} onClose={() => setMenu(null)} anchorOrigin={{ vertical: "top", horizontal: "left" }} transformOrigin={{ vertical: "bottom", horizontal: "left" }} slotProps={{ paper: { sx: { width: 280, p: 1.5 } } }}>
          <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>Choose metrics</Typography>
          <Stack role="group" aria-label="Choose metrics">
            {metrics.map((m) => (
              <FormControlLabel key={m.id} label={m.label} control={<Checkbox size="small" checked={active.some((a) => a.id === m.id)} onChange={() => toggleMetric(m.id)} sx={{ color: colors[m.id], "&.Mui-checked": { color: colors[m.id] } }} />} />
            ))}
          </Stack>
        </Popover>
      </Stack>
      <CardBody query={q} height={300} empty="" isEmpty={() => false}>
        {() => {
          if (!model || !model.window || !trendHasActivity(model.points)) {
            return <Typography variant="body2" color="text.secondary" sx={{ py: 6, textAlign: "center" }}>No activity was recorded for these filters in this period.</Typography>;
          }
          const data = model.points.map((p) => ({ ...p, ...Object.fromEntries(METRICS.map((m) => [m.id, m.pick(p)])) }));
          const rightMetric = active.find((m) => m.right);
          const unit = model.granularity === "weekly" ? "week" : model.granularity === "monthly" ? "month" : "quarter";
          return (
            <>
              <Box role="img" aria-label={`${active.map((m) => m.label).join(", ")} over time, ${model.granularity}. The same numbers are in the table below.`} sx={{ height: 280 }}>
                <ResponsiveContainer>
                  <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke={chrome.line} vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 12, fill: chrome.tick }} tickLine={false} axisLine={{ stroke: chrome.line }} minTickGap={18} />
                    <YAxis yAxisId="left" tick={{ fontSize: 12, fill: chrome.tick }} tickLine={false} axisLine={false} allowDecimals={!leftWhole} tickFormatter={(n: number) => (Number.isInteger(n) ? formatCount(n) : formatAverage(n))} domain={[0, (max: number) => (max > 0 ? max : leftWhole ? 4 : 1)]} width={52} hide={leftActive.length === 0} />
                    {hasRight && rightMetric && <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 12, fill: chrome.tick }} tickLine={false} axisLine={false} tickFormatter={rightMetric.axis} domain={[0, (max: number) => (max > 0 ? max : 60)]} width={52} />}
                    <ChartTooltip content={<TrendTooltip metrics={active} colors={colors} unit={unit} />} cursor={{ stroke: chrome.tick, strokeDasharray: "3 3" }} isAnimationActive={false} />
                    {active.map((m, i) => (
                      <Line key={m.id} yAxisId={m.right ? "right" : "left"} type="monotone" dataKey={m.id} stroke={colors[m.id]} strokeWidth={i === 0 ? 3 : i === 1 ? 2 : 1.5} connectNulls={false} isAnimationActive={false} dot={data.length <= 31 ? { r: i === 0 ? 3.5 : 2.5, fill: colors[m.id], stroke: "var(--oxygen-palette-background-default, #fff)" } : false} activeDot={{ r: 6 }} />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </Box>
              {model.points.some((p) => p.partial) && <Footnote>Weeks run Monday to Sunday, and months and quarters follow the calendar. A point the period cuts short says so when you hover it.</Footnote>}
              {active.some((m) => m.id === "visitors") && model.granularity !== "daily" && <Footnote>People are counted once across the days of a point, so a weekly total is not the sum of its days.</Footnote>}
              <Button size="small" startIcon={<TableIcon size={14} aria-hidden />} onClick={() => setTable((v) => !v)} aria-expanded={table} sx={{ mt: 1, textTransform: "none" }}>{table ? "Hide the table" : "Show as a table"}</Button>
              <Collapse in={table} unmountOnExit>
                <Box data-export-expand sx={{ maxHeight: 320, overflow: "auto", mt: 1 }}>
                  <Table size="small" stickyHeader aria-label={`Metrics by ${model.granularity === "daily" ? "day" : model.granularity.replace("ly", "")}`}>
                    <TableHead>
                      <TableRow>
                        <TableCell>Period</TableCell>
                        {metrics.map((m) => <TableCell key={m.id} align="right" sx={{ fontWeight: active.some((a) => a.id === m.id) ? 700 : 600 }}>{m.label}</TableCell>)}
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {model.points.map((p) => (
                        <TableRow key={p.key}>
                          <TableCell sx={{ whiteSpace: "nowrap" }}>{p.title}</TableCell>
                          {metrics.map((m) => { const v = m.pick(p); return <TableCell key={m.id} align="right">{v === null ? "—" : m.show(v)}</TableCell>; })}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Box>
              </Collapse>
            </>
          );
        }}
      </CardBody>
    </SectionCard>
  );
}
