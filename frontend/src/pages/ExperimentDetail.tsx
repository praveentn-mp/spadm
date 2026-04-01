import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Card, CardContent,
  Chip, CircularProgress, Divider, Grid, Tab, Tabs, Typography,
} from '@mui/material';
import {
  ArrowBack as BackIcon,
  ExpandMore as ExpandMoreIcon,
  PlayArrow as ContinueIcon,
  Download as ExportIcon,
  Add as AddIcon,
  Warning as WarningIcon,
} from '@mui/icons-material';
import { getExperiment, exportExperiment } from '../api/client';
import type { Experiment } from '../types';
import ResultsCharts from '../components/ResultsCharts';
import ComparisonMatrix from '../components/ComparisonMatrix';
import CodeViewer from '../components/CodeViewer';

const STATUS_LABELS: Record<string, { label: string; color: 'default' | 'primary' | 'success' | 'warning' }> = {
  draft:             { label: 'Draft',     color: 'default' },
  factors_generated: { label: 'Analysing', color: 'primary' },
  planning_complete: { label: 'Planning',  color: 'warning' },
  decision_complete: { label: 'Complete',  color: 'success' },
};

const ALGO_ICONS: Record<string, string> = {
  ahp: '⚡', topsis: '🎯', wsm: '⚖️', monte_carlo: '🎲',
};

const ExperimentDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [experiment, setExperiment] = useState<Experiment | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [tab, setTab] = useState(0);

  useEffect(() => {
    if (!id) return;
    getExperiment(id)
      .then(setExperiment)
      .finally(() => setLoading(false));
  }, [id]);

  const handleExport = async () => {
    if (!id) return;
    setExporting(true);
    try {
      const data = await exportExperiment(id);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `spadm-experiment-${id.slice(0, 8)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!experiment) {
    return (
      <Box sx={{ textAlign: 'center', py: 8 }}>
        <Typography variant="h6">Experiment not found.</Typography>
        <Button onClick={() => navigate('/dashboard')} sx={{ mt: 2 }}>← Back to Dashboard</Button>
      </Box>
    );
  }

  const cfg = STATUS_LABELS[experiment.status] || STATUS_LABELS.draft;
  const scenario = experiment.scenario;
  const runs = experiment.decision_runs || [];
  const isResumable = experiment.status !== 'decision_complete';

  // Best overall recommendation (first completed run's top ranked option)
  const topRun = runs.find((r) => r.status === 'completed' && r.result?.rankings?.length);
  const topOption = topRun?.result?.rankings?.[0]?.option;

  return (
    <Box>
      {/* Header */}
      <Box sx={{ mb: 3 }}>
        <Button startIcon={<BackIcon />} onClick={() => navigate('/dashboard')} sx={{ mb: 1, color: 'text.secondary' }}>
          Back to Dashboard
        </Button>
        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2, flexWrap: 'wrap' }}>
          <Box sx={{ flex: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 1, flexWrap: 'wrap' }}>
              <Typography variant="h4" sx={{ fontWeight: 700 }}>{experiment.title}</Typography>
              <Chip label={cfg.label} color={cfg.color} />
            </Box>
            {experiment.description && (
              <Typography variant="body1" sx={{ color: 'text.secondary', mb: 1 }}>
                {experiment.description}
              </Typography>
            )}
            {/* Config chips */}
            {experiment.config && (
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 1 }}>
                {experiment.config.domain && <Chip label={experiment.config.domain} size="small" variant="outlined" />}
                {experiment.config.risk_tolerance && <Chip label={`Risk: ${experiment.config.risk_tolerance}`} size="small" variant="outlined" />}
                {experiment.config.decision_type && <Chip label={experiment.config.decision_type} size="small" variant="outlined" />}
                {experiment.config.time_horizon && <Chip label={`Horizon: ${experiment.config.time_horizon}`} size="small" variant="outlined" />}
              </Box>
            )}
            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                Created {new Date(experiment.created_at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
              </Typography>
              {scenario && (
                <>
                  <Typography variant="caption" sx={{ color: 'text.secondary' }}>·</Typography>
                  <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                    {scenario.factors?.length || 0} factors · {scenario.options?.length || 0} options
                  </Typography>
                </>
              )}
              {runs.length > 0 && (
                <>
                  <Typography variant="caption" sx={{ color: 'text.secondary' }}>·</Typography>
                  <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                    {runs.length} decision run{runs.length > 1 ? 's' : ''}
                  </Typography>
                </>
              )}
            </Box>
          </Box>
          {/* Action buttons */}
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            {isResumable && (
              <Button
                variant="contained"
                startIcon={<ContinueIcon />}
                onClick={() => navigate(`/experiments/${id}/edit`)}
              >
                Continue
              </Button>
            )}
            <Button
              variant="outlined"
              startIcon={<ExportIcon />}
              onClick={handleExport}
              disabled={exporting}
            >
              {exporting ? 'Exporting…' : 'Export'}
            </Button>
            <Button variant="outlined" startIcon={<AddIcon />} onClick={() => navigate('/experiments/new')}>
              New
            </Button>
          </Box>
        </Box>
      </Box>

      {/* Tabs */}
      <Card sx={{ mb: 3 }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ borderBottom: '1px solid #e2e8f0', px: 2 }}>
          <Tab label="Overview" />
          <Tab label="Scenario Analysis" disabled={!scenario} />
          <Tab label={`Decision Runs (${runs.length})`} disabled={runs.length === 0} />
        </Tabs>
      </Card>

      {/* ── Tab 0: Overview ─────────────────────────────────────────────── */}
      {tab === 0 && (
        <Grid container spacing={3}>
          <Grid item xs={12} md={8}>
            <Card>
              <CardContent sx={{ p: 3 }}>
                <Typography variant="h6" sx={{ fontWeight: 600, mb: 2 }}>Use Case Description</Typography>
                <Typography variant="body1" sx={{ color: 'text.secondary', lineHeight: 1.8 }}>
                  {experiment.use_case_details || experiment.description || 'No description provided.'}
                </Typography>

                {scenario && (
                  <>
                    <Divider sx={{ my: 3 }} />
                    <Typography variant="h6" sx={{ fontWeight: 600, mb: 2 }}>Factors & Options</Typography>
                    <Grid container spacing={2}>
                      <Grid item xs={12} sm={6}>
                        <Typography variant="subtitle2" sx={{ mb: 1, color: 'text.secondary' }}>Evaluation Factors</Typography>
                        {scenario.factors?.map((f, i) => (
                          <Box key={i} sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, mb: 1 }}>
                            <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: '#1565c0', mt: 0.8, flexShrink: 0 }} />
                            <Box>
                              <Typography variant="body2" sx={{ fontWeight: 600 }}>{f.name}</Typography>
                              <Typography variant="caption" sx={{ color: 'text.secondary' }}>{f.description}</Typography>
                            </Box>
                          </Box>
                        ))}
                      </Grid>
                      <Grid item xs={12} sm={6}>
                        <Typography variant="subtitle2" sx={{ mb: 1, color: 'text.secondary' }}>Decision Options</Typography>
                        {scenario.options?.map((o, i) => (
                          <Box key={i} sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, mb: 1 }}>
                            <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: '#7c3aed', mt: 0.8, flexShrink: 0 }} />
                            <Box>
                              <Typography variant="body2" sx={{ fontWeight: 600 }}>{o.name}</Typography>
                              <Typography variant="caption" sx={{ color: 'text.secondary' }}>{o.description}</Typography>
                            </Box>
                          </Box>
                        ))}
                      </Grid>
                    </Grid>
                  </>
                )}
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12} md={4}>
            <Card>
              <CardContent sx={{ p: 3 }}>
                <Typography variant="h6" sx={{ fontWeight: 600, mb: 2 }}>Summary</Typography>
                {[
                  { label: 'Status', value: cfg.label },
                  { label: 'Factors', value: scenario?.factors?.length ?? 0 },
                  { label: 'Options', value: scenario?.options?.length ?? 0 },
                  { label: 'Decision Runs', value: runs.length },
                  { label: 'Completed Runs', value: runs.filter((r) => r.status === 'completed').length },
                ].map(({ label, value }) => (
                  <Box key={label} sx={{ display: 'flex', justifyContent: 'space-between', py: 1.25, borderBottom: '1px solid #f1f5f9' }}>
                    <Typography variant="body2" sx={{ color: 'text.secondary' }}>{label}</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{String(value)}</Typography>
                  </Box>
                ))}
                {topOption && (
                  <Box sx={{ mt: 2, p: 2, bgcolor: '#eff6ff', borderRadius: 2 }}>
                    <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>Top Recommendation</Typography>
                    <Typography variant="subtitle1" sx={{ fontWeight: 700, color: '#1565c0' }}>
                      🏆 {topOption}
                    </Typography>
                    <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                      via {topRun?.algorithm?.toUpperCase().replace('_', ' ')}
                    </Typography>
                  </Box>
                )}
                {isResumable && (
                  <Button
                    fullWidth
                    variant="contained"
                    startIcon={<ContinueIcon />}
                    sx={{ mt: 2 }}
                    onClick={() => navigate(`/experiments/${id}/edit`)}
                  >
                    Continue Experiment
                  </Button>
                )}
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}

      {/* ── Tab 1: Scenario Analysis ────────────────────────────────────── */}
      {tab === 1 && scenario && (
        <Box>
          {/* Weighted results charts */}
          {scenario.weighted_scores && (
            <Card sx={{ mb: 3 }}>
              <CardContent sx={{ p: 3 }}>
                <Typography variant="h6" sx={{ fontWeight: 600, mb: 3 }}>Weighted Analysis</Typography>
                <ResultsCharts
                  barChart={scenario.weighted_scores.chart_data?.bar_chart}
                  radarChart={scenario.weighted_scores.chart_data?.radar_chart}
                  stackedBar={scenario.weighted_scores.chart_data?.stacked_bar}
                  factorPie={scenario.weighted_scores.chart_data?.factor_pie}
                  heatmap={scenario.weighted_scores.chart_data?.heatmap
                    ? {
                        rows: scenario.weighted_scores.chart_data.heatmap.rows,
                        columns: scenario.weighted_scores.chart_data.heatmap.columns,
                        values: scenario.weighted_scores.chart_data.heatmap.values,
                      }
                    : undefined}
                />
                <Divider sx={{ my: 3 }} />
                <Typography variant="subtitle2" sx={{ mb: 1.5, color: 'text.secondary' }}>Factor Weights</Typography>
                <Grid container spacing={1.5}>
                  {Object.entries(scenario.weighted_scores.factor_weights || {}).map(([factor, weight]) => (
                    <Grid item xs={12} sm={6} key={factor}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                        <Typography variant="body2" sx={{ flex: 1 }}>{factor}</Typography>
                        <Box sx={{ width: 100, bgcolor: '#e2e8f0', borderRadius: 1, height: 6 }}>
                          <Box sx={{ width: `${(weight as number) * 100}%`, height: '100%', bgcolor: '#1565c0', borderRadius: 1 }} />
                        </Box>
                        <Typography variant="caption" sx={{ fontWeight: 700, minWidth: 36, textAlign: 'right' }}>
                          {((weight as number) * 100).toFixed(1)}%
                        </Typography>
                      </Box>
                    </Grid>
                  ))}
                </Grid>

                {/* Consistency ratio */}
                {scenario.weighted_scores.consistency_ratio !== undefined && (
                  <Box sx={{ mt: 2 }}>
                    <Chip
                      size="small"
                      label={`Consistency Ratio: ${scenario.weighted_scores.consistency_ratio.toFixed(4)}`}
                      color={scenario.weighted_scores.consistency_ratio < 0.1 ? 'success' : 'warning'}
                      variant="outlined"
                    />
                  </Box>
                )}

                {/* Rankings */}
                {scenario.weighted_scores.rankings?.length > 0 && (
                  <>
                    <Divider sx={{ my: 3 }} />
                    <Typography variant="subtitle2" sx={{ mb: 1.5, color: 'text.secondary' }}>Option Rankings (Scenario Analysis)</Typography>
                    {scenario.weighted_scores.rankings.map((r, i) => (
                      <Box
                        key={r.option}
                        sx={{
                          display: 'flex', alignItems: 'center', gap: 2, p: 1.25, mb: 1,
                          borderRadius: 2, bgcolor: i === 0 ? '#eff6ff' : '#fafafa',
                          border: '1px solid', borderColor: i === 0 ? '#bfdbfe' : '#e2e8f0',
                        }}
                      >
                        <Box sx={{
                          width: 26, height: 26, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                          bgcolor: i === 0 ? '#1565c0' : '#e2e8f0', color: i === 0 ? '#fff' : '#64748b', fontWeight: 700, fontSize: '0.75rem',
                        }}>
                          {r.rank}
                        </Box>
                        <Typography variant="body2" sx={{ flex: 1, fontWeight: i === 0 ? 700 : 400 }}>
                          {r.option} {i === 0 && '🏆'}
                        </Typography>
                        <Typography variant="body2" sx={{ fontWeight: 700, color: i === 0 ? '#1565c0' : '#64748b' }}>
                          {r.score.toFixed(4)}
                        </Typography>
                      </Box>
                    ))}
                  </>
                )}
              </CardContent>
            </Card>
          )}

          {/* Factor Comparison Matrix */}
          {scenario.factor_comparison_matrix && (
            <Card sx={{ mb: 3 }}>
              <CardContent sx={{ p: 3 }}>
                <Typography variant="h6" sx={{ fontWeight: 600, mb: 2 }}>Factor Comparison Matrix</Typography>
                <ComparisonMatrix
                  items={scenario.factors?.map((f) => f.name) || []}
                  matrix={scenario.factor_comparison_matrix}
                  onChange={() => {}}
                  readOnly
                />
              </CardContent>
            </Card>
          )}

          {/* Option Comparison Matrices */}
          {scenario.option_comparison_matrices && Object.keys(scenario.option_comparison_matrices).length > 0 && (
            <Card sx={{ mb: 3 }}>
              <CardContent sx={{ p: 3 }}>
                <Typography variant="h6" sx={{ fontWeight: 600, mb: 2 }}>Option Comparison Matrices</Typography>
                {Object.entries(scenario.option_comparison_matrices).map(([factorName, matrix]) => (
                  <Box key={factorName} sx={{ mb: 3 }}>
                    <Typography variant="subtitle2" sx={{ mb: 1.5, color: 'text.secondary' }}>{factorName}</Typography>
                    <ComparisonMatrix
                      items={scenario.options?.map((o) => o.name) || []}
                      matrix={matrix}
                      onChange={() => {}}
                      readOnly
                    />
                  </Box>
                ))}
              </CardContent>
            </Card>
          )}
        </Box>
      )}

      {/* ── Tab 2: Decision Runs ─────────────────────────────────────────── */}
      {tab === 2 && (
        <Box>
          {runs.map((run, idx) => (
            <Accordion key={run.id} defaultExpanded={idx === 0} sx={{ mb: 2, borderRadius: '12px !important', overflow: 'hidden' }}>
              <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ bgcolor: '#fafafa' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, width: '100%' }}>
                  <Typography sx={{ fontSize: 24 }}>{ALGO_ICONS[run.algorithm] || '📊'}</Typography>
                  <Box sx={{ flex: 1 }}>
                    <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                      {run.algorithm.toUpperCase().replace(/_/g, ' ')}
                    </Typography>
                    <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                      {run.algorithm_description}
                    </Typography>
                  </Box>
                  <Chip
                    label={run.status}
                    color={run.status === 'completed' ? 'success' : 'error'}
                    size="small"
                    sx={{ mr: 2 }}
                  />
                </Box>
              </AccordionSummary>
              <AccordionDetails sx={{ p: 3 }}>
                {/* Warnings */}
                {run.result?._warnings?.map((w, i) => (
                  <Alert key={i} severity="warning" icon={<WarningIcon />} sx={{ mb: 2 }}>
                    {w}
                  </Alert>
                ))}

                {/* Error detail for failed runs */}
                {run.status === 'failed' && run.error_detail && (
                  <Alert severity="error" sx={{ mb: 2 }}>
                    <Typography variant="subtitle2" sx={{ mb: 0.5 }}>Execution Failed</Typography>
                    <Typography variant="body2" component="pre" sx={{ whiteSpace: 'pre-wrap', fontFamily: 'monospace', fontSize: 11 }}>
                      {run.error_detail}
                    </Typography>
                  </Alert>
                )}

                {run.result && (
                  <>
                    {/* Rankings */}
                    <Box sx={{ mb: 3 }}>
                      <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 2 }}>Rankings</Typography>
                      {run.result.rankings?.map((r, i) => (
                        <Box
                          key={r.option}
                          sx={{
                            display: 'flex', alignItems: 'center', gap: 2, p: 1.5, mb: 1,
                            borderRadius: 2, bgcolor: i === 0 ? '#eff6ff' : '#fafafa',
                            border: '1px solid', borderColor: i === 0 ? '#bfdbfe' : '#e2e8f0',
                          }}
                        >
                          <Box sx={{
                            width: 28, height: 28, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                            bgcolor: i === 0 ? '#1565c0' : '#e2e8f0', color: i === 0 ? '#fff' : '#64748b', fontWeight: 700, fontSize: '0.8rem',
                          }}>
                            {r.rank}
                          </Box>
                          <Typography variant="body2" sx={{ flex: 1, fontWeight: i === 0 ? 700 : 400 }}>
                            {r.option} {i === 0 && '🏆'}
                          </Typography>
                          {r.win_rate !== undefined && (
                            <Typography variant="caption" sx={{ color: 'text.secondary', mr: 1 }}>
                              {(r.win_rate * 100).toFixed(1)}% win rate
                            </Typography>
                          )}
                          <Typography variant="body2" sx={{ fontWeight: 700, color: i === 0 ? '#1565c0' : '#64748b' }}>
                            {r.score.toFixed(4)}
                          </Typography>
                        </Box>
                      ))}
                    </Box>

                    {/* Summary */}
                    <Box sx={{ p: 2, bgcolor: '#f0fdf4', borderRadius: 2, border: '1px solid #bbf7d0', mb: 3 }}>
                      <Typography variant="body2" sx={{ color: '#166534' }}>📋 {run.result.summary}</Typography>
                    </Box>

                    {/* AHP-specific stats */}
                    {(run.result.consistency_ratio !== undefined || run.result.num_simulations !== undefined) && (
                      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 3 }}>
                        {run.result.consistency_ratio !== undefined && (
                          <Chip
                            size="small"
                            label={`CR: ${run.result.consistency_ratio.toFixed(4)}`}
                            color={run.result.consistency_ratio < 0.1 ? 'success' : 'warning'}
                            variant="outlined"
                          />
                        )}
                        {run.result.num_simulations !== undefined && (
                          <Chip size="small" label={`${run.result.num_simulations.toLocaleString()} simulations`} variant="outlined" />
                        )}
                      </Box>
                    )}

                    {/* Monte Carlo confidence intervals table */}
                    {run.result.confidence_intervals && run.result.confidence_intervals.length > 0 && (
                      <Card variant="outlined" sx={{ mb: 3 }}>
                        <CardContent>
                          <Typography variant="subtitle2" sx={{ mb: 1.5, fontWeight: 600, color: 'text.secondary' }}>
                            Confidence Intervals
                          </Typography>
                          {run.result.confidence_intervals.map((ci) => (
                            <Box key={ci.option} sx={{ display: 'flex', alignItems: 'center', gap: 2, py: 0.75, borderBottom: '1px solid #f1f5f9' }}>
                              <Typography variant="body2" sx={{ flex: 1 }}>{ci.option}</Typography>
                              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                                Mean: {ci.mean.toFixed(4)} · CI: [{ci.ci_low.toFixed(4)}, {ci.ci_high.toFixed(4)}]
                                {ci.std !== undefined ? ` · σ: ${ci.std.toFixed(4)}` : ''}
                              </Typography>
                            </Box>
                          ))}
                        </CardContent>
                      </Card>
                    )}

                    {/* Charts */}
                    <ResultsCharts
                      barChart={run.result.chart_data?.bar_chart}
                      radarChart={run.result.chart_data?.radar_chart}
                      stackedBar={run.result.chart_data?.stacked_bar}
                      confidenceInterval={run.result.chart_data?.confidence_interval}
                    />

                    <Divider sx={{ my: 2 }} />
                  </>
                )}
                <CodeViewer code={run.generated_code} rawOutput={run.raw_output} />
              </AccordionDetails>
            </Accordion>
          ))}
        </Box>
      )}
    </Box>
  );
};

export default ExperimentDetail;
