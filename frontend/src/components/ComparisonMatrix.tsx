import React from 'react';
import {
  Box, Table, TableBody, TableCell, TableContainer, TableHead,
  TableRow, Select, MenuItem, Tooltip, Paper, Typography,
} from '@mui/material';

// AHP 1–9 scale options
const AHP_VALUES = [
  { value: 1 / 9, label: '1/9' },
  { value: 1 / 7, label: '1/7' },
  { value: 1 / 5, label: '1/5' },
  { value: 1 / 3, label: '1/3' },
  { value: 1,     label: '1'   },
  { value: 3,     label: '3'   },
  { value: 5,     label: '5'   },
  { value: 7,     label: '7'   },
  { value: 9,     label: '9'   },
];
const AHP_OPTIONS = AHP_VALUES.map((v) => v.value);

function closestAHP(val: number): number {
  if (!val || val <= 0) return 1;
  return AHP_OPTIONS.reduce((prev, curr) =>
    Math.abs(curr - val) < Math.abs(prev - val) ? curr : prev
  );
}

/**
 * Returns background + text colors for a matrix cell based on its AHP value.
 * Row-preferred (>1): white → light yellow → amber → orange → dark orange
 * Equal (=1): neutral white
 * Column-preferred (<1): white → sky-50 → sky-100 → sky-200 → sky-400
 */
function cellStyle(val: number): { bg: string; color: string } {
  if (!val || val === 1) return { bg: '#ffffff', color: '#1e293b' };

  if (val > 1) {
    // Warm scale: yellow → amber → orange
    if (val < 2)  return { bg: '#fffbeb', color: '#78350f' };   // very pale yellow
    if (val < 3)  return { bg: '#fef3c7', color: '#78350f' };   // light yellow
    if (val < 4)  return { bg: '#fde68a', color: '#92400e' };   // yellow
    if (val < 5)  return { bg: '#fcd34d', color: '#92400e' };   // amber
    if (val < 6)  return { bg: '#fbbf24', color: '#451a03' };   // warm amber
    if (val < 7)  return { bg: '#fb923c', color: '#431407' };   // light orange
    if (val < 8)  return { bg: '#f97316', color: '#ffffff' };   // orange
    if (val < 9)  return { bg: '#ea580c', color: '#ffffff' };   // dark orange
    return { bg: '#c2410c', color: '#ffffff' };                  // very dark orange
  }

  // val < 1 → column preferred: cool sky-blue scale
  const r = 1 / val; // reciprocal (1–9 range)
  if (r < 2)  return { bg: '#f0f9ff', color: '#0c4a6e' };   // sky-50
  if (r < 3)  return { bg: '#e0f2fe', color: '#0c4a6e' };   // sky-100
  if (r < 4)  return { bg: '#bae6fd', color: '#0c4a6e' };   // sky-200
  if (r < 5)  return { bg: '#7dd3fc', color: '#0c4a6e' };   // sky-300
  if (r < 6)  return { bg: '#38bdf8', color: '#082f49' };   // sky-400
  if (r < 7)  return { bg: '#0ea5e9', color: '#ffffff' };   // sky-500
  if (r < 8)  return { bg: '#0284c7', color: '#ffffff' };   // sky-600
  if (r < 9)  return { bg: '#0369a1', color: '#ffffff' };   // sky-700
  return { bg: '#075985', color: '#ffffff' };                 // sky-800
}

function formatVal(val: number): string {
  if (!val || val === 1) return '1';
  if (val >= 1) return String(Math.round(val));
  const match = AHP_VALUES.find((v) => Math.abs(v.value - val) < 0.02);
  return match ? match.label : val.toFixed(2);
}

interface Props {
  items: string[];
  matrix: number[][];
  onChange: (matrix: number[][]) => void;
  readOnly?: boolean;
}

const ComparisonMatrix: React.FC<Props> = ({ items, matrix, onChange, readOnly = false }) => {
  const n = items.length;

  const handleChange = (i: number, j: number, val: number) => {
    if (i >= j) return;
    const next = matrix.map((row) => [...row]);
    next[i][j] = val;
    next[j][i] = val === 0 ? 0 : Math.round((1 / val) * 10000) / 10000;
    onChange(next);
  };

  if (!matrix || matrix.length !== n) return null;

  return (
    <Box sx={{ overflowX: 'auto' }}>
      <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2 }}>
        <Table size="small" sx={{ tableLayout: 'auto' }}>
          <TableHead>
            <TableRow sx={{ bgcolor: '#1e293b' }}>
              {/* Corner cell */}
              <TableCell
                sx={{
                  color: '#94a3b8', fontWeight: 700, py: 1.5,
                  width: 140, minWidth: 140, fontSize: '0.7rem',
                  letterSpacing: '0.05em', textTransform: 'uppercase',
                }}
              >
                Criteria ↓ vs →
              </TableCell>
              {items.map((item) => (
                <TableCell
                  key={item}
                  align="center"
                  sx={{
                    color: '#e2e8f0', fontWeight: 600, fontSize: '0.75rem',
                    py: 1.5, minWidth: 76, maxWidth: 110,
                  }}
                >
                  {item.length > 13 ? item.slice(0, 13) + '…' : item}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>

          <TableBody>
            {items.map((rowItem, i) => (
              <TableRow key={rowItem}>
                {/* Row header */}
                <TableCell
                  sx={{
                    fontWeight: 600, fontSize: '0.78rem',
                    bgcolor: '#1e293b', color: '#e2e8f0',
                    py: 1, pl: 1.5, pr: 1,
                    position: 'sticky', left: 0, zIndex: 1,
                    maxWidth: 140,
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  }}
                >
                  {rowItem.length > 18 ? rowItem.slice(0, 18) + '…' : rowItem}
                </TableCell>

                {items.map((_, j) => {
                  const val = matrix[i]?.[j] ?? (i === j ? 1 : 1);
                  const isDiag = i === j;
                  const { bg, color } = cellStyle(val);

                  if (isDiag) {
                    return (
                      <TableCell
                        key={j}
                        align="center"
                        sx={{ bgcolor: '#f1f5f9', py: 0.75, px: 1, fontWeight: 700, color: '#94a3b8', fontSize: '0.9rem' }}
                      >
                        —
                      </TableCell>
                    );
                  }

                  // Lower triangle: auto-computed, read-only display
                  if (i > j) {
                    return (
                      <TableCell
                        key={j}
                        align="center"
                        sx={{ bgcolor: bg, py: 0.75, px: 1, color, fontSize: '0.82rem', fontWeight: 500 }}
                      >
                        {formatVal(val)}
                      </TableCell>
                    );
                  }

                  // Upper triangle: editable
                  if (readOnly) {
                    return (
                      <TableCell
                        key={j}
                        align="center"
                        sx={{ bgcolor: bg, py: 0.75, px: 1, color, fontSize: '0.82rem', fontWeight: 600 }}
                      >
                        {formatVal(val)}
                      </TableCell>
                    );
                  }

                  return (
                    <TableCell key={j} align="center" sx={{ bgcolor: bg, py: 0.4, px: 0.4 }}>
                      <Tooltip
                        title={`How much more important is "${rowItem}" vs "${items[j]}"?`}
                        placement="top"
                        arrow
                      >
                        <Select
                          size="small"
                          value={closestAHP(val)}
                          onChange={(e) => handleChange(i, j, Number(e.target.value))}
                          sx={{
                            fontSize: '0.82rem',
                            fontWeight: 600,
                            color,
                            bgcolor: bg,
                            minWidth: 60,
                            '& .MuiSelect-select': { py: 0.4, px: 0.75 },
                            '& .MuiOutlinedInput-notchedOutline': { border: 'none' },
                            '& .MuiSvgIcon-root': { color },
                          }}
                        >
                          {AHP_VALUES.map((opt) => (
                            <MenuItem key={opt.label} value={opt.value} sx={{ fontSize: '0.82rem' }}>
                              {opt.label}
                            </MenuItem>
                          ))}
                        </Select>
                      </Tooltip>
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Legend */}
      <Box sx={{ mt: 2, display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
        <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>Scale:</Typography>
        {[
          { bg: '#bae6fd', color: '#0c4a6e', label: '1/9 – column strongly preferred' },
          { bg: '#ffffff', color: '#1e293b', label: '1 – equal importance', border: '1px solid #e2e8f0' },
          { bg: '#fde68a', color: '#92400e', label: '5 – row moderately preferred' },
          { bg: '#ea580c', color: '#ffffff', label: '9 – row extremely preferred' },
        ].map((item) => (
          <Box key={item.label} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
            <Box
              sx={{
                width: 16, height: 16, borderRadius: '3px',
                bgcolor: item.bg, border: item.border || '1px solid rgba(0,0,0,0.1)',
                flexShrink: 0,
              }}
            />
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>{item.label}</Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
};

export default ComparisonMatrix;
