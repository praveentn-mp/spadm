import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Button, Card, CardContent, Chip, Collapse, Fab, IconButton,
  Skeleton, Table, TableBody, TableCell, TableContainer, TableHead,
  TableRow, Tooltip, Typography, Paper,
} from '@mui/material';
import {
  Add as AddIcon,
  ExpandMore as ExpandMoreIcon,
  ExpandLess as ExpandLessIcon,
  OpenInNew as OpenIcon,
  Science as ScienceIcon,
  CheckCircleOutline as CompleteIcon,
  PlayCircleOutline as InProgressIcon,
  Article as DraftIcon,
  PlayArrow as ContinueIcon,
} from '@mui/icons-material';
import { getExperiments } from '../api/client';
import type { ExperimentListItem } from '../types';
import useAuthStore from '../store/authStore';

const STATUS_CONFIG: Record<string, { label: string; color: 'default' | 'primary' | 'success' | 'warning'; Icon: React.ElementType }> = {
  draft:            { label: 'Draft',     color: 'default',  Icon: DraftIcon },
  factors_generated:{ label: 'Analyzing', color: 'primary',  Icon: InProgressIcon },
  planning_complete:{ label: 'Planning',  color: 'warning',  Icon: InProgressIcon },
  decision_complete:{ label: 'Complete',  color: 'success',  Icon: CompleteIcon },
};

const StatCard: React.FC<{ label: string; value: number; color: string; Icon: React.ElementType }> = ({ label, value, color, Icon }) => (
  <Card sx={{ flex: 1, minWidth: 160 }}>
    <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 2, py: '16px !important' }}>
      <Box sx={{ p: 1.25, borderRadius: 2, bgcolor: `${color}15` }}>
        <Icon sx={{ color, fontSize: 28 }} />
      </Box>
      <Box>
        <Typography variant="h4" sx={{ fontWeight: 700, lineHeight: 1, color }}>{value}</Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 500 }}>{label}</Typography>
      </Box>
    </CardContent>
  </Card>
);

const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const [experiments, setExperiments] = useState<ExperimentListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    getExperiments().then(setExperiments).finally(() => setLoading(false));
  }, []);

  const stats = {
    total: experiments.length,
    complete: experiments.filter((e) => e.status === 'decision_complete').length,
    inProgress: experiments.filter((e) => ['factors_generated', 'planning_complete'].includes(e.status)).length,
    draft: experiments.filter((e) => e.status === 'draft').length,
  };

  const toggleRow = (id: string) => setExpanded(expanded === id ? null : id);
  const isResumable = (status: string) => status !== 'decision_complete';

  return (
    <Box>
      {/* Header */}
      <Box sx={{ mb: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 2 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700 }}>
            Welcome back, {user?.full_name?.split(' ')[0] || 'there'} 👋
          </Typography>
          <Typography variant="subtitle1" sx={{ mt: 0.5 }}>
            Your scenario planning & decision making workspace
          </Typography>
        </Box>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => navigate('/experiments/new')} size="large" sx={{ px: 3 }}>
          New Experiment
        </Button>
      </Box>

      {/* Stats Row */}
      <Box sx={{ display: 'flex', gap: 2, mb: 4, flexWrap: 'wrap' }}>
        <StatCard label="Total Experiments" value={stats.total} color="#1565c0" Icon={ScienceIcon} />
        <StatCard label="Completed" value={stats.complete} color="#16a34a" Icon={CompleteIcon} />
        <StatCard label="In Progress" value={stats.inProgress} color="#ea580c" Icon={InProgressIcon} />
        <StatCard label="Draft" value={stats.draft} color="#64748b" Icon={DraftIcon} />
      </Box>

      {/* Experiments Table */}
      <Card>
        <Box sx={{ p: 3, pb: 0, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography variant="h6" sx={{ fontWeight: 600 }}>Experiments</Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>{experiments.length} total</Typography>
        </Box>

        <TableContainer component={Paper} elevation={0} sx={{ mt: 1 }}>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell sx={{ width: 40 }} />
                <TableCell>Title</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Created</TableCell>
                <TableCell>Last Updated</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading
                ? Array.from({ length: 3 }).map((_, i) => (
                    <TableRow key={i}>
                      {Array.from({ length: 6 }).map((_, j) => <TableCell key={j}><Skeleton variant="text" /></TableCell>)}
                    </TableRow>
                  ))
                : experiments.length === 0
                ? (
                  <TableRow>
                    <TableCell colSpan={6} sx={{ textAlign: 'center', py: 6 }}>
                      <ScienceIcon sx={{ fontSize: 48, color: '#cbd5e1', mb: 1, display: 'block', mx: 'auto' }} />
                      <Typography variant="body1" color="text.secondary">No experiments yet. Create your first one!</Typography>
                      <Button variant="contained" startIcon={<AddIcon />} onClick={() => navigate('/experiments/new')} sx={{ mt: 2 }}>
                        New Experiment
                      </Button>
                    </TableCell>
                  </TableRow>
                )
                : experiments.map((exp) => {
                    const cfg = STATUS_CONFIG[exp.status] || STATUS_CONFIG.draft;
                    const isOpen = expanded === exp.id;
                    const resumable = isResumable(exp.status);
                    return (
                      <React.Fragment key={exp.id}>
                        <TableRow hover sx={{ cursor: 'pointer', '& td': { borderBottom: isOpen ? 'none' : undefined } }} onClick={() => toggleRow(exp.id)}>
                          <TableCell>
                            <IconButton size="small" onClick={(e) => { e.stopPropagation(); toggleRow(exp.id); }}>
                              {isOpen ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                            </IconButton>
                          </TableCell>
                          <TableCell>
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>{exp.title}</Typography>
                            {exp.description && (
                              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                                {exp.description.length > 80 ? exp.description.slice(0, 80) + '…' : exp.description}
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell>
                            <Chip label={cfg.label} color={cfg.color} size="small" icon={<cfg.Icon sx={{ fontSize: '14px !important' }} />} />
                          </TableCell>
                          <TableCell>
                            <Typography variant="caption">
                              {new Date(exp.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <Typography variant="caption">
                              {new Date(exp.updated_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                            </Typography>
                          </TableCell>
                          <TableCell align="right">
                            <Box sx={{ display: 'flex', gap: 0.5, justifyContent: 'flex-end' }}>
                              {resumable && (
                                <Tooltip title="Continue experiment">
                                  <IconButton size="small" color="primary" onClick={(e) => { e.stopPropagation(); navigate(`/experiments/${exp.id}/edit`); }}>
                                    <ContinueIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                              )}
                              <Tooltip title="View experiment">
                                <IconButton size="small" color={resumable ? 'default' : 'primary'} onClick={(e) => { e.stopPropagation(); navigate(`/experiments/${exp.id}`); }}>
                                  <OpenIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            </Box>
                          </TableCell>
                        </TableRow>

                        {/* Expanded row */}
                        <TableRow sx={{ bgcolor: '#f8fafc' }}>
                          <TableCell colSpan={6} sx={{ py: 0, border: 'none' }}>
                            <Collapse in={isOpen} timeout="auto" unmountOnExit>
                              <Box sx={{ p: 2.5, display: 'flex', gap: 3, alignItems: 'center', flexWrap: 'wrap' }}>
                                <Box sx={{ flex: 1 }}>
                                  <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>Use Case</Typography>
                                  <Typography variant="body2" sx={{ maxWidth: 500 }}>
                                    {exp.use_case_details
                                      ? (exp.use_case_details.length > 160 ? exp.use_case_details.slice(0, 160) + '…' : exp.use_case_details)
                                      : exp.description || 'No description provided.'}
                                  </Typography>
                                  {exp.config && (
                                    <Box sx={{ mt: 1, display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                                      {exp.config.domain && <Chip label={exp.config.domain} size="small" variant="outlined" />}
                                      {exp.config.risk_tolerance && <Chip label={`Risk: ${exp.config.risk_tolerance}`} size="small" variant="outlined" />}
                                      {exp.config.decision_type && <Chip label={exp.config.decision_type} size="small" variant="outlined" />}
                                    </Box>
                                  )}
                                </Box>
                                <Box sx={{ display: 'flex', gap: 1 }}>
                                  {resumable && (
                                    <Button variant="contained" startIcon={<ContinueIcon />} onClick={(e) => { e.stopPropagation(); navigate(`/experiments/${exp.id}/edit`); }}>
                                      Continue
                                    </Button>
                                  )}
                                  <Button variant="outlined" startIcon={<OpenIcon />} onClick={(e) => { e.stopPropagation(); navigate(`/experiments/${exp.id}`); }}>
                                    View
                                  </Button>
                                </Box>
                              </Box>
                            </Collapse>
                          </TableCell>
                        </TableRow>
                      </React.Fragment>
                    );
                  })}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      {/* FAB */}
      <Fab color="primary" sx={{ position: 'fixed', bottom: 32, right: 32 }} onClick={() => navigate('/experiments/new')}>
        <AddIcon />
      </Fab>
    </Box>
  );
};

export default Dashboard;
