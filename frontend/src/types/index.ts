// ─── Core Types (aligned with backend schemas) ─────────────────────────────

export interface User {
  id: string;
  email: string;
  full_name: string;
}

export interface Factor {
  name: string;
  description: string;
  weight?: number;
}

export interface Option {
  name: string;
  description: string;
}

export interface ExperimentConfig {
  num_factors?: number;
  num_options?: number;
  domain?: string;
  risk_tolerance?: 'low' | 'medium' | 'high';
  decision_type?: 'strategic' | 'tactical' | 'operational';
  time_horizon?: 'short' | 'medium' | 'long';
}

// ─── Chart Data Types ───────────────────────────────────────────────────────

export interface BarChartData { labels: string[]; values: number[] }
export interface RadarChartData { labels: string[]; datasets: { label: string; values: number[] }[] }
export interface HeatmapData { rows: string[]; columns: string[]; values: number[][] }
export interface StackedBarData {
  options: string[];
  factors: string[];
  contributions: Record<string, number[]>;
}
export interface FactorPieData { name: string; value: number }
export interface ConfidenceIntervalData {
  options: string[];
  means: number[];
  ci_low: number[];
  ci_high: number[];
}

// ─── Weighted Scores (Scenario Analysis) ────────────────────────────────────

export interface WeightedScores {
  factor_weights: Record<string, number>;
  option_scores?: Record<string, Record<string, number>>;
  final_scores?: Record<string, number>;
  rankings: { rank: number; option: string; score: number }[];
  consistency_ratio?: number;
  chart_data?: {
    bar_chart: BarChartData;
    radar_chart: RadarChartData;
    heatmap?: HeatmapData;
    stacked_bar?: StackedBarData;
    factor_pie?: FactorPieData[];
  };
}

// ─── Scenario ────────────────────────────────────────────────────────────────

export interface Scenario {
  id: string;
  experiment_id: string;
  factors: Factor[];
  options: Option[];
  factor_comparison_matrix: number[][] | null;
  option_comparison_matrices: Record<string, number[][]> | null;
  weighted_scores: WeightedScores | null;
  created_at: string;
}

// ─── Decision Run ────────────────────────────────────────────────────────────

export interface DecisionRunResult {
  rankings: { rank: number; option: string; score: number; win_rate?: number }[];
  factor_weights: { factor: string; weight: number }[];
  consistency_ratio?: number;
  max_eigenvalue?: number;
  num_simulations?: number;
  confidence_intervals?: { option: string; mean: number; ci_low: number; ci_high: number; std?: number }[];
  chart_data: {
    bar_chart: BarChartData;
    radar_chart: RadarChartData;
    stacked_bar?: StackedBarData;
    confidence_interval?: ConfidenceIntervalData;
  };
  summary: string;
  _warnings?: string[];
}

export interface DecisionRun {
  id: string;
  experiment_id: string;
  scenario_id: string;
  algorithm: string;
  algorithm_description: string | null;
  parameters: Record<string, unknown> | null;
  generated_code: string | null;
  raw_output: string | null;
  result: DecisionRunResult | null;
  status: 'pending' | 'running' | 'completed' | 'failed';
  error_detail?: string | null;
  created_at: string;
}

// ─── Algorithm ───────────────────────────────────────────────────────────────

export interface Algorithm {
  id: string;
  name: string;
  description: string;
  recommended: boolean;
  reason?: string;
  is_custom?: boolean;
}

// ─── Experiment ──────────────────────────────────────────────────────────────

export interface Experiment {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  use_case_details: string | null;
  status: 'draft' | 'factors_generated' | 'planning_complete' | 'decision_complete';
  config: ExperimentConfig | null;
  scenario: Scenario | null;
  decision_runs: DecisionRun[];
  created_at: string;
  updated_at: string;
}

export interface ExperimentListItem {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  use_case_details: string | null;
  status: string;
  config: ExperimentConfig | null;
  created_at: string;
  updated_at: string;
}

// ─── API Response Types ──────────────────────────────────────────────────────

export interface LoginResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface FactorsAndOptionsResponse {
  factors: Factor[];
  options: Option[];
}

export interface AutoFillResponse {
  factor_comparison_matrix: number[][];
  option_comparison_matrices: Record<string, number[][]>;
}

export interface AlgorithmListResponse {
  algorithms: Algorithm[];
}

export interface GenerateCodeResponse {
  algorithm: string;
  algorithm_name: string;
  code: string;
}

export interface GenerateUseCaseResponse {
  title: string;
  description: string;
  use_case_details: string;
  suggested_factor_themes: string[];
  suggested_option_themes: string[];
}

export interface ExportData {
  experiment: Record<string, unknown>;
  scenario: Record<string, unknown> | null;
  decision_runs: Record<string, unknown>[];
  exported_at: string;
}
