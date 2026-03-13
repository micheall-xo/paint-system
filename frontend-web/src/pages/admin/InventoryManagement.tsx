import React, { useEffect, useState } from 'react';
import {
  Box,
  Paper,
  Typography,
  Grid,
  CircularProgress,
  Alert,
  TextField,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  TableContainer,
  Chip,
  Stack,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from '@mui/material';
import api from '../../services/api';

interface InventoryStats {
  totalProducts: number;
  totalBatches: number;
  lowStockItems: number;
  totalMaterials: number;
}

interface MaterialRow {
  id: string;
  name: string;
  unit: string;
  current_stock: number;
  reorder_level: number;
  low_stock: boolean;
}

const InventoryManagement: React.FC = () => {
  const [stats, setStats] = useState<InventoryStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [materials, setMaterials] = useState<MaterialRow[]>([]);
  const [search, setSearch] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [addError, setAddError] = useState('');
  const [newMaterial, setNewMaterial] = useState({
    name: '',
    unit: '',
    currentStock: '',
    reorderLevel: '',
  });

  useEffect(() => {
    fetchInventoryData();
  }, [search]);

  const fetchInventoryData = async () => {
    setLoading(true);
    setErrorMessage('');
    try {
      const [statsResponse, materialsResponse] = await Promise.all([
        api.get('/admin/inventory/stats'),
        api.get(`/admin/materials?limit=200&search=${encodeURIComponent(search)}`),
      ]);
      setStats(statsResponse.data);
      setMaterials(materialsResponse.data);
    } catch (error) {
      console.error('Failed to fetch inventory stats:', error);
      setErrorMessage('Inventory data is taking too long to load. Please refresh.');
    } finally {
      setLoading(false);
    }
  };

  const handleAddMaterial = async () => {
    try {
      setAddError('');
      await api.post('/admin/materials', {
        name: newMaterial.name.trim(),
        unit: newMaterial.unit.trim(),
        currentStock: newMaterial.currentStock ? parseFloat(newMaterial.currentStock) : 0,
        reorderLevel: newMaterial.reorderLevel ? parseFloat(newMaterial.reorderLevel) : 0,
      });
      setAddDialogOpen(false);
      setNewMaterial({ name: '', unit: '', currentStock: '', reorderLevel: '' });
      fetchInventoryData();
    } catch (error: any) {
      const message =
        error.response?.data?.error ||
        error.response?.data?.message ||
        `Failed to add material (status ${error.response?.status || 'unknown'})`;
      setAddError(message);
    }
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        Inventory Management
      </Typography>

      <Grid container spacing={3} sx={{ mt: 2 }}>
        <Grid item xs={12} sm={6} md={3}>
          <Paper sx={{ p: 3 }}>
            <Typography color="textSecondary" gutterBottom>
              Total Products
            </Typography>
            <Typography variant="h4">{stats?.totalProducts || 0}</Typography>
          </Paper>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Paper sx={{ p: 3 }}>
            <Typography color="textSecondary" gutterBottom>
              Total Batches
            </Typography>
            <Typography variant="h4">{stats?.totalBatches || 0}</Typography>
          </Paper>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Paper sx={{ p: 3 }}>
            <Typography color="textSecondary" gutterBottom>
              Low Stock Items
            </Typography>
            <Typography variant="h4" color="error">
              {stats?.lowStockItems || 0}
            </Typography>
          </Paper>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Paper sx={{ p: 3 }}>
            <Typography color="textSecondary" gutterBottom>
              Total Materials
            </Typography>
            <Typography variant="h4">{stats?.totalMaterials || 0}</Typography>
          </Paper>
        </Grid>
      </Grid>

      {errorMessage && (
        <Alert severity="warning" sx={{ mt: 3 }}>
          {errorMessage}
        </Alert>
      )}

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mt: 4, mb: 2 }}>
        <TextField
          label="Search materials"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          size="small"
          sx={{ maxWidth: 320 }}
        />
        <Button variant="contained" onClick={() => setAddDialogOpen(true)}>
          Add Material
        </Button>
      </Stack>

      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Material</TableCell>
              <TableCell>Unit</TableCell>
              <TableCell>Current Stock</TableCell>
              <TableCell>Reorder Level</TableCell>
              <TableCell>Status</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {materials.map((material) => (
              <TableRow key={material.id}>
                <TableCell>{material.name}</TableCell>
                <TableCell>{material.unit}</TableCell>
                <TableCell>{material.current_stock}</TableCell>
                <TableCell>{material.reorder_level}</TableCell>
                <TableCell>
                  <Chip
                    label={material.low_stock ? 'Low stock' : 'Healthy'}
                    color={material.low_stock ? 'warning' : 'success'}
                    size="small"
                  />
                </TableCell>
              </TableRow>
            ))}
            {materials.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} align="center">
                  No materials found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={addDialogOpen} onClose={() => setAddDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Add Material</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {addError && (
              <Alert severity="error">{addError}</Alert>
            )}
            <TextField
              label="Material Name"
              value={newMaterial.name}
              onChange={(e) => setNewMaterial((prev) => ({ ...prev, name: e.target.value }))}
              fullWidth
            />
            <TextField
              label="Unit (e.g., kg, L)"
              value={newMaterial.unit}
              onChange={(e) => setNewMaterial((prev) => ({ ...prev, unit: e.target.value }))}
              fullWidth
            />
            <TextField
              label="Current Stock"
              type="number"
              value={newMaterial.currentStock}
              onChange={(e) => setNewMaterial((prev) => ({ ...prev, currentStock: e.target.value }))}
              inputProps={{ min: '0', step: '0.01' }}
              fullWidth
            />
            <TextField
              label="Reorder Level"
              type="number"
              value={newMaterial.reorderLevel}
              onChange={(e) => setNewMaterial((prev) => ({ ...prev, reorderLevel: e.target.value }))}
              inputProps={{ min: '0', step: '0.01' }}
              fullWidth
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAddDialogOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={handleAddMaterial}
            disabled={!newMaterial.name.trim() || !newMaterial.unit.trim()}
          >
            Save
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default InventoryManagement;
