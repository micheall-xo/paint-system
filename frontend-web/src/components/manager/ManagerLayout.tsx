import React, { useState } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  Box,
  Drawer,
  AppBar,
  Toolbar,
  List,
  Typography,
  Divider,
  IconButton,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Button,
} from '@mui/material';
import {
  Menu as MenuIcon,
  Dashboard as DashboardIcon,
  Assignment as TaskIcon,
  Factory as ProductionIcon,
  CheckCircle as ApproveIcon,
  Science as QualityIcon,
  Inventory as InventoryIcon,
  Assessment as ReportIcon,
  AccessAlarm as AttendanceIcon,
  Logout as LogoutIcon,
  LocalShipping as LocalShippingIcon,
} from '@mui/icons-material';
import { useAuthStore } from '../../store/authStore';
import { useI18n } from '../../i18n/I18nProvider';
import TopBarActions from '../shared/TopBarActions';

const drawerWidth = 240;

const ManagerLayout: React.FC = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuthStore();
  const { t } = useI18n();
  const isQcTechnician = user?.role === 'qc_technician';
  const portalTitle = isQcTechnician ? 'Quality Control' : t('portal.manager');
  const appBarTitle = isQcTechnician ? 'Quality Control Workspace' : t('portal.manager.title');

  const menuItems = isQcTechnician
    ? [{ text: t('nav.qualityControl'), icon: <QualityIcon />, path: '/manager/quality' }]
    : [
        { text: t('nav.dashboard'), icon: <DashboardIcon />, path: '/manager' },
        { text: t('nav.taskManagement'), icon: <TaskIcon />, path: '/manager/tasks' },
        { text: t('nav.productionStatus'), icon: <ProductionIcon />, path: '/manager/production' },
        { text: t('nav.batchApproval'), icon: <ApproveIcon />, path: '/manager/batches' },
        { text: t('nav.qualityControl'), icon: <QualityIcon />, path: '/manager/quality' },
        { text: 'Attendance Alerts', icon: <AttendanceIcon />, path: '/manager/attendance-alerts' },
        { text: t('nav.fleetTracking'), icon: <LocalShippingIcon />, path: '/manager/fleet' },
        { text: t('nav.inventoryTracking'), icon: <InventoryIcon />, path: '/manager/inventory' },
        { text: t('nav.reports'), icon: <ReportIcon />, path: '/manager/reports' },
      ];

  const handleDrawerToggle = () => {
    setMobileOpen(!mobileOpen);
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const drawer = (
    <Box>
      <Toolbar>
        <Typography variant="h6" noWrap component="div">
          {portalTitle}
        </Typography>
      </Toolbar>
      <Divider />
      <List>
        {menuItems.map((item) => (
          <ListItem key={item.text} disablePadding>
            <ListItemButton
              selected={location.pathname === item.path}
              onClick={() => {
                navigate(item.path);
                setMobileOpen(false);
              }}
            >
              <ListItemIcon>{item.icon}</ListItemIcon>
              <ListItemText primary={item.text} />
            </ListItemButton>
          </ListItem>
        ))}
      </List>
    </Box>
  );

  return (
    <Box sx={{ display: 'flex' }}>
      <AppBar
        position="fixed"
        sx={{
          width: { sm: `calc(100% - ${drawerWidth}px)` },
          ml: { sm: `${drawerWidth}px` },
        }}
      >
        <Toolbar sx={{ flexWrap: { xs: 'wrap', sm: 'nowrap' }, gap: 1 }}>
          <IconButton
            color="inherit"
            aria-label="open drawer"
            edge="start"
            onClick={handleDrawerToggle}
            sx={{ mr: 2, display: { sm: 'none' } }}
          >
            <MenuIcon />
          </IconButton>
          <Typography variant="h6" noWrap component="div" sx={{ flexGrow: 1 }}>
            {appBarTitle}
          </Typography>
          <TopBarActions />
          <Typography variant="body2" sx={{ mr: 2, display: { xs: 'none', md: 'block' } }}>
            {user?.firstName} {user?.lastName}
          </Typography>
          <Button color="inherit" startIcon={<LogoutIcon />} onClick={handleLogout}>
            {t('actions.logout')}
          </Button>
        </Toolbar>
      </AppBar>
      <Box
        component="nav"
        sx={{ width: { sm: drawerWidth }, flexShrink: { sm: 0 } }}
      >
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={handleDrawerToggle}
          ModalProps={{
            keepMounted: true,
          }}
          sx={{
            display: { xs: 'block', sm: 'none' },
            '& .MuiDrawer-paper': { boxSizing: 'border-box', width: drawerWidth },
          }}
        >
          {drawer}
        </Drawer>
        <Drawer
          variant="permanent"
          sx={{
            display: { xs: 'none', sm: 'block' },
            '& .MuiDrawer-paper': { boxSizing: 'border-box', width: drawerWidth },
          }}
          open
        >
          {drawer}
        </Drawer>
      </Box>
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          p: 3,
          width: { sm: `calc(100% - ${drawerWidth}px)` },
        }}
      >
        <Toolbar />
        <Outlet />
      </Box>
    </Box>
  );
};

export default ManagerLayout;
