import React, { useEffect, useState } from 'react';
import {
  Box,
  Typography,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  CircularProgress,
  Button,
} from '@mui/material';
import { Refresh as RefreshIcon } from '@mui/icons-material';
import api from '../../services/api';

interface ProductionBatch {
  id: string;
  batch_number: string;
  product_name: string;
  quantity: number;
  production_date: string;
  status: string;
  qc_status: 'pending' | 'approved' | 'rejected';
  worker_name: string;
  pending_tasks: number;
  in_progress_tasks: number;
  latest_qc_result?: string | null;
  latest_qc_tested_at?: string | null;
}

const ProductionStatus: React.FC = () => {
  const [batches, setBatches] = useState<ProductionBatch[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchProductionStatus();
  }, []);

  const fetchProductionStatus = async () => {
    try {
      const response = await api.get('/manager/production/status');
      setBatches(response.data);
    } catch (error) {
      console.error('Failed to fetch production status:', error);
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'success';
      case 'packaging':
        return 'info';
      case 'testing':
        return 'warning';
      case 'in_progress':
        return 'info';
      case 'pending':
        return 'warning';
      default:
        return 'default';
    }
  };

  const getQcColor = (status: string) => {
    switch (status) {
      case 'approved':
        return 'success';
      case 'rejected':
        return 'error';
      default:
        return 'warning';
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
      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 3 }}>
        <Typography variant="h4">Production Status</Typography>
        <Button variant="outlined" startIcon={<RefreshIcon />} onClick={fetchProductionStatus}>
          Refresh
        </Button>
      </Box>

      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Batch Number</TableCell>
              <TableCell>Product</TableCell>
              <TableCell>Quantity</TableCell>
              <TableCell>Production Date</TableCell>
              <TableCell>Worker</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>QC</TableCell>
              <TableCell>Tasks</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {batches.map((batch) => (
              <TableRow key={batch.id}>
                <TableCell sx={{ fontFamily: 'monospace' }}>
                  {batch.batch_number}
                </TableCell>
                <TableCell>{batch.product_name}</TableCell>
                <TableCell>{batch.quantity}</TableCell>
                <TableCell>
                  {new Date(batch.production_date).toLocaleDateString()}
                </TableCell>
                <TableCell>{batch.worker_name || '-'}</TableCell>
                <TableCell>
                  <Chip
                    label={batch.status}
                    size="small"
                    color={getStatusColor(batch.status) as any}
                  />
                </TableCell>
                <TableCell>
                  <Chip
                    label={batch.qc_status}
                    size="small"
                    color={getQcColor(batch.qc_status) as any}
                  />
                  <Typography variant="caption" display="block" color="text.secondary" sx={{ mt: 0.5 }}>
                    {batch.latest_qc_tested_at
                      ? `${batch.latest_qc_result || batch.qc_status} at ${new Date(batch.latest_qc_tested_at).toLocaleString()}`
                      : 'No QC test yet'}
                  </Typography>
                </TableCell>
                <TableCell>
                  Pending: {batch.pending_tasks || 0} | In Progress: {batch.in_progress_tasks || 0}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {batches.length === 0 && (
        <Paper sx={{ p: 4, textAlign: 'center', mt: 2 }}>
          <Typography variant="h6" color="text.secondary">
            No active production batches
          </Typography>
        </Paper>
      )}
    </Box>
  );
};

export default ProductionStatus;
