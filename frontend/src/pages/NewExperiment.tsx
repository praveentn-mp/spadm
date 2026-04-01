import React, { useState, useCallback, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Alert, Box, Button, Card, CardActionArea, CardContent, Chip, CircularProgress,
  Divider, FormControl, Grid, IconButton, InputLabel, MenuItem, Select,
  Slider, Step, StepLabel, Stepper, Tab, Tabs, TextField, Tooltip, Typography,
} from '@mui/material';
import {
  Add as AddIcon,
  AutoAwesome as AIIcon,
  CheckCircle as CheckIcon,
  Close as CloseIcon,
  EmojiObjects as LightbulbIcon,
  Refresh as RefreshIcon,
  PlayArrow as RunIcon,
  ArrowBack as BackIcon,
  ArrowForward as NextIcon,
  BarChart as ChartIcon,
  Download as DownloadIcon,
  Business as BusinessIcon,
  Warning as WarningIcon,
} from '@mui/icons-material';
import {
  createExperiment, generateFactors, generateUseCase, saveScenario,
  autoFillWeights, getAlgorithms, generateCode, runDecision,
  getExperiment, updateExperiment, exportExperiment,
} from '../api/client';
import type { Factor, Option, Algorithm, DecisionRun, WeightedScores, ExperimentConfig } from '../types';
import ComparisonMatrix from '../components/ComparisonMatrix';
import ResultsCharts from '../components/ResultsCharts';
import CodeViewer from '../components/CodeViewer';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function initMatrix(n: number): number[][] {
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))
  );
}

const ALGO_ICONS: Record<string, string> = {
  ahp: '⚡', topsis: '🎯', wsm: '⚖️', monte_carlo: '🎲',
  vikor: '📐', electre: '🔬', promethee: '📊', anp: '🕸️',
  maut: '🧮', saw: '📏', dea: '📈',
};

const STATUS_TO_STEP: Record<string, number> = {
  draft: 0,
  factors_generated: 1,
  planning_complete: 4,
  decision_complete: 5,
};

const STEP_LABELS = [
  'Describe Use Case', 'Factors & Options', 'Factor Importance',
  'Option Evaluation', 'Scenario Results', 'Decision Making',
];

const STEP_INFO = [
  {
    title: 'Tell us about your decision',
    description: 'Describe the decision challenge you want to analyse. Be specific — the AI will use this to identify evaluation criteria and alternatives.',
    tip: 'Include context: who is affected, constraints, and what outcome you are optimising for.',
  },
  {
    title: 'AI-generated factors & options',
    description: 'The AI has analysed your use case and suggested evaluation factors (criteria) and decision options (alternatives). Review and customise them.',
    tip: 'Factors are criteria you evaluate each option against. Options are alternatives you are choosing between.',
  },
  {
    title: 'Compare factor importance',
    description: 'For each pair of factors, indicate how much more important one is relative to the other using the 1–9 scale.',
    tip: 'Only fill the upper triangle — the lower auto-fills with reciprocals. 1 = equally important, 9 = extremely more important.',
  },
  {
    title: 'Evaluate options per factor',
    description: 'For each factor, compare how well each option performs relative to the others using the same 1–9 scale.',
    tip: 'Use "Auto-fill All with AI" to get AI-suggested values instantly.',
  },
  {
    title: 'Scenario analysis results',
    description: 'Your weighted AHP scenario analysis results. The charts reveal multi-factor performance and factor contributions.',
    tip: 'A higher score means the option performs better across all weighted criteria. Continue to run decision algorithms.',
  },
  {
    title: 'Run decision algorithms',
    description: 'Select an algorithm, generate code, and execute it. The system computes data-driven recommendations from your scenario.',
    tip: 'You can run multiple algorithms and compare their recommendations. All results are saved.',
  },
];

// ─── Component ────────────────────────────────────────────────────────────────

const NewExperiment: React.FC = () => {
  const navigate = useNavigate();
  const { id: editId } = useParams<{ id: string }>();
  const isEditing = Boolean(editId);

  // Core state
  const [step, setStep] = useState(0);
  const [experimentId, setExperimentId] = useState<string | null>(editId || null);
  const [loadingExperiment, setLoadingExperiment] = useState(isEditing);

  // Step 0 — Use case
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  // Step 0 — Config
  const [numFactors, setNumFactors] = useState(5);
  const [numOptions, setNumOptions] = useState(5);
  const [domain, setDomain] = useState('');
  const [riskTolerance, setRiskTolerance] = useState<string>('');
  const [decisionType, setDecisionType] = useState<string>('');

  // Step 1
  const [factors, setFactors] = useState<Factor[]>([]);
  const [options, setOptions] = useState<Option[]>([]);
  const [newFactor, setNewFactor] = useState('');
  const [newOption, setNewOption] = useState('');

  // Steps 2–3
  const [factorMatrix, setFactorMatrix] = useState<number[][]>([]);
  const [optionMatrices, setOptionMatrices] = useState<Record<string, number[][]>>({});
  const [activeFactorTab, setActiveFactorTab] = useState(0);

  // Step 4
  const [weightedScores, setWeightedScores] = useState<WeightedScores | null>(null);

  // Step 5
  const [algorithms, setAlgorithms] = useState<Algorithm[]>([]);
  const [selectedAlgo, setSelectedAlgo] = useState<string | null>(null);
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [generatedAlgo, setGeneratedAlgo] = useState<string | null>(null);
  const [codeReady, setCodeReady] = useState(false);
  const [decisionRuns, setDecisionRuns] = useState<DecisionRun[]>([]);

  // UI states
  const [loading, setLoading] = useState(false);
  const [autoFilling, setAutoFilling] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [running, setRunning] = useState(false);
  const [generatingUseCase, setGeneratingUseCase] = useState(false);
  const [error, setError] = useState('');

  // ── Matrix initialisation
  const initMatrices = useCallback((f: Factor[], o: Option[]) => {
    setFactorMatrix(initMatrix(f.length));
    const om: Record<string, number[][]> = {};
    f.forEach((factor) => { om[factor.name] = initMatrix(o.length); });
    setOptionMatrices(om);
  }, []);

  // ── Load existing experiment when editing
  useEffect(() => {
    if (!editId) return;
    setLoadingExperiment(true);
    getExperiment(editId)
      .then((exp) => {
        setExperimentId(exp.id);
        setTitle(exp.title);
        setDescription(exp.use_case_details || exp.description || '');

        // Restore config
        if (exp.config) {
          if (exp.config.num_factors) setNumFactors(exp.config.num_factors);
          if (exp.config.num_options) setNumOptions(exp.config.num_options);
          if (exp.config.domain) setDomain(exp.config.domain);
          if (exp.config.risk_tolerance) setRiskTolerance(exp.config.risk_tolerance);
          if (exp.config.decision_type) setDecisionType(exp.config.decision_type);
        }

        const scenario = exp.scenario;
        if (scenario) {
          const f = scenario.factors || [];
          const o = scenario.options || [];
          setFactors(f);
          setOptions(o);

          if (scenario.factor_comparison_matrix) {
            setFactorMatrix(scenario.factor_comparison_matrix);
          } else {
            initMatrices(f, o);
          }
          if (scenario.option_comparison_matrices) {
            setOptionMatrices(scenario.option_comparison_matrices);
          }
          if (scenario.weighted_scores) {
            setWeightedScores(scenario.weighted_scores);
          }
        }

        // Decision runs
        if (exp.decision_runs?.length) {
          setDecisionRuns(exp.decision_runs);
        }

        // Jump to appropriate step
        const targetStep = STATUS_TO_STEP[exp.status] ?? 0;
        setStep(targetStep);

        // Load algorithms if at decision step
        if (exp.status === 'decision_complete' || exp.status === 'planning_complete') {
          getAlgorithms(editId).then((r) => setAlgorithms(r.algorithms)).catch(() => {});
        }
      })
      .catch(() => setError('Failed to load experiment.'))
      .finally(() => setLoadingExperiment(false));
  }, [editId, initMatrices]);

  // ── Step 0 → 1: Create experiment & generate factors
  const handleAnalyse = async () => {
    if (!title.trim()) { setError('Please enter a title.'); return; }
    if (!description.trim()) { setError('Please describe the use case.'); return; }
    setError(''); setLoading(true);
    try {
      const config: ExperimentConfig = {
        num_factors: numFactors,
        num_options: numOptions,
        domain: domain || undefined,
        risk_tolerance: riskTolerance as ExperimentConfig['risk_tolerance'] || undefined,
        decision_type: decisionType as ExperimentConfig['decision_type'] || undefined,
      };

      let expId = experimentId;
      if (!expId) {
        const exp = await createExperiment({ title, description, use_case_details: description, config });
        expId = exp.id;
        setExperimentId(expId);
      } else {
        await updateExperiment(expId, { title, description: description, use_case_details: description, config });
      }

      const result = await generateFactors(expId!, numFactors, numOptions, {
        domain: domain || undefined,
        risk_tolerance: riskTolerance || undefined,
        decision_type: decisionType || undefined,
      });
      setFactors(result.factors);
      setOptions(result.options);
      initMatrices(result.factors, result.options);
      setStep(1);
    } catch {
      setError('Failed to generate factors. Check that the backend is running.');
    } finally {
      setLoading(false);
    }
  };

  // ── AI Use Case generation
  const handleGenerateUseCase = async () => {
    setGeneratingUseCase(true); setError('');
    try {
      const result = await generateUseCase(domain || undefined, 'medium');
      setTitle(result.title);
      setDescription(result.use_case_details);
    } catch {
      setError('Failed to generate use case. Check that the backend is running.');
    } finally {
      setGeneratingUseCase(false);
    }
  };

  // ── Factor / option management
  const addFactor = () => {
    if (!newFactor.trim()) return;
    const f = [...factors, { name: newFactor.trim(), description: '' }];
    setFactors(f); setNewFactor(''); initMatrices(f, options);
  };
  const removeFactor = (i: number) => {
    const f = factors.filter((_, idx) => idx !== i);
    setFactors(f); initMatrices(f, options);
  };
  const addOption = () => {
    if (!newOption.trim()) return;
    const o = [...options, { name: newOption.trim(), description: '' }];
    setOptions(o); setNewOption(''); initMatrices(factors, o);
  };
  const removeOption = (i: number) => {
    const o = options.filter((_, idx) => idx !== i);
    setOptions(o); initMatrices(factors, o);
  };

  const handleRegenerate = async () => {
    if (!experimentId) return;
    setLoading(true);
    try {
      const result = await generateFactors(experimentId, numFactors, numOptions, {
        domain: domain || undefined,
        risk_tolerance: riskTolerance || undefined,
        decision_type: decisionType || undefined,
      });
      setFactors(result.factors); setOptions(result.options);
      initMatrices(result.factors, result.options);
    } catch { setError('Regeneration failed.'); }
    finally { setLoading(false); }
  };

  const handleAutoFill = async () => {
    if (!experimentId) return;
    setAutoFilling(true);
    try {
      const result = await autoFillWeights(experimentId, factors, options);
      setFactorMatrix(result.factor_comparison_matrix);
      setOptionMatrices(result.option_comparison_matrices);
    } catch { setError('Auto-fill failed.'); }
    finally { setAutoFilling(false); }
  };

  // ── Save scenario → compute weighted scores
  const handleSaveScenario = async () => {
    if (!experimentId) return;
    setLoading(true); setError('');
    try {
      const scenario = await saveScenario(experimentId, {
        factors, options, factor_comparison_matrix: factorMatrix, option_comparison_matrices: optionMatrices,
      });
      setWeightedScores(scenario.weighted_scores);
      const algoResp = await getAlgorithms(experimentId);
      setAlgorithms(algoResp.algorithms);
      setStep(4);
    } catch { setError('Failed to save scenario.'); }
    finally { setLoading(false); }
  };

  // ── Generate code (LLM, preview only)
  const handleGenerateCode = async () => {
    if (!experimentId || !selectedAlgo) return;
    setGenerating(true); setError('');
    setGeneratedCode(null); setCodeReady(false);
    try {
      const resp = await generateCode(experimentId, selectedAlgo);
      setGeneratedCode(resp.code);
      setGeneratedAlgo(resp.algorithm);
      setCodeReady(true);
    } catch { setError('Code generation failed. Check that the backend is running.'); }
    finally { setGenerating(false); }
  };

  // ── Execute code
  const handleExecuteCode = async () => {
    if (!experimentId || !selectedAlgo || !generatedCode) return;
    setRunning(true); setError('');
    try {
      const run = await runDecision(experimentId, selectedAlgo, generatedCode);
      setDecisionRuns((prev) => [run, ...prev]);
      setCodeReady(false);
      if (run.status === 'failed' || run.error_detail) {
        setError(
          run.error_detail
            ? `Execution issue: ${run.error_detail}`
            : 'Algorithm execution failed — see Technical Details below.'
        );
      }
    } catch { setError('Algorithm execution failed.'); }
    finally { setRunning(false); }
  };

  const handleChangeAlgo = () => {
    setGeneratedCode(null); setCodeReady(false); setGeneratedAlgo(null);
  };

  // ── Export
  const handleExport = async () => {
    if (!experimentId) return;
    try {
      const data = await exportExperiment(experimentId);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${title.replace(/\s+/g, '_')}_export.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch { setError('Export failed.'); }
  };

  // ── Navigation
  const canNext = (): boolean => {
    if (step === 1) return factors.length >= 2 && options.length >= 2;
    return true;
  };
  const goNext = () => {
    if (step === 3) { handleSaveScenario(); return; }
    if (step < 5) setStep(step + 1);
  };
  const goBack = () => { if (step > 0) setStep(step - 1); };

  // ─── Loading state when resuming
  if (loadingExperiment) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', py: 10, gap: 2 }}>
        <CircularProgress />
        <Typography color="text.secondary">Loading experiment…</Typography>
      </Box>
    );
  }

  const renderStepInfo = () => {
    const info = STEP_INFO[step];
    return (
      <Box sx={{ mb: 3, p: 2.5, bgcolor: '#eff6ff', borderRadius: 2, border: '1px solid #bfdbfe', display: 'flex', gap: 1.5 }}>
        <LightbulbIcon sx={{ color: '#1565c0', mt: 0.25, flexShrink: 0 }} />
        <Box>
          <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#1e3a8a', mb: 0.25 }}>{info.title}</Typography>
          <Typography variant="body2" sx={{ color: '#1e40af' }}>{info.description}</Typography>
          <Typography variant="caption" sx={{ color: '#3b82f6', mt: 0.5, display: 'block' }}>💡 {info.tip}</Typography>
        </Box>
      </Box>
    );
  };

  // ──────────────────────────────────────────────────────────────────────────
  return (
    <Box>
      {/* Header */}
      <Box sx={{ mb: 3 }}>
        <Button startIcon={<BackIcon />} onClick={() => navigate('/dashboard')} sx={{ mb: 1, color: 'text.secondary' }}>
          Back to Dashboard
        </Button>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
          <Box sx={{ flex: 1 }}>
            <Typography variant="h4" sx={{ fontWeight: 700 }}>
              {isEditing ? 'Continue Experiment' : 'New Experiment'}
            </Typography>
            <Typography variant="subtitle1">AI-powered scenario planning & decision making</Typography>
          </Box>
          {experimentId && step >= 4 && (
            <Button variant="outlined" startIcon={<DownloadIcon />} onClick={handleExport} size="small">
              Export
            </Button>
          )}
        </Box>
      </Box>

      {/* Stepper */}
      <Card sx={{ mb: 3, p: 2 }}>
        <Stepper activeStep={step} alternativeLabel>
          {STEP_LABELS.map((label, i) => (
            <Step key={label} completed={i < step}>
              <StepLabel
                StepIconProps={{ sx: { fontSize: 28 } }}
                sx={{ cursor: i < step ? 'pointer' : 'default' }}
                onClick={() => { if (i < step) setStep(i); }}
              >
                <Typography variant="caption" sx={{ fontWeight: step === i ? 700 : 500, lineHeight: 1.3, display: 'block', textAlign: 'center' }}>
                  {label}
                </Typography>
              </StepLabel>
            </Step>
          ))}
        </Stepper>
      </Card>

      {error && (
        <Alert severity={error.includes('Warning') || error.includes('issue') ? 'warning' : 'error'} sx={{ mb: 2 }} onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      {/* ── STEP 0: Describe Use Case ──────────────────────────────────────── */}
      {step === 0 && (
        <Card>
          <CardContent sx={{ p: 4 }}>
            {renderStepInfo()}

            {/* AI Scenario Generator */}
            <Box sx={{ mb: 3, p: 2.5, bgcolor: '#f0f9ff', borderRadius: 2, border: '1px solid #bae6fd' }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1 }}>
                <BusinessIcon sx={{ color: '#0284c7' }} />
                <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#0c4a6e' }}>
                  Generate Scenario with AI
                </Typography>
              </Box>
              <Typography variant="body2" sx={{ color: '#0369a1', mb: 2 }}>
                Let the AI create a realistic enterprise B2B consulting scenario planning problem. You can then edit it or use it as-is.
              </Typography>
              <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                <TextField
                  size="small" label="Industry / Domain (optional)"
                  value={domain} onChange={(e) => setDomain(e.target.value)}
                  placeholder="e.g. Supply Chain, Digital Transformation, M&A"
                  sx={{ flex: 1, minWidth: 220 }}
                />
                <Button
                  variant="outlined" startIcon={generatingUseCase ? <CircularProgress size={16} color="inherit" /> : <AIIcon />}
                  onClick={handleGenerateUseCase} disabled={generatingUseCase}
                  sx={{ color: '#0284c7', borderColor: '#0284c7', '&:hover': { borderColor: '#0369a1' } }}
                >
                  {generatingUseCase ? 'Generating…' : 'Generate Scenario'}
                </Button>
              </Box>
            </Box>

            <Divider sx={{ my: 3 }} />

            <Grid container spacing={3}>
              <Grid item xs={12}>
                <TextField
                  fullWidth label="Experiment Title" required
                  value={title} onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Global Manufacturing Network Optimisation"
                  helperText="A short, descriptive name for this experiment"
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  fullWidth multiline rows={6} label="Describe your use case" required
                  value={description} onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the decision problem, business context, constraints, stakeholders, and what success looks like…"
                  helperText={`${description.length} characters · Aim for 100–500 characters for best results`}
                />
              </Grid>

              {/* Configuration inputs */}
              <Grid item xs={12}>
                <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 2, color: 'text.secondary' }}>
                  Analysis Configuration
                </Typography>
              </Grid>

              <Grid item xs={12} sm={6}>
                <Typography variant="body2" gutterBottom>
                  Number of Factors (Criteria): <strong>{numFactors}</strong>
                </Typography>
                <Slider
                  value={numFactors} onChange={(_, v) => setNumFactors(v as number)}
                  min={2} max={15} step={1} marks={[{value:2,label:'2'},{value:8,label:'8'},{value:15,label:'15'}]}
                  sx={{ color: '#1565c0' }}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <Typography variant="body2" gutterBottom>
                  Number of Options (Alternatives): <strong>{numOptions}</strong>
                </Typography>
                <Slider
                  value={numOptions} onChange={(_, v) => setNumOptions(v as number)}
                  min={2} max={15} step={1} marks={[{value:2,label:'2'},{value:8,label:'8'},{value:15,label:'15'}]}
                  sx={{ color: '#7c3aed' }}
                />
              </Grid>

              <Grid item xs={12} sm={4}>
                <FormControl fullWidth size="small">
                  <InputLabel>Risk Tolerance</InputLabel>
                  <Select value={riskTolerance} onChange={(e) => setRiskTolerance(e.target.value)} label="Risk Tolerance">
                    <MenuItem value=""><em>Not specified</em></MenuItem>
                    <MenuItem value="low">Low — prioritise certainty & proven options</MenuItem>
                    <MenuItem value="medium">Medium — balanced approach</MenuItem>
                    <MenuItem value="high">High — willing to accept uncertainty for upside</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} sm={4}>
                <FormControl fullWidth size="small">
                  <InputLabel>Decision Type</InputLabel>
                  <Select value={decisionType} onChange={(e) => setDecisionType(e.target.value)} label="Decision Type">
                    <MenuItem value=""><em>Not specified</em></MenuItem>
                    <MenuItem value="strategic">Strategic — long-term direction</MenuItem>
                    <MenuItem value="tactical">Tactical — medium-term execution</MenuItem>
                    <MenuItem value="operational">Operational — day-to-day efficiency</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField
                  fullWidth size="small" label="Industry / Domain"
                  value={domain} onChange={(e) => setDomain(e.target.value)}
                  placeholder="e.g. Healthcare, Finance, Retail"
                  helperText="Helps AI generate relevant factors"
                />
              </Grid>

              <Grid item xs={12}>
                <Button
                  variant="contained" size="large"
                  startIcon={loading ? <CircularProgress size={18} color="inherit" /> : <AIIcon />}
                  onClick={handleAnalyse} disabled={loading || !title.trim() || !description.trim()}
                  sx={{ px: 4, py: 1.5 }}
                >
                  {loading ? 'Analysing…' : 'Analyse & Generate Factors'}
                </Button>
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      )}

      {/* ── STEP 1: Review Factors & Options ─────────────────────────────── */}
      {step === 1 && (
        <Card>
          <CardContent sx={{ p: 4 }}>
            {renderStepInfo()}
            <Box sx={{ display: 'flex', gap: 2, mb: 3, flexWrap: 'wrap', alignItems: 'center' }}>
              <Button
                variant="outlined" startIcon={loading ? <CircularProgress size={16} color="inherit" /> : <RefreshIcon />}
                onClick={handleRegenerate} disabled={loading} size="small"
              >
                Regenerate with AI
              </Button>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {factors.length} factors · {options.length} options · Target: {numFactors}F × {numOptions}O
              </Typography>
            </Box>

            <Grid container spacing={4}>
              {/* Factors */}
              <Grid item xs={12} md={6}>
                <Box sx={{ p: 2.5, bgcolor: '#f8fafc', borderRadius: 2, border: '1px solid #e2e8f0' }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
                    <ChartIcon fontSize="small" color="primary" /> Evaluation Factors
                    <Chip label={factors.length} size="small" color="primary" sx={{ ml: 'auto' }} />
                  </Typography>
                  <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mb: 2 }}>
                    Criteria you will use to evaluate each option
                  </Typography>
                  {factors.map((f, i) => (
                    <Box key={i} sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, mb: 1.5 }}>
                      <Box sx={{ flex: 1 }}>
                        <TextField
                          size="small" fullWidth value={f.name}
                          onChange={(e) => { const nf = [...factors]; nf[i] = { ...nf[i], name: e.target.value }; setFactors(nf); }}
                          sx={{ mb: 0.5 }}
                        />
                        <TextField
                          size="small" fullWidth value={f.description}
                          onChange={(e) => { const nf = [...factors]; nf[i] = { ...nf[i], description: e.target.value }; setFactors(nf); }}
                          placeholder="Description (optional)" variant="standard"
                          sx={{ '& input': { fontSize: '0.8rem', color: 'text.secondary' } }}
                        />
                      </Box>
                      <IconButton size="small" onClick={() => removeFactor(i)} sx={{ color: '#ef4444', mt: 0.5 }}>
                        <CloseIcon fontSize="small" />
                      </IconButton>
                    </Box>
                  ))}
                  <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
                    <TextField size="small" value={newFactor} onChange={(e) => setNewFactor(e.target.value)}
                      onKeyPress={(e) => { if (e.key === 'Enter') addFactor(); }} placeholder="Add factor…" sx={{ flex: 1 }} />
                    <Button variant="outlined" startIcon={<AddIcon />} onClick={addFactor} size="small">Add</Button>
                  </Box>
                </Box>
              </Grid>

              {/* Options */}
              <Grid item xs={12} md={6}>
                <Box sx={{ p: 2.5, bgcolor: '#f8fafc', borderRadius: 2, border: '1px solid #e2e8f0' }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
                    <CheckIcon fontSize="small" color="secondary" /> Decision Options
                    <Chip label={options.length} size="small" color="secondary" sx={{ ml: 'auto' }} />
                  </Typography>
                  <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mb: 2 }}>
                    Alternatives you are choosing between
                  </Typography>
                  {options.map((o, i) => (
                    <Box key={i} sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, mb: 1.5 }}>
                      <Box sx={{ flex: 1 }}>
                        <TextField
                          size="small" fullWidth value={o.name}
                          onChange={(e) => { const no = [...options]; no[i] = { ...no[i], name: e.target.value }; setOptions(no); }}
                          sx={{ mb: 0.5 }}
                        />
                        <TextField
                          size="small" fullWidth value={o.description}
                          onChange={(e) => { const no = [...options]; no[i] = { ...no[i], description: e.target.value }; setOptions(no); }}
                          placeholder="Description (optional)" variant="standard"
                          sx={{ '& input': { fontSize: '0.8rem', color: 'text.secondary' } }}
                        />
                      </Box>
                      <IconButton size="small" onClick={() => removeOption(i)} sx={{ color: '#ef4444', mt: 0.5 }}>
                        <CloseIcon fontSize="small" />
                      </IconButton>
                    </Box>
                  ))}
                  <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
                    <TextField size="small" value={newOption} onChange={(e) => setNewOption(e.target.value)}
                      onKeyPress={(e) => { if (e.key === 'Enter') addOption(); }} placeholder="Add option…" sx={{ flex: 1 }} />
                    <Button variant="outlined" startIcon={<AddIcon />} onClick={addOption} size="small">Add</Button>
                  </Box>
                </Box>
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      )}

      {/* ── STEP 2: Factor Pairwise Comparison ──────────────────────────── */}
      {step === 2 && (
        <Card>
          <CardContent sx={{ p: 4 }}>
            {renderStepInfo()}
            <Box sx={{ display: 'flex', gap: 2, mb: 3, flexWrap: 'wrap' }}>
              <Button variant="outlined" startIcon={autoFilling ? <CircularProgress size={16} color="inherit" /> : <AIIcon />}
                onClick={handleAutoFill} disabled={autoFilling} size="small">
                {autoFilling ? 'Filling…' : 'Auto-fill with AI'}
              </Button>
              <Button variant="outlined" startIcon={<RefreshIcon />} onClick={() => setFactorMatrix(initMatrix(factors.length))} size="small" color="inherit">
                Reset
              </Button>
            </Box>
            <ComparisonMatrix items={factors.map((f) => f.name)} matrix={factorMatrix} onChange={setFactorMatrix} />
          </CardContent>
        </Card>
      )}

      {/* ── STEP 3: Option Comparisons per Factor ─────────────────────────── */}
      {step === 3 && (
        <Card>
          <CardContent sx={{ p: 4 }}>
            {renderStepInfo()}
            <Box sx={{ display: 'flex', gap: 2, mb: 3, flexWrap: 'wrap' }}>
              <Button variant="outlined" startIcon={autoFilling ? <CircularProgress size={16} color="inherit" /> : <AIIcon />}
                onClick={handleAutoFill} disabled={autoFilling} size="small">
                {autoFilling ? 'Filling…' : 'Auto-fill All with AI'}
              </Button>
            </Box>
            <Tabs value={activeFactorTab} onChange={(_, v) => setActiveFactorTab(v)} variant="scrollable" scrollButtons="auto"
              sx={{ mb: 3, borderBottom: '1px solid #e2e8f0' }}>
              {factors.map((f, i) => <Tab key={i} label={f.name} sx={{ fontSize: '0.8rem' }} />)}
            </Tabs>
            {factors[activeFactorTab] && (
              <Box>
                <Typography variant="subtitle2" sx={{ mb: 1, color: 'text.secondary' }}>
                  Comparing options with respect to: <strong>{factors[activeFactorTab].name}</strong>
                </Typography>
                <ComparisonMatrix
                  items={options.map((o) => o.name)}
                  matrix={optionMatrices[factors[activeFactorTab].name] || initMatrix(options.length)}
                  onChange={(m) => setOptionMatrices((prev) => ({ ...prev, [factors[activeFactorTab].name]: m }))}
                />
              </Box>
            )}
          </CardContent>
        </Card>
      )}

      {/* ── STEP 4: Weighted Results ─────────────────────────────────────── */}
      {step === 4 && (
        <Card>
          <CardContent sx={{ p: 4 }}>
            {renderStepInfo()}
            {weightedScores ? (
              <>
                {/* Rankings */}
                <Box sx={{ mb: 4 }}>
                  <Typography variant="h6" sx={{ fontWeight: 600, mb: 2 }}>Rankings</Typography>
                  {weightedScores.rankings?.map((r, i) => (
                    <Box key={r.option} sx={{
                      display: 'flex', alignItems: 'center', gap: 2, p: 2, mb: 1.5, borderRadius: 2,
                      border: '1px solid', borderColor: i === 0 ? '#bfdbfe' : '#e2e8f0',
                      bgcolor: i === 0 ? '#eff6ff' : '#fafafa',
                    }}>
                      <Box sx={{ width: 36, height: 36, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                        bgcolor: i === 0 ? '#1565c0' : '#e2e8f0', color: i === 0 ? '#fff' : '#64748b', fontWeight: 700, fontSize: '0.9rem' }}>
                        {r.rank}
                      </Box>
                      <Box sx={{ flex: 1 }}>
                        <Typography variant="body1" sx={{ fontWeight: i === 0 ? 700 : 500 }}>
                          {r.option} {i === 0 && '🏆'}
                        </Typography>
                      </Box>
                      <Box sx={{ px: 2, py: 0.5, borderRadius: 2, bgcolor: i === 0 ? '#1565c0' : '#e2e8f0',
                        color: i === 0 ? '#fff' : '#475569', fontWeight: 700, fontSize: '0.875rem' }}>
                        {r.score.toFixed(4)}
                      </Box>
                    </Box>
                  ))}
                </Box>

                {/* Factor Weights */}
                <Box sx={{ mb: 4, p: 2.5, bgcolor: '#f8fafc', borderRadius: 2, border: '1px solid #e2e8f0' }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 2 }}>Factor Weights</Typography>
                  <Grid container spacing={1.5}>
                    {Object.entries(weightedScores.factor_weights || {}).map(([factor, weight]) => (
                      <Grid item xs={12} sm={6} key={factor}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                          <Typography variant="body2" sx={{ flex: 1 }}>{factor}</Typography>
                          <Box sx={{ width: 120, bgcolor: '#e2e8f0', borderRadius: 1, height: 8, overflow: 'hidden' }}>
                            <Box sx={{ width: `${(weight as number) * 100}%`, height: '100%', bgcolor: '#1565c0', borderRadius: 1 }} />
                          </Box>
                          <Typography variant="caption" sx={{ fontWeight: 600, minWidth: 40, textAlign: 'right' }}>
                            {((weight as number) * 100).toFixed(1)}%
                          </Typography>
                        </Box>
                      </Grid>
                    ))}
                  </Grid>
                  {weightedScores.consistency_ratio != null && (
                    <Box sx={{ mt: 2 }}>
                      <Chip
                        label={`Consistency Ratio: ${weightedScores.consistency_ratio.toFixed(3)} ${weightedScores.consistency_ratio < 0.1 ? '✓ Consistent' : '⚠ Review judgments'}`}
                        color={weightedScores.consistency_ratio < 0.1 ? 'success' : 'warning'} size="small"
                      />
                    </Box>
                  )}
                </Box>

                {/* Charts — all chart types */}
                <ResultsCharts
                  barChart={weightedScores.chart_data?.bar_chart}
                  radarChart={weightedScores.chart_data?.radar_chart}
                  stackedBar={weightedScores.chart_data?.stacked_bar}
                  factorPie={weightedScores.chart_data?.factor_pie}
                  heatmap={weightedScores.chart_data?.heatmap}
                />
              </>
            ) : (
              <Box sx={{ textAlign: 'center', py: 4 }}>
                <CircularProgress />
                <Typography sx={{ mt: 2 }}>Computing weighted scores…</Typography>
              </Box>
            )}
          </CardContent>
        </Card>
      )}

      {/* ── STEP 5: Decision Making ──────────────────────────────────────── */}
      {step === 5 && (
        <Box>
          <Card sx={{ mb: 3 }}>
            <CardContent sx={{ p: 4 }}>
              {renderStepInfo()}

              {/* Sub-step A: Pick algorithm */}
              <Box sx={{ mb: 3 }}>
                <Typography variant="h6" sx={{ fontWeight: 600, mb: 2 }}>Step A — Select Algorithm</Typography>
                <Grid container spacing={2}>
                  {algorithms.map((algo) => (
                    <Grid item xs={12} sm={6} md={4} key={algo.id}>
                      <CardActionArea
                        onClick={() => { setSelectedAlgo(algo.id); setGeneratedCode(null); setCodeReady(false); }}
                        disabled={codeReady}
                        sx={{
                          borderRadius: 2, border: '2px solid',
                          borderColor: selectedAlgo === algo.id ? '#1565c0' : '#e2e8f0',
                          bgcolor: selectedAlgo === algo.id ? '#eff6ff' : '#fafafa',
                          p: 0.5, transition: 'all 0.2s',
                          opacity: codeReady && selectedAlgo !== algo.id ? 0.4 : 1,
                        }}
                      >
                        <CardContent>
                          <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.5 }}>
                            <Typography sx={{ fontSize: 26, lineHeight: 1 }}>{ALGO_ICONS[algo.id] || '📊'}</Typography>
                            <Box sx={{ flex: 1 }}>
                              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5, flexWrap: 'wrap' }}>
                                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{algo.name}</Typography>
                                {algo.recommended && <Chip label="Recommended" size="small" color="primary" />}
                                {algo.is_custom && <Chip label="Domain-specific" size="small" color="secondary" variant="outlined" />}
                              </Box>
                              <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>{algo.description}</Typography>
                              {algo.reason && (
                                <Typography variant="caption" sx={{ color: '#1565c0', mt: 0.5, display: 'block' }}>
                                  💡 {algo.reason}
                                </Typography>
                              )}
                            </Box>
                            {selectedAlgo === algo.id && <CheckIcon color="primary" />}
                          </Box>
                        </CardContent>
                      </CardActionArea>
                    </Grid>
                  ))}
                </Grid>
              </Box>

              {/* Sub-step B: Generate code */}
              <Divider sx={{ my: 3 }} />
              <Box sx={{ mb: 3 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
                  <Typography variant="h6" sx={{ fontWeight: 600 }}>Step B — Generate Algorithm Code</Typography>
                  {codeReady && <Chip label="Code Generated ✓" color="success" size="small" icon={<CheckIcon />} />}
                </Box>
                <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
                  The AI writes executable Python code tailored to your scenario. Raw matrix data is never sent to the LLM — only metadata.
                </Typography>
                {!codeReady ? (
                  <Button
                    variant="outlined" size="large"
                    startIcon={generating ? <CircularProgress size={18} color="inherit" /> : <AIIcon />}
                    onClick={handleGenerateCode} disabled={!selectedAlgo || generating} sx={{ px: 3 }}
                  >
                    {generating ? 'AI is writing the code…' : 'Generate Code with AI'}
                  </Button>
                ) : (
                  <Box>
                    <Box sx={{ p: 2, mb: 2, bgcolor: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 2, display: 'flex', alignItems: 'center', gap: 1.5 }}>
                      <CheckIcon sx={{ color: '#16a34a' }} />
                      <Box sx={{ flex: 1 }}>
                        <Typography variant="body2" sx={{ fontWeight: 600, color: '#15803d' }}>
                          Code generated for {algorithms.find((a) => a.id === generatedAlgo)?.name || generatedAlgo}
                        </Typography>
                        <Typography variant="caption" sx={{ color: '#166534' }}>
                          {generatedCode!.split('\n').length} lines · Review below before executing
                        </Typography>
                      </Box>
                      <Button size="small" variant="outlined" color="inherit" onClick={handleChangeAlgo} sx={{ color: '#64748b' }}>
                        Change Algorithm
                      </Button>
                    </Box>
                    <CodeViewer code={generatedCode} defaultCodeOpen={true} />
                  </Box>
                )}
              </Box>

              {/* Sub-step C: Execute */}
              {codeReady && (
                <>
                  <Divider sx={{ my: 3 }} />
                  <Box>
                    <Typography variant="h6" sx={{ fontWeight: 600, mb: 1 }}>Step C — Execute & Get Results</Typography>
                    <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
                      The code runs in a secure in-memory sandbox. Results are saved automatically.
                    </Typography>
                    <Button
                      variant="contained" size="large"
                      startIcon={running ? <CircularProgress size={18} color="inherit" /> : <RunIcon />}
                      onClick={handleExecuteCode} disabled={running} sx={{ px: 4, py: 1.5 }}
                    >
                      {running ? 'Executing…' : 'Execute & Get Results'}
                    </Button>
                  </Box>
                </>
              )}
            </CardContent>
          </Card>

          {/* Decision Run Results */}
          {decisionRuns.map((run, idx) => (
            <Card key={run.id} sx={{ mb: 3, border: idx === 0 ? '2px solid #1565c0' : '1px solid #e2e8f0' }}>
              <CardContent sx={{ p: 4 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 3, flexWrap: 'wrap' }}>
                  <Typography sx={{ fontSize: 32 }}>{ALGO_ICONS[run.algorithm] || '📊'}</Typography>
                  <Box>
                    <Typography variant="h6" sx={{ fontWeight: 700 }}>
                      {algorithms.find((a) => a.id === run.algorithm)?.name || run.algorithm.replace(/_/g, ' ').toUpperCase()}
                    </Typography>
                    <Chip
                      label={run.status === 'completed' ? 'Completed' : 'Failed'}
                      color={run.status === 'completed' ? 'success' : 'error'} size="small"
                    />
                  </Box>
                  {idx === 0 && <Chip label="Latest Run" color="primary" sx={{ ml: 'auto' }} />}
                </Box>

                {/* Warnings */}
                {run.result?._warnings && run.result._warnings.length > 0 && (
                  <Alert severity="warning" icon={<WarningIcon />} sx={{ mb: 2 }}>
                    <strong>Result warnings:</strong>
                    <ul style={{ margin: '4px 0 0', paddingLeft: 20 }}>
                      {run.result._warnings.map((w, wi) => <li key={wi}>{w}</li>)}
                    </ul>
                  </Alert>
                )}

                {/* Error detail */}
                {run.status === 'failed' && run.error_detail && (
                  <Alert severity="error" sx={{ mb: 2 }}>
                    <strong>Execution error:</strong> {run.error_detail}
                  </Alert>
                )}

                {run.result && (
                  <>
                    {/* Rankings */}
                    <Box sx={{ mb: 3 }}>
                      <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 2 }}>Rankings</Typography>
                      {run.result.rankings?.map((r, i) => (
                        <Box key={r.option} sx={{
                          display: 'flex', alignItems: 'center', gap: 2, p: 1.5, mb: 1,
                          borderRadius: 2, bgcolor: i === 0 ? '#eff6ff' : '#fafafa',
                          border: '1px solid', borderColor: i === 0 ? '#bfdbfe' : '#e2e8f0',
                        }}>
                          <Box sx={{ width: 30, height: 30, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                            bgcolor: i === 0 ? '#1565c0' : '#e2e8f0', color: i === 0 ? '#fff' : '#64748b', fontWeight: 700, fontSize: '0.85rem' }}>
                            {r.rank}
                          </Box>
                          <Typography variant="body2" sx={{ flex: 1, fontWeight: i === 0 ? 700 : 400 }}>
                            {r.option} {i === 0 && '🏆'}
                          </Typography>
                          <Typography variant="body2" sx={{ fontWeight: 700, color: i === 0 ? '#1565c0' : '#64748b' }}>
                            {r.score.toFixed(4)}
                          </Typography>
                          {'win_rate' in r && r.win_rate != null && (
                            <Chip label={`${r.win_rate}% wins`} size="small" variant="outlined" />
                          )}
                        </Box>
                      ))}
                    </Box>

                    {/* Summary */}
                    <Box sx={{ p: 2.5, bgcolor: '#f0fdf4', borderRadius: 2, border: '1px solid #bbf7d0', mb: 3 }}>
                      <Typography variant="body2" sx={{ color: '#166534', fontWeight: 500 }}>
                        📋 {run.result.summary}
                      </Typography>
                    </Box>

                    {/* Charts */}
                    <Box sx={{ mb: 3 }}>
                      <ResultsCharts
                        barChart={run.result.chart_data?.bar_chart}
                        radarChart={run.result.chart_data?.radar_chart}
                        stackedBar={run.result.chart_data?.stacked_bar}
                        confidenceInterval={run.result.chart_data?.confidence_interval}
                      />
                    </Box>
                  </>
                )}

                <Divider sx={{ my: 2 }} />
                <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mb: 1.5 }}>
                  Technical details — view the generated code and raw output
                </Typography>
                <CodeViewer code={run.generated_code} rawOutput={run.raw_output} />
              </CardContent>
            </Card>
          ))}
        </Box>
      )}

      {/* ── Navigation ────────────────────────────────────────────────────── */}
      {step > 0 && (
        <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 3 }}>
          <Button startIcon={<BackIcon />} onClick={goBack} variant="outlined">Back</Button>
          {step < 5 && (
            <Button
              endIcon={loading ? <CircularProgress size={16} color="inherit" /> : <NextIcon />}
              onClick={goNext} variant="contained"
              disabled={loading || !canNext()}
            >
              {loading ? (step === 3 ? 'Computing…' : 'Loading…') : step === 3 ? 'Compute Results' : 'Continue'}
            </Button>
          )}
          {step === 5 && (
            <Box sx={{ display: 'flex', gap: 2 }}>
              {experimentId && (
                <Button variant="outlined" startIcon={<DownloadIcon />} onClick={handleExport}>Export</Button>
              )}
              <Button variant="outlined" onClick={() => navigate('/dashboard')}>Finish & Go to Dashboard</Button>
            </Box>
          )}
        </Box>
      )}
    </Box>
  );
};

export default NewExperiment;
