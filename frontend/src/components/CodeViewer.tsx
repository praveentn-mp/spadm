import React, { useState } from 'react';
import {
  Box, Button, Collapse, IconButton, Tooltip, Typography,
} from '@mui/material';
import {
  ExpandMore as ExpandMoreIcon,
  ExpandLess as ExpandLessIcon,
  ContentCopy as CopyIcon,
  Check as CheckIcon,
  Code as CodeIcon,
  Terminal as TerminalIcon,
} from '@mui/icons-material';
import SyntaxHighlighter from 'react-syntax-highlighter';
import { atomOneDark } from 'react-syntax-highlighter/dist/esm/styles/hljs';

interface SectionProps {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  defaultOpen?: boolean;
  headerBg?: string;
}

const CollapsibleSection: React.FC<SectionProps> = ({
  title, icon, children, defaultOpen = false, headerBg = '#1e293b',
}) => {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <Box sx={{ borderRadius: 2, overflow: 'hidden', border: '1px solid #e2e8f0', mb: 2 }}>
      <Box
        onClick={() => setOpen(!open)}
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          px: 2,
          py: 1.25,
          bgcolor: headerBg,
          cursor: 'pointer',
          userSelect: 'none',
          '&:hover': { opacity: 0.9 },
        }}
      >
        <Box sx={{ color: '#94a3b8' }}>{icon}</Box>
        <Typography variant="body2" sx={{ color: '#e2e8f0', fontWeight: 600, flex: 1 }}>
          {title}
        </Typography>
        <Box sx={{ color: '#94a3b8' }}>
          {open ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
        </Box>
      </Box>
      <Collapse in={open}>
        {children}
      </Collapse>
    </Box>
  );
};

interface CodeViewerProps {
  code?: string | null;
  rawOutput?: string | null;
  defaultCodeOpen?: boolean;
  defaultOutputOpen?: boolean;
}

const CodeViewer: React.FC<CodeViewerProps> = ({
  code,
  rawOutput,
  defaultCodeOpen = false,
  defaultOutputOpen = false,
}) => {
  const [codeCopied, setCodeCopied] = useState(false);

  const copyCode = () => {
    if (code) {
      navigator.clipboard.writeText(code).then(() => {
        setCodeCopied(true);
        setTimeout(() => setCodeCopied(false), 2000);
      });
    }
  };

  if (!code && !rawOutput) return null;

  return (
    <Box>
      {code && (
        <CollapsibleSection
          title="Generated Code"
          icon={<CodeIcon fontSize="small" />}
          defaultOpen={defaultCodeOpen}
        >
          <Box sx={{ position: 'relative', bgcolor: '#282c34' }}>
            <Box sx={{ position: 'absolute', top: 8, right: 8, zIndex: 1 }}>
              <Tooltip title={codeCopied ? 'Copied!' : 'Copy code'}>
                <IconButton
                  size="small"
                  onClick={copyCode}
                  sx={{ color: '#94a3b8', '&:hover': { color: '#fff' } }}
                >
                  {codeCopied ? <CheckIcon fontSize="small" /> : <CopyIcon fontSize="small" />}
                </IconButton>
              </Tooltip>
            </Box>
            <SyntaxHighlighter
              language="python"
              style={atomOneDark}
              customStyle={{
                margin: 0,
                padding: '16px',
                fontSize: '0.8rem',
                lineHeight: 1.6,
                maxHeight: 480,
                overflowY: 'auto',
                overflowX: 'auto',
                borderRadius: 0,
              }}
              showLineNumbers
              lineNumberStyle={{ color: '#4b5563', fontSize: '0.7rem', paddingRight: 12 }}
            >
              {code}
            </SyntaxHighlighter>
          </Box>
        </CollapsibleSection>
      )}

      {rawOutput && (
        <CollapsibleSection
          title="Raw Execution Output"
          icon={<TerminalIcon fontSize="small" />}
          defaultOpen={defaultOutputOpen}
          headerBg="#0f172a"
        >
          <Box
            sx={{
              bgcolor: '#020617',
              p: 2,
              fontFamily: '"JetBrains Mono", "Fira Code", "Courier New", monospace',
              fontSize: '0.78rem',
              lineHeight: 1.7,
              color: '#86efac',
              maxHeight: 360,
              overflowY: 'auto',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
            }}
          >
            <Box component="span" sx={{ color: '#4ade80', fontWeight: 600 }}>
              $ python generated_algorithm.py{'\n'}
            </Box>
            {rawOutput}
          </Box>
        </CollapsibleSection>
      )}
    </Box>
  );
};

export default CodeViewer;
