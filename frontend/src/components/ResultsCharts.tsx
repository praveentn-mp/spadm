import React from 'react';
import { Box, Card, CardContent, Grid, Typography, Tooltip } from '@mui/material';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RTooltip,
  ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  Radar, Legend, Cell, PieChart, Pie, ComposedChart, ErrorBar, ReferenceLine,
  LabelList,
} from 'recharts';
import type {
  BarChartData, RadarChartData, StackedBarData, FactorPieData, ConfidenceIntervalData,
} from '../types';

const COLORS = ['#1565c0', '#7c3aed', '#0284c7', '#16a34a', '#ea580c', '#dc2626', '#0891b2', '#d97706', '#6d28d9', '#059669'];

// ─── Sub-charts ────────────────────────────────────────────────────────────

const CustomBarLabel: React.FC<any> = ({ x, y, width, value }) => (
  <text x={x + width / 2} y={y - 4} textAnchor="middle" fontSize={11} fill="#475569" fontWeight={600}>
    {typeof value === 'number' ? value.toFixed(3) : value}
  </text>
);

/** Vertical bar chart — final scores ranked */
const ScoreBarChart: React.FC<{ data: BarChartData }> = ({ data }) => {
  if (!data?.labels?.length || !data?.values?.length) return null;
  const chartData = data.labels.map((label, i) => ({ name: label, score: data.values[i] }));
  return (
    <Card variant="outlined">
      <CardContent>
        <Typography variant="subtitle2" sx={{ mb: 2, fontWeight: 600, color: 'text.secondary' }}>
          Final Score Ranking
        </Typography>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={chartData} margin={{ top: 20, right: 16, left: 0, bottom: 60 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
            <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} angle={-30} textAnchor="end" interval={0} />
            <YAxis tick={{ fontSize: 11, fill: '#64748b' }} domain={[0, 'auto']} />
            <RTooltip formatter={(v: number) => [v.toFixed(4), 'Score']} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
            <Bar dataKey="score" radius={[4, 4, 0, 0]} label={<CustomBarLabel />}>
              {chartData.map((_, i) => (
                <Cell key={i} fill={i === 0 ? '#1565c0' : COLORS[i % COLORS.length]} fillOpacity={i === 0 ? 1 : 0.72} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
};

/** Radar / spider chart — multi-factor comparison */
const MultiFactorRadar: React.FC<{ data: RadarChartData }> = ({ data }) => {
  if (!data?.labels?.length || !data?.datasets?.length) return null;
  const radarData = data.labels.map((label, li) => {
    const point: Record<string, number | string> = { subject: label };
    data.datasets.forEach((ds) => { point[ds.label] = ds.values[li] ?? 0; });
    return point;
  });
  return (
    <Card variant="outlined">
      <CardContent>
        <Typography variant="subtitle2" sx={{ mb: 2, fontWeight: 600, color: 'text.secondary' }}>
          Multi-Factor Comparison
        </Typography>
        <ResponsiveContainer width="100%" height={260}>
          <RadarChart data={radarData}>
            <PolarGrid stroke="#e2e8f0" />
            <PolarAngleAxis dataKey="subject" tick={{ fontSize: 10, fill: '#64748b' }} />
            <PolarRadiusAxis angle={90} domain={[0, 'auto']} tick={{ fontSize: 9 }} />
            {data.datasets.map((ds, i) => (
              <Radar key={ds.label} name={ds.label} dataKey={ds.label}
                stroke={COLORS[i % COLORS.length]} fill={COLORS[i % COLORS.length]}
                fillOpacity={0.08} strokeWidth={1.5} dot={false} />
            ))}
            <Legend iconType="circle" wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
            <RTooltip formatter={(v: number) => v.toFixed(4)} contentStyle={{ borderRadius: 8, fontSize: 11 }} />
          </RadarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
};

/** Stacked bar — factor contributions per option */
const FactorContributionChart: React.FC<{ data: StackedBarData }> = ({ data }) => {
  if (!data?.options?.length || !data?.factors?.length) return null;
  const chartData = data.options.map((option, i) => {
    const row: Record<string, string | number> = { option };
    data.factors.forEach((factor) => {
      row[factor] = data.contributions[factor]?.[i] ?? 0;
    });
    return row;
  });

  return (
    <Card variant="outlined">
      <CardContent>
        <Typography variant="subtitle2" sx={{ mb: 2, fontWeight: 600, color: 'text.secondary' }}>
          Factor Contribution Breakdown
        </Typography>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 60 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
            <XAxis dataKey="option" tick={{ fontSize: 11, fill: '#64748b' }} angle={-30} textAnchor="end" interval={0} />
            <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
            <RTooltip formatter={(v: number) => v.toFixed(4)} contentStyle={{ borderRadius: 8, fontSize: 11 }} />
            <Legend iconType="square" verticalAlign="top" align="center" wrapperStyle={{ fontSize: 10, paddingBottom: 8 }} />
            {data.factors.map((factor, i) => (
              <Bar key={factor} dataKey={factor} stackId="a" fill={COLORS[i % COLORS.length]} fillOpacity={0.85} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
};

/** Pie / donut — factor weights */
const FactorWeightPie: React.FC<{ data: FactorPieData[] }> = ({ data }) => {
  if (!data?.length) return null;
  const RADIAN = Math.PI / 180;
  const renderLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, value, name }: any) => {
    if (value < 0.06) return null;
    const radius = innerRadius + (outerRadius - innerRadius) * 0.5;
    const x = cx + radius * Math.cos(-midAngle * RADIAN);
    const y = cy + radius * Math.sin(-midAngle * RADIAN);
    return (
      <text x={x} y={y} fill="#fff" textAnchor="middle" dominantBaseline="central" fontSize={10} fontWeight={700}>
        {`${(value * 100).toFixed(0)}%`}
      </text>
    );
  };

  return (
    <Card variant="outlined">
      <CardContent>
        <Typography variant="subtitle2" sx={{ mb: 2, fontWeight: 600, color: 'text.secondary' }}>
          Factor Weight Distribution
        </Typography>
        <ResponsiveContainer width="100%" height={260}>
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" cx="50%" cy="50%"
              innerRadius={55} outerRadius={95} paddingAngle={2} labelLine={false} label={renderLabel}>
              {data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
            </Pie>
            <Legend iconType="circle" wrapperStyle={{ fontSize: 10, paddingTop: 4 }} />
            <RTooltip formatter={(v: number) => `${(v * 100).toFixed(1)}%`} contentStyle={{ borderRadius: 8, fontSize: 11 }} />
          </PieChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
};

/** Confidence interval chart — Monte Carlo */
const ConfidenceIntervalChart: React.FC<{ data: ConfidenceIntervalData }> = ({ data }) => {
  if (!data?.options?.length || !data?.means?.length) return null;
  const chartData = data.options.map((option, i) => ({
    option,
    mean: data.means[i],
    errorBar: [data.means[i] - data.ci_low[i], data.ci_high[i] - data.means[i]],
  }));

  return (
    <Card variant="outlined">
      <CardContent>
        <Typography variant="subtitle2" sx={{ mb: 2, fontWeight: 600, color: 'text.secondary' }}>
          95% Confidence Intervals (Monte Carlo)
        </Typography>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={chartData} margin={{ top: 20, right: 16, left: 0, bottom: 60 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
            <XAxis dataKey="option" tick={{ fontSize: 11, fill: '#64748b' }} angle={-30} textAnchor="end" interval={0} />
            <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
            <RTooltip
              formatter={(v: any) => [Array.isArray(v) ? `±[${v[0].toFixed(4)}, ${v[1].toFixed(4)}]` : v.toFixed(4), '']}
              contentStyle={{ borderRadius: 8, fontSize: 11 }}
            />
            <Bar dataKey="mean" radius={[4, 4, 0, 0]}>
              {chartData.map((_, i) => (
                <Cell key={i} fill={i === 0 ? '#1565c0' : COLORS[i % COLORS.length]} fillOpacity={0.75} />
              ))}
              <ErrorBar dataKey="errorBar" width={6} strokeWidth={2} stroke="#64748b" />
              <LabelList dataKey="mean" content={<CustomBarLabel />} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
};

/** Heatmap — options × factors performance */
const HeatmapChart: React.FC<{ rows: string[]; columns: string[]; values: number[][] }> = ({
  rows, columns, values,
}) => {
  if (!rows?.length || !columns?.length || !values?.length) return null;
  const allVals = values.flat();
  const min = Math.min(...allVals);
  const max = Math.max(...allVals);
  const normalize = (v: number) => max === min ? 0.5 : (v - min) / (max - min);

  const cellColor = (v: number) => {
    const t = normalize(v);
    // Blue gradient: low → #e8f4fd, high → #1565c0
    const r = Math.round(232 - t * (232 - 21));
    const g = Math.round(244 - t * (244 - 101));
    const b = Math.round(253 - t * (253 - 192));
    return `rgb(${r},${g},${b})`;
  };

  return (
    <Card variant="outlined">
      <CardContent>
        <Typography variant="subtitle2" sx={{ mb: 2, fontWeight: 600, color: 'text.secondary' }}>
          Performance Heatmap (Options × Factors)
        </Typography>
        <Box sx={{ overflowX: 'auto' }}>
          <table style={{ borderCollapse: 'collapse', width: '100%', tableLayout: 'auto' }}>
            <thead>
              <tr>
                <th style={{ padding: '6px 10px', textAlign: 'left', fontSize: 11, color: '#64748b', borderBottom: '2px solid #e2e8f0' }}>
                  Option
                </th>
                {columns.map((col) => (
                  <th key={col} style={{ padding: '6px 8px', textAlign: 'center', fontSize: 10, color: '#64748b', borderBottom: '2px solid #e2e8f0', maxWidth: 80, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={row}>
                  <td style={{ padding: '5px 10px', fontSize: 11, fontWeight: 600, color: '#374151', borderBottom: '1px solid #f1f5f9', whiteSpace: 'nowrap' }}>
                    {row}
                  </td>
                  {columns.map((col, j) => {
                    const v = values[i]?.[j] ?? 0;
                    const bg = cellColor(v);
                    const isLight = normalize(v) < 0.55;
                    return (
                      <Tooltip key={col} title={`${row} × ${col}: ${v.toFixed(4)}`} arrow>
                        <td style={{ padding: '5px 8px', textAlign: 'center', fontSize: 10, fontWeight: 700, background: bg, color: isLight ? '#1e293b' : '#fff', borderBottom: '1px solid #f1f5f9', cursor: 'default' }}>
                          {v.toFixed(3)}
                        </td>
                      </Tooltip>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </Box>
      </CardContent>
    </Card>
  );
};

// ─── Main Component ─────────────────────────────────────────────────────────

interface Props {
  barChart?: BarChartData;
  radarChart?: RadarChartData;
  stackedBar?: StackedBarData;
  factorPie?: FactorPieData[];
  confidenceInterval?: ConfidenceIntervalData;
  heatmap?: { rows: string[]; columns: string[]; values: number[][] };
  title?: string;
  compact?: boolean; // show only bar + radar (e.g. within an accordion)
}

const ResultsCharts: React.FC<Props> = ({
  barChart, radarChart, stackedBar, factorPie, confidenceInterval, heatmap, title, compact = false,
}) => {
  if (!barChart && !radarChart && !stackedBar && !factorPie && !confidenceInterval && !heatmap) return null;

  return (
    <Box sx={{ minWidth: 0, overflow: 'hidden' }}>
      {title && (
        <Typography variant="h6" sx={{ mb: 2, fontWeight: 600 }}>{title}</Typography>
      )}

      {/* Row 1: Score bar + Radar */}
      {(barChart || radarChart) && (
        <Grid container spacing={2} sx={{ mb: compact ? 0 : 2 }}>
          {barChart && (
            <Grid item xs={12} md={radarChart ? 6 : 12} sx={{ minWidth: 0 }}>
              <ScoreBarChart data={barChart} />
            </Grid>
          )}
          {radarChart && radarChart.datasets?.length > 0 && (
            <Grid item xs={12} md={barChart ? 6 : 12} sx={{ minWidth: 0 }}>
              <MultiFactorRadar data={radarChart} />
            </Grid>
          )}
        </Grid>
      )}

      {/* Row 2: Stacked bar + Pie (hidden in compact mode) */}
      {!compact && (stackedBar || factorPie) && (
        <Grid container spacing={2} sx={{ mb: 2 }}>
          {stackedBar && stackedBar.factors?.length > 0 && (
            <Grid item xs={12} md={factorPie ? 8 : 12} sx={{ minWidth: 0 }}>
              <FactorContributionChart data={stackedBar} />
            </Grid>
          )}
          {factorPie && factorPie.length > 0 && (
            <Grid item xs={12} md={stackedBar ? 4 : 6} sx={{ minWidth: 0 }}>
              <FactorWeightPie data={factorPie} />
            </Grid>
          )}
        </Grid>
      )}

      {/* Row 3: Confidence intervals (Monte Carlo only) */}
      {!compact && confidenceInterval && (
        <Box sx={{ mb: 2, minWidth: 0 }}>
          <ConfidenceIntervalChart data={confidenceInterval} />
        </Box>
      )}

      {/* Row 4: Heatmap */}
      {!compact && heatmap && heatmap.rows?.length > 0 && heatmap.columns?.length > 0 && (
        <Box sx={{ minWidth: 0 }}>
          <HeatmapChart rows={heatmap.rows} columns={heatmap.columns} values={heatmap.values} />
        </Box>
      )}
    </Box>
  );
};

export default ResultsCharts;
