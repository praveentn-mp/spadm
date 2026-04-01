import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Button, Card, CardContent, TextField, Typography,
  Alert, CircularProgress, InputAdornment, IconButton, Chip,
} from '@mui/material';
import { Visibility, VisibilityOff } from '@mui/icons-material';
import { login as apiLogin } from '../api/client';
import useAuthStore from '../store/authStore';

const Login: React.FC = () => {
  const navigate = useNavigate();
  const authLogin = useAuthStore((s) => s.login);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiLogin(email, password);
      authLogin(res.user, res.access_token);
      navigate('/dashboard');
    } catch {
      setError('Invalid email or password. Try demo@materialplus.com / demo123');
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = () => { setEmail('demo@materialplus.com'); setPassword('demo123'); };

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'linear-gradient(135deg, #0f172a 0%, #1e3a5f 50%, #1565c0 100%)',
        p: 2,
      }}
    >
      <Box sx={{ width: '100%', maxWidth: 420 }}>
        {/* Logo */}
        <Box sx={{ textAlign: 'center', mb: 4 }}>
          <Box
            component="img"
            src="/logo.png"
            alt="Material+"
            sx={{ height: 40, mb: 2, filter: 'brightness(0) invert(1)' }}
          />
          <Typography variant="h4" sx={{ color: '#fff', fontWeight: 700, letterSpacing: '-0.02em' }}>
            SPADM Platform
          </Typography>
          <Typography variant="body2" sx={{ color: 'rgba(255,255,255,0.6)', mt: 0.5 }}>
            Scenario Planning & Decision Making
          </Typography>
        </Box>

        <Card sx={{ borderRadius: 3, boxShadow: '0 25px 50px rgba(0,0,0,0.4)' }}>
          <CardContent sx={{ p: 4 }}>
            <Typography variant="h6" sx={{ mb: 3, fontWeight: 600 }}>
              Sign in to your account
            </Typography>

            {error && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {error}
              </Alert>
            )}

            <form onSubmit={handleSubmit}>
              <TextField
                fullWidth
                label="Email address"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                sx={{ mb: 2 }}
                autoComplete="email"
              />
              <TextField
                fullWidth
                label="Password"
                type={showPwd ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                sx={{ mb: 3 }}
                autoComplete="current-password"
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton onClick={() => setShowPwd(!showPwd)} edge="end" size="small">
                        {showPwd ? <VisibilityOff /> : <Visibility />}
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
              />
              <Button
                type="submit"
                fullWidth
                variant="contained"
                size="large"
                disabled={loading}
                sx={{ py: 1.5, fontSize: '0.9375rem' }}
              >
                {loading ? <CircularProgress size={22} color="inherit" /> : 'Sign In'}
              </Button>
            </form>

            {/* Demo credentials */}
            <Box
              sx={{
                mt: 3,
                p: 2,
                bgcolor: '#f8fafc',
                borderRadius: 2,
                border: '1px solid #e2e8f0',
                textAlign: 'center',
              }}
            >
              <Typography variant="caption" sx={{ color: '#64748b', display: 'block', mb: 1 }}>
                Demo credentials
              </Typography>
              <Box sx={{ display: 'flex', gap: 1, justifyContent: 'center', flexWrap: 'wrap' }}>
                <Chip label="demo@materialplus.com" size="small" variant="outlined" />
                <Chip label="demo123" size="small" variant="outlined" />
              </Box>
              <Button size="small" onClick={fillDemo} sx={{ mt: 1, textDecoration: 'underline' }}>
                Fill demo credentials
              </Button>
            </Box>
          </CardContent>
        </Card>

        <Typography variant="caption" sx={{ display: 'block', textAlign: 'center', mt: 3, color: 'rgba(255,255,255,0.4)' }}>
          © 2024 Material+
        </Typography>
      </Box>
    </Box>
  );
};

export default Login;
