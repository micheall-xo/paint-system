import React, { useState } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { Box,Drawer,AppBar,Toolbar,List,Typography,Divider,IconButton,ListItem,ListItemButton,ListItemIcon,ListItemText,Button,} from '@mui/material';
import { Menu as MenuIcon,Dashboard as DashboardIcon,People as PeopleIcon,Payment as PaymentIcon,Inventory as InventoryIcon,Assessment as AssessmentIcon,Security as SecurityIcon,History as HistoryIcon,LocalOffer as LocalOfferIcon,Category as CategoryIcon,Logout as LogoutIcon,LocalShipping as LocalShippingIcon,} from '@mui/icons-material';
import { useAuthStore } from '../../store/authStore';
import { useI18n } from '../../i18n/I18nProvider';
import TopBarActions from '../shared/TopBarActions';

const drawerWidth = 240;

const AdminLayout: React.FC = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuthStore();
  const { t } = useI18n();

  const menuItems = [
    { text: t('nav.dashboard'), icon: <DashboardIcon />, path: '/admin' },
    { text: t('nav.users'), icon: <PeopleIcon />, path: '/admin/users' },
    { text: t('nav.transactions'), icon: <PaymentIcon />, path: '/admin/transactions' },
    { text: t('nav.batches'), icon: <InventoryIcon />, path: '/admin/batches' },
    { text: t('nav.inventory'), icon: <InventoryIcon />, path: '/admin/inventory' },
    { text: t('nav.products'), icon: <CategoryIcon />, path: '/admin/products' },
    { text: t('nav.pricing'), icon: <LocalOfferIcon />, path: '/admin/pricing' },
    { text: t('nav.analytics'), icon: <AssessmentIcon />, path: '/admin/analytics' },
    { text: t('nav.auditLogs'), icon: <HistoryIcon />, path: '/admin/audit-logs' },
    { text: t('nav.integrity'), icon: <SecurityIcon />, path: '/admin/integrity' },
    { text: t('nav.fleetTracking'), icon: <LocalShippingIcon />, path: '/admin/fleet' },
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
          {t('app.name')}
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
            {t('portal.admin')}
          </Typography>
          <TopBarActions />
          <Typography variant="body2" sx={{ mr: 2, display: { xs: 'none', md: 'block' } }}>
            {user?.firstName
              ? user.firstName.charAt(0).toUpperCase() + user.firstName.slice(1)
              : ''} {user?.lastName}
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

export default AdminLayout;
