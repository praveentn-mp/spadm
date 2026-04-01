import axios from 'axios';
import type {
  LoginResponse,
  Experiment,
  ExperimentListItem,
  ExperimentConfig,
  FactorsAndOptionsResponse,
  AutoFillResponse,
  AlgorithmListResponse,
  GenerateCodeResponse,
  GenerateUseCaseResponse,
  ExportData,
  DecisionRun,
  Scenario,
  Factor,
  Option,
} from '../types';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  headers: { 'Content-Type': 'application/json' },
});

// Attach JWT token on every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('spadm_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Handle 401 globally → redirect to login
api.interceptors.response.use(
  (r) => r,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('spadm_token');
      localStorage.removeItem('spadm_user');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

// ─── Auth ──────────────────────────────────────────────────────────────────

export const login = (email: string, password: string) =>
  api.post<LoginResponse>('/auth/login', { email, password }).then((r) => r.data);

export const register = (email: string, password: string, full_name: string) =>
  api.post<LoginResponse>('/auth/register', { email, password, full_name }).then((r) => r.data);

// ─── Experiments ───────────────────────────────────────────────────────────

export const getExperiments = () =>
  api.get<ExperimentListItem[]>('/experiments').then((r) => r.data);

export const createExperiment = (data: {
  title: string;
  description?: string;
  use_case_details?: string;
  config?: ExperimentConfig;
}) => api.post<Experiment>('/experiments', data).then((r) => r.data);

export const getExperiment = (id: string) =>
  api.get<Experiment>(`/experiments/${id}`).then((r) => r.data);

export const updateExperiment = (
  id: string,
  data: Partial<{ title: string; description: string; use_case_details: string; status: string; config: ExperimentConfig }>
) => api.put<Experiment>(`/experiments/${id}`, data).then((r) => r.data);

export const deleteExperiment = (id: string) =>
  api.delete(`/experiments/${id}`);

// ─── AI: Generate Use Case Scenario ───────────────────────────────────────

export const generateUseCase = (domain?: string, complexity: string = 'medium') =>
  api.post<GenerateUseCaseResponse>('/experiments/generate-use-case', { domain, complexity })
    .then((r) => r.data);

// ─── Factors & Options ─────────────────────────────────────────────────────

export const generateFactors = (
  id: string,
  numFactors = 5,
  numOptions = 5,
  opts?: { domain?: string; risk_tolerance?: string; decision_type?: string }
) =>
  api.post<FactorsAndOptionsResponse>(`/experiments/${id}/generate-factors`, {
    num_factors: numFactors,
    num_options: numOptions,
    ...opts,
  }).then((r) => r.data);

// ─── Scenario ──────────────────────────────────────────────────────────────

export const saveScenario = (
  id: string,
  data: {
    factors: Factor[];
    options: Option[];
    factor_comparison_matrix?: number[][] | null;
    option_comparison_matrices?: Record<string, number[][]> | null;
  }
) => api.put<Scenario>(`/experiments/${id}/scenario`, data).then((r) => r.data);

// ─── Auto-fill ─────────────────────────────────────────────────────────────

export const autoFillWeights = (id: string, factors: Factor[], options: Option[]) =>
  api.post<AutoFillResponse>(`/experiments/${id}/auto-fill-weights`, { factors, options })
    .then((r) => r.data);

// ─── Algorithms ────────────────────────────────────────────────────────────

export const getAlgorithms = (id: string) =>
  api.get<AlgorithmListResponse>(`/experiments/${id}/algorithms`).then((r) => r.data);

// ─── Code Generation (preview, no execution) ──────────────────────────────

export const generateCode = (id: string, algorithm: string) =>
  api.post<GenerateCodeResponse>(`/experiments/${id}/generate-code`, { algorithm })
    .then((r) => r.data);

// ─── Decision Runs ─────────────────────────────────────────────────────────

export const runDecision = (
  id: string,
  algorithm: string,
  code?: string,
  parameters?: Record<string, unknown>
) =>
  api.post<DecisionRun>(`/experiments/${id}/decision-runs`, { algorithm, code, parameters })
    .then((r) => r.data);

export const getDecisionRuns = (id: string) =>
  api.get<DecisionRun[]>(`/experiments/${id}/decision-runs`).then((r) => r.data);

// ─── Export ────────────────────────────────────────────────────────────────

export const exportExperiment = (id: string) =>
  api.get<ExportData>(`/experiments/${id}/export`).then((r) => r.data);

export default api;
