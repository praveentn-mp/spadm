import React from 'react';
import { useNavigate, useLocation, Outlet } from 'react-router-dom';
import {
  Box,
  Drawer,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Typography,
  Avatar,
  IconButton,
  Divider,
  Tooltip,
} from '@mui/material';
import {
  Dashboard as DashboardIcon,
  AddCircleOutline as AddIcon,
  Logout as LogoutIcon,
  Person as PersonIcon,
} from '@mui/icons-material';
import useAuthStore from '../store/authStore';

const SIDEBAR_WIDTH = 240;

const navItems = [
  { label: 'Dashboard', path: '/dashboard', icon: <DashboardIcon /> },
  { label: 'New Experiment', path: '/experiments/new', icon: <AddIcon /> },
];

const Layout: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuthStore();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      {/* Sidebar */}
      <Drawer
        variant="permanent"
        sx={{
          width: SIDEBAR_WIDTH,
          flexShrink: 0,
          '& .MuiDrawer-paper': {
            width: SIDEBAR_WIDTH,
            boxSizing: 'border-box',
            bgcolor: '#0f172a',
            color: '#e2e8f0',
            borderRight: 'none',
            display: 'flex',
            flexDirection: 'column',
          },
        }}
      >
        {/* Logo Header */}
        <Box
          sx={{
            p: 2.5,
            display: 'flex',
            alignItems: 'center',
            gap: 1.5,
            cursor: 'pointer',
            transition: 'opacity 0.2s',
            '&:hover': { opacity: 0.85 },
          }}
          onClick={() => navigate('/dashboard')}
        >
          <Box
            component="img"
            src="/logo.png"
            alt="Material+"
            sx={{
              width: 36,
              height: 36,
              borderRadius: 1,
            }}
          />
          <Box>
            <Typography
              variant="h6"
              sx={{
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '1.1rem',
                lineHeight: 1.2,
              }}
            >
              Material+
            </Typography>
            <Typography
              variant="caption"
              sx={{ color: '#94a3b8', fontSize: '0.65rem', letterSpacing: '0.1em' }}
            >
              SPADM Platform
            </Typography>
          </Box>
        </Box>

        <Divider sx={{ borderColor: '#1e293b', mx: 2 }} />

        {/* Navigation */}
        <List sx={{ px: 1.5, py: 2, flex: 1 }}>
          {navItems.map((item) => {
            const isActive = location.pathname === item.path;
            return (
              <ListItemButton
                key={item.path}
                onClick={() => navigate(item.path)}
                sx={{
                  borderRadius: 2,
                  mb: 0.5,
                  px: 2,
                  py: 1.25,
                  transition: 'all 0.2s ease-in-out',
                  bgcolor: isActive ? 'rgba(21, 101, 192, 0.2)' : 'transparent',
                  color: isActive ? '#60a5fa' : '#94a3b8',
                  '&:hover': {
                    bgcolor: isActive
                      ? 'rgba(21, 101, 192, 0.25)'
                      : 'rgba(255,255,255,0.06)',
                    color: '#ffffff',
                  },
                  '& .MuiListItemIcon-root': {
                    color: isActive ? '#60a5fa' : '#94a3b8',
                    transition: 'color 0.2s',
                  },
                  '&:hover .MuiListItemIcon-root': {
                    color: '#ffffff',
                  },
                }}
              >
                <ListItemIcon sx={{ minWidth: 36, fontSize: '1.2rem' }}>
                  {item.icon}
                </ListItemIcon>
                <ListItemText
                  primary={item.label}
                  primaryTypographyProps={{
                    fontSize: '0.875rem',
                    fontWeight: isActive ? 600 : 500,
                  }}
                />
              </ListItemButton>
            );
          })}
        </List>

        {/* User Section */}
        <Box sx={{ p: 2 }}>
          <Divider sx={{ borderColor: '#1e293b', mb: 2 }} />
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <Avatar
              sx={{
                width: 34,
                height: 34,
                bgcolor: '#1e3a5f',
                fontSize: '0.85rem',
                fontWeight: 600,
              }}
            >
              {user?.full_name?.charAt(0)?.toUpperCase() || <PersonIcon fontSize="small" />}
            </Avatar>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography
                variant="body2"
                sx={{
                  color: '#e2e8f0',
                  fontWeight: 600,
                  fontSize: '0.8rem',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {user?.full_name || 'User'}
              </Typography>
              <Typography
                variant="caption"
                sx={{
                  color: '#64748b',
                  fontSize: '0.65rem',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  display: 'block',
                }}
              >
                {user?.email || ''}
              </Typography>
            </Box>
            <Tooltip title="Logout">
              <IconButton
                onClick={handleLogout}
                size="small"
                sx={{
                  color: '#94a3b8',
                  '&:hover': { color: '#ef4444', bgcolor: 'rgba(239,68,68,0.1)' },
                }}
              >
                <LogoutIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </Box>
        </Box>
      </Drawer>

      {/* Main Content */}
      <Box
        sx={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          minHeight: '100vh',
          minWidth: 0,
          overflow: 'hidden',
          bgcolor: '#f8fafc',
        }}
      >
        {/* Page Content */}
        <Box
          component="main"
          sx={{
            flex: 1,
            p: { xs: 2, sm: 3, md: 4 },
            maxWidth: 1400,
            width: '100%',
            mx: 'auto',
          }}
        >
          <Outlet />
        </Box>

        {/* Footer */}
        <Box
          component="footer"
          sx={{
            py: 2,
            px: 4,
            textAlign: 'center',
            borderTop: '1px solid #e2e8f0',
            bgcolor: '#ffffff',
          }}
        >
          <Typography variant="caption" sx={{ color: '#94a3b8' }}>
            &copy; 2024 Material+
          </Typography>
        </Box>
      </Box>
    </Box>
  );
};

export default Layout;
