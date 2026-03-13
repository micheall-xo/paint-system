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
  Button,
  CircularProgress,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Chip,
  Alert,
} from '@mui/material';
import {
  CheckCircle as ApproveIcon,
  Cancel as RejectIcon,
  Visibility as ViewIcon,
} from '@mui/icons-material';
import api from '../../services/api';

interface Batch {
  id: string;
  batch_number: string;
  product_name: string;
  product_sku: string;
  quantity: number;
  production_date: string;
  worker_name: string;
  qc_status: 'pending' | 'approved' | 'rejected';
  quality_control_data?: {
    viscosity: number;
    density: number;
    colorAccuracy: number;
    status: 'pending' | 'approved' | 'rejected';
    remarks?: string | null;
    testedAt: string;
    testedBy?: string | null;
  } | null;
}

const BatchApproval: React.FC = () => {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedBatch, setSelectedBatch] = useState<Batch | null>(null);
  const [viewDialog, setViewDialog] = useState(false);

  useEffect(() => {
    fetchPendingBatches();
  }, []);

  const fetchPendingBatches = async () => {
    try {
      const response = await api.get('/manager/batches/pending-approval');
      setBatches(response.data);
    } catch (error) {
      console.error('Failed to fetch pending batches:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async (batchId: string) => {
    if (!window.confirm('Approve this batch?')) return;
    try {
      await api.put(`/manager/batches/${batchId}/approve`);
      fetchPendingBatches();
      alert('Batch approved successfully');
    } catch (error: any) {
      alert(error.response?.data?.error || 'Failed to approve batch');
    }
  };

  const handleReject = async (batchId: string) => {
    if (!window.confirm('Reject this batch? This action cannot be undone.')) return;
    try {
      await api.put(`/manager/batches/${batchId}/reject`);
      fetchPendingBatches();
      alert('Batch rejected');
    } catch (error: any) {
      alert(error.response?.data?.error || 'Failed to reject batch');
    }
  };

  const openViewDialog = (batch: Batch) => {
    setSelectedBatch(batch);
    setViewDialog(true);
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
      <Typography variant="h4" gutterBottom>
        Batch Approval
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        Review and approve completed production batches
      </Typography>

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
              <TableCell>QC Status</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {batches.map((batch) => (
              <TableRow key={batch.id}>
                <TableCell sx={{ fontFamily: 'monospace' }}>
                  {batch.batch_number}
                </TableCell>
                <TableCell>{batch.product_name}</TableCell>
                <TableCell>{batch.product_sku}</TableCell>
                <TableCell>{batch.quantity}</TableCell>
                <TableCell>
                  {new Date(batch.production_date).toLocaleDateString()}
                </TableCell>
                <TableCell>{batch.worker_name || '-'}</TableCell>
                <TableCell>
                  <Chip
                    label={batch.qc_status}
                    size="small"
                    color={getQcColor(batch.qc_status) as any}
                  />
                </TableCell>
                <TableCell align="right">
                  <IconButton
                    size="small"
                    onClick={() => openViewDialog(batch)}
                    sx={{ mr: 1 }}
                  >
                    <ViewIcon />
                  </IconButton>
                  <IconButton
                    size="small"
                    color="success"
                    onClick={() => handleApprove(batch.id)}
                    sx={{ mr: 1 }}
                    disabled={batch.qc_status !== 'approved'}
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
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {batches.length === 0 && (
        <Paper sx={{ p: 4, textAlign: 'center', mt: 2 }}>
          <Typography variant="h6" color="text.secondary">
            No batches pending approval
          </Typography>
        </Paper>
      )}

      <Dialog open={viewDialog} onClose={() => setViewDialog(false)} maxWidth="md" fullWidth>
        <DialogTitle>Batch Details</DialogTitle>
        <DialogContent>
          {selectedBatch && (
            <Box sx={{ mt: 2 }}>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                Batch Number: <strong>{selectedBatch.batch_number}</strong>
              </Typography>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                Product: {selectedBatch.product_name}
              </Typography>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                SKU: {selectedBatch.product_sku}
              </Typography>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                Quantity: {selectedBatch.quantity}
              </Typography>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                Production Date: {new Date(selectedBatch.production_date).toLocaleDateString()}
              </Typography>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                Worker: {selectedBatch.worker_name}
              </Typography>
              <Box sx={{ mt: 2 }}>
                <Typography variant="h6" gutterBottom>
                  Quality Control Data
                </Typography>
                <Chip
                  label={selectedBatch.qc_status}
                  size="small"
                  color={getQcColor(selectedBatch.qc_status) as any}
                  sx={{ mb: 1.5 }}
                />
                {selectedBatch.quality_control_data ? (
                  <Paper sx={{ p: 2, backgroundColor: '#f5f5f5' }}>
                    <Typography variant="body2" gutterBottom>
                      Viscosity: {selectedBatch.quality_control_data.viscosity}
                    </Typography>
                    <Typography variant="body2" gutterBottom>
                      Density: {selectedBatch.quality_control_data.density}
                    </Typography>
                    <Typography variant="body2" gutterBottom>
                      Color Accuracy: {selectedBatch.quality_control_data.colorAccuracy}%
                    </Typography>
                    <Typography variant="body2" gutterBottom>
                      Result: {selectedBatch.quality_control_data.status}
                    </Typography>
                    <Typography variant="body2" gutterBottom>
                      Tested By: {selectedBatch.quality_control_data.testedBy || '-'}
                    </Typography>
                    <Typography variant="body2" gutterBottom>
                      Tested At: {new Date(selectedBatch.quality_control_data.testedAt).toLocaleString()}
                    </Typography>
                    <Typography variant="body2">
                      Remarks: {selectedBatch.quality_control_data.remarks || '-'}
                    </Typography>
                  </Paper>
                ) : (
                  <Alert severity="warning">No QC test has been recorded for this batch yet.</Alert>
                )}
              </Box>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setViewDialog(false)}>Close</Button>
          {selectedBatch && (
            <>
              <Button
                color="success"
                variant="contained"
                startIcon={<ApproveIcon />}
                onClick={() => {
                  handleApprove(selectedBatch.id);
                  setViewDialog(false);
                }}
                disabled={selectedBatch.qc_status !== 'approved'}
              >
                Approve
              </Button>
              <Button
                color="error"
                variant="outlined"
                startIcon={<RejectIcon />}
                onClick={() => {
                  handleReject(selectedBatch.id);
                  setViewDialog(false);
                }}
              >
                Reject
              </Button>
            </>
          )}
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default BatchApproval;
