import React, { useEffect, useState } from 'react';
import {
  Box,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  TextField,
  MenuItem,
  Button,
  Chip,
  Typography,
  CircularProgress,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Stack,
} from '@mui/material';
import {
  CheckCircle as ApproveIcon,
  Cancel as RejectIcon,
  Refresh as RefreshIcon,
} from '@mui/icons-material';
import api from '../../services/api';

interface Batch {
  id: string;
  batch_number: string;
  product_name: string;
  product_sku: string;
  quantity: number;
  production_date: string;
  status: string;
  worker_name: string;
  approver_name: string;
}

interface ProductOption {
  id: string;
  name: string;
  sku: string;
}

interface WorkerOption {
  id: string;
  first_name: string;
  last_name: string;
}

const BatchManagement: React.FC = () => {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [statusFilter, setStatusFilter] = useState('');
  const [total, setTotal] = useState(0);
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [workers, setWorkers] = useState<WorkerOption[]>([]);
  const [newBatch, setNewBatch] = useState({
    batchNumber: '',
    productId: '',
    quantity: '',
    productionDate: '',
    expiryDate: '',
    assignedWorkerId: '',
    status: 'pending',
  });

  useEffect(() => {
    fetchBatches();
  }, [page, rowsPerPage, statusFilter]);

  const fetchBatches = async () => {
    try {
      const params = new URLSearchParams({
        page: (page + 1).toString(),
        limit: rowsPerPage.toString(),
      });
      if (statusFilter) params.append('status', statusFilter);

      const response = await api.get(`/admin/batches?${params}`);
      const payload = response.data;
      setBatches(payload.batches || payload);
      setTotal(payload.total ?? payload.batches?.length ?? payload.length ?? 0);
    } catch (error) {
      console.error('Failed to fetch batches:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadBatchFormOptions = async () => {
    try {
      const [productsResponse, usersResponse] = await Promise.all([
        api.get('/admin/products?limit=200'),
        api.get('/admin/users?limit=200&role=worker'),
      ]);
      setProducts(productsResponse.data);
      setWorkers(usersResponse.data.users || []);
    } catch (error) {
      console.error('Failed to load batch form options:', error);
    }
  };

  const handleOpenAddDialog = async () => {
    setAddDialogOpen(true);
    if (products.length === 0 || workers.length === 0) {
      await loadBatchFormOptions();
    }
  };

  const handleAddBatch = async () => {
    try {
      await api.post('/admin/batches', {
        batchNumber: newBatch.batchNumber.trim(),
        productId: newBatch.productId,
        quantity: parseFloat(newBatch.quantity),
        productionDate: newBatch.productionDate || undefined,
        expiryDate: newBatch.expiryDate || undefined,
        assignedWorkerId: newBatch.assignedWorkerId || undefined,
        status: newBatch.status,
      });
      setAddDialogOpen(false);
      setNewBatch({
        batchNumber: '',
        productId: '',
        quantity: '',
        productionDate: '',
        expiryDate: '',
        assignedWorkerId: '',
        status: 'pending',
      });
      fetchBatches();
    } catch (error: any) {
      alert(error.response?.data?.error || 'Failed to add batch');
    }
  };

  const handleApprove = async (batchId: string) => {
    if (!window.confirm('Approve this batch?')) return;
    try {
      await api.put(`/admin/batches/${batchId}/approve`);
      fetchBatches();
    } catch (error: any) {
      alert(error.response?.data?.error || 'Failed to approve batch');
    }
  };

  const handleReject = async (batchId: string) => {
    if (!window.confirm('Reject this batch?')) return;
    try {
      await api.put(`/admin/batches/${batchId}/reject`);
      fetchBatches();
    } catch (error: any) {
      alert(error.response?.data?.error || 'Failed to reject batch');
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'approved':
        return 'success';
      case 'completed':
        return 'info';
      case 'pending':
        return 'warning';
      case 'rejected':
        return 'error';
      default:
        return 'default';
    }
  };

  if (loading && batches.length === 0) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 3 }}>
        <Typography variant="h4">Batch Management</Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button variant="contained" onClick={handleOpenAddDialog}>
            Add Batch
          </Button>
          <Button variant="outlined" startIcon={<RefreshIcon />} onClick={fetchBatches}>
            Refresh
          </Button>
        </Box>
      </Box>

      <Box sx={{ mb: 3 }}>
        <TextField
          select
          label="Status Filter"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          size="small"
          sx={{ minWidth: 200 }}
        >
          <MenuItem value="">All Status</MenuItem>
          <MenuItem value="pending">Pending</MenuItem>
          <MenuItem value="in_progress">In Progress</MenuItem>
          <MenuItem value="completed">Completed</MenuItem>
          <MenuItem value="approved">Approved</MenuItem>
          <MenuItem value="rejected">Rejected</MenuItem>
        </TextField>
      </Box>

      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Batch Number</TableCell>
              <TableCell>Product</TableCell>
              <TableCell>SKU</TableCell>
              <TableCell>Quantity</TableCell>
              <TableCell>Production Date</TableCell>
              <TableCell>Worker</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Approver</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {batches.map((batch) => (
              <TableRow key={batch.id}>
                <TableCell sx={{ fontFamily: 'monospace' }}>{batch.batch_number}</TableCell>
                <TableCell>{batch.product_name}</TableCell>
                <TableCell>{batch.product_sku}</TableCell>
                <TableCell>{batch.quantity}</TableCell>
                <TableCell>{new Date(batch.production_date).toLocaleDateString()}</TableCell>
                <TableCell>{batch.worker_name || '-'}</TableCell>
                <TableCell>
                  <Chip
                    label={batch.status}
                    size="small"
                    color={getStatusColor(batch.status) as any}
                  />
                </TableCell>
                <TableCell>{batch.approver_name || '-'}</TableCell>
                <TableCell align="right">
                  {batch.status === 'completed' && (
                    <>
                      <IconButton
                        size="small"
                        color="success"
                        onClick={() => handleApprove(batch.id)}
                      >
                        <ApproveIcon />
                      </IconButton>
                      <IconButton
                        size="small"
                        color="error"
                        onClick={() => handleReject(batch.id)}
                      >
                        <RejectIcon />
                      </IconButton>
                    </>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      <TablePagination
        component="div"
        count={total}
        page={page}
        onPageChange={(_, newPage) => setPage(newPage)}
        rowsPerPage={rowsPerPage}
        onRowsPerPageChange={(e) => {
          setRowsPerPage(parseInt(e.target.value, 10));
          setPage(0);
        }}
      />

      <Dialog open={addDialogOpen} onClose={() => setAddDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Add Batch</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField
              label="Batch Number"
              value={newBatch.batchNumber}
              onChange={(e) => setNewBatch((prev) => ({ ...prev, batchNumber: e.target.value }))}
              fullWidth
            />
            <TextField
              select
              label="Product"
              value={newBatch.productId}
              onChange={(e) => setNewBatch((prev) => ({ ...prev, productId: e.target.value }))}
              fullWidth
            >
              {products.map((product) => (
                <MenuItem key={product.id} value={product.id}>
                  {product.name} ({product.sku})
                </MenuItem>
              ))}
            </TextField>
            <TextField
              label="Quantity"
              type="number"
              value={newBatch.quantity}
              onChange={(e) => setNewBatch((prev) => ({ ...prev, quantity: e.target.value }))}
              inputProps={{ min: '0', step: '0.01' }}
              fullWidth
            />
            <TextField
              label="Production Date"
              type="date"
              value={newBatch.productionDate}
              onChange={(e) => setNewBatch((prev) => ({ ...prev, productionDate: e.target.value }))}
              InputLabelProps={{ shrink: true }}
              fullWidth
            />
            <TextField
              label="Expiry Date"
              type="date"
              value={newBatch.expiryDate}
              onChange={(e) => setNewBatch((prev) => ({ ...prev, expiryDate: e.target.value }))}
              InputLabelProps={{ shrink: true }}
              fullWidth
            />
            <TextField
              select
              label="Assigned Worker"
              value={newBatch.assignedWorkerId}
              onChange={(e) => setNewBatch((prev) => ({ ...prev, assignedWorkerId: e.target.value }))}
              fullWidth
            >
              <MenuItem value="">Unassigned</MenuItem>
              {workers.map((worker) => (
                <MenuItem key={worker.id} value={worker.id}>
                  {worker.first_name} {worker.last_name}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              label="Status"
              value={newBatch.status}
              onChange={(e) => setNewBatch((prev) => ({ ...prev, status: e.target.value }))}
              fullWidth
            >
              <MenuItem value="pending">Pending</MenuItem>
              <MenuItem value="in_progress">In Progress</MenuItem>
              <MenuItem value="completed">Completed</MenuItem>
              <MenuItem value="approved">Approved</MenuItem>
              <MenuItem value="rejected">Rejected</MenuItem>
            </TextField>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAddDialogOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={handleAddBatch}
            disabled={!newBatch.batchNumber.trim() || !newBatch.productId || !newBatch.quantity}
          >
            Save
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default BatchManagement;
