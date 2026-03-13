import React, { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import {
  History as HistoryIcon,
  Refresh as RefreshIcon,
  Science as ScienceIcon,
} from '@mui/icons-material';
import api from '../../services/api';

type Batch = {
  id: string;
  batch_number: string;
  product_name: string;
  product_sku: string;
  quantity: number;
  production_date: string | null;
  status: string;
  qc_status: 'pending' | 'approved' | 'rejected';
  worker_name: string | null;
  latest_viscosity: number | string | null;
  latest_density: number | string | null;
  latest_color_accuracy: number | string | null;
  latest_qc_result: 'pending' | 'approved' | 'rejected' | null;
  latest_qc_remarks: string | null;
  latest_qc_tested_at: string | null;
  latest_qc_tested_by: string | null;
  qc_test_count: number | string;
};

type QCTest = {
  id: string;
  viscosity: number | string;
  density: number | string;
  color_accuracy: number | string;
  status: 'pending' | 'approved' | 'rejected';
  remarks: string | null;
  tested_at: string;
  tested_by_name: string | null;
};

const emptyForm = {
  viscosity: '',
  density: '',
  colorAccuracy: '',
  status: 'pending',
  remarks: '',
};

const QualityControl: React.FC = () => {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [qcStatusFilter, setQcStatusFilter] = useState('');
  const [batchStatusFilter, setBatchStatusFilter] = useState('');
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [selectedBatch, setSelectedBatch] = useState<Batch | null>(null);
  const [recordDialogOpen, setRecordDialogOpen] = useState(false);
  const [historyDialogOpen, setHistoryDialogOpen] = useState(false);
  const [history, setHistory] = useState<QCTest[]>([]);
  const [formData, setFormData] = useState(emptyForm);

  useEffect(() => {
    fetchBatches();
  }, [qcStatusFilter, batchStatusFilter]);

  const fetchBatches = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (qcStatusFilter) params.append('qcStatus', qcStatusFilter);
      if (batchStatusFilter) params.append('status', batchStatusFilter);
      params.append('limit', '150');

      const response = await api.get(`/operations/qc/batches?${params.toString()}`);
      setBatches(Array.isArray(response.data) ? response.data : []);
    } catch (error: any) {
      setNotice({
        type: 'error',
        text: error?.response?.data?.error || 'Failed to load quality control batches.',
      });
    } finally {
      setLoading(false);
    }
  };

  const openRecordDialog = (batch: Batch) => {
    setSelectedBatch(batch);
    setFormData({
      viscosity: batch.latest_viscosity ? String(batch.latest_viscosity) : '',
      density: batch.latest_density ? String(batch.latest_density) : '',
      colorAccuracy: batch.latest_color_accuracy ? String(batch.latest_color_accuracy) : '',
      status: batch.qc_status || 'pending',
      remarks: batch.latest_qc_remarks || '',
    });
    setRecordDialogOpen(true);
  };

  const openHistoryDialog = async (batch: Batch) => {
    setSelectedBatch(batch);
    setHistory([]);
    setHistoryDialogOpen(true);
    setHistoryLoading(true);

    try {
      const response = await api.get(`/operations/batches/${batch.id}/qc-tests`);
      setHistory(Array.isArray(response.data?.tests) ? response.data.tests : []);
    } catch (error: any) {
      setNotice({
        type: 'error',
        text: error?.response?.data?.error || 'Failed to load QC history.',
      });
      setHistoryDialogOpen(false);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleRecordResult = async () => {
    if (!selectedBatch) {
      return;
    }

    const viscosity = Number(formData.viscosity);
    const density = Number(formData.density);
    const colorAccuracy = Number(formData.colorAccuracy);

    if (!Number.isFinite(viscosity) || viscosity <= 0) {
      setNotice({ type: 'error', text: 'Viscosity must be a positive number.' });
      return;
    }
    if (!Number.isFinite(density) || density <= 0) {
      setNotice({ type: 'error', text: 'Density must be a positive number.' });
      return;
    }
    if (!Number.isFinite(colorAccuracy) || colorAccuracy < 0 || colorAccuracy > 100) {
      setNotice({ type: 'error', text: 'Color accuracy must be between 0 and 100.' });
      return;
    }

    setSaving(true);
    try {
      await api.post(`/operations/batches/${selectedBatch.id}/qc-tests`, {
        viscosity,
        density,
        colorAccuracy,
        status: formData.status,
        remarks: formData.remarks.trim() || undefined,
      });
      setRecordDialogOpen(false);
      setFormData(emptyForm);
      setSelectedBatch(null);
      setNotice({ type: 'success', text: 'QC results recorded successfully.' });
      await fetchBatches();
    } catch (error: any) {
      setNotice({
        type: 'error',
        text: error?.response?.data?.error || 'Failed to record QC results.',
      });
    } finally {
      setSaving(false);
    }
  };

  const getQcColor = (status: string | null) => {
    if (status === 'approved') return 'success';
    if (status === 'rejected') return 'error';
    return 'warning';
  };

  const getBatchStatusColor = (status: string) => {
    if (status === 'packaging') return 'info';
    if (status === 'completed') return 'success';
    if (status === 'testing') return 'warning';
    return 'default';
  };

  const formatMetric = (value: number | string | null, digits = 2) => {
    if (value === null || value === undefined || value === '') {
      return '-';
    }
    const numericValue = Number(value);
    return Number.isFinite(numericValue) ? numericValue.toFixed(digits) : String(value);
  };

  const formatPercentage = (value: number | string | null) => {
    const formatted = formatMetric(value, 1);
    return formatted === '-' ? formatted : `${formatted}%`;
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
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, mb: 3, flexWrap: 'wrap' }}>
        <Box>
          <Typography variant="h4" gutterBottom>
            Quality Control
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Record viscosity, density, and color accuracy results. Packaging stays blocked until QC is approved.
          </Typography>
        </Box>
        <Button variant="outlined" startIcon={<RefreshIcon />} onClick={fetchBatches}>
          Refresh
        </Button>
      </Box>

      {notice && (
        <Alert severity={notice.type} sx={{ mb: 2 }} onClose={() => setNotice(null)}>
          {notice.text}
        </Alert>
      )}

      <Alert severity="info" sx={{ mb: 3 }}>
        Packaging cannot begin until the batch QC status is <strong>approved</strong>.
      </Alert>

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 3 }}>
        <TextField
          select
          label="QC Status"
          size="small"
          value={qcStatusFilter}
          onChange={(event) => setQcStatusFilter(event.target.value)}
          sx={{ minWidth: 180 }}
        >
          <MenuItem value="">All QC Statuses</MenuItem>
          <MenuItem value="pending">Pending</MenuItem>
          <MenuItem value="approved">Approved</MenuItem>
          <MenuItem value="rejected">Rejected</MenuItem>
        </TextField>
        <TextField
          select
          label="Batch Status"
          size="small"
          value={batchStatusFilter}
          onChange={(event) => setBatchStatusFilter(event.target.value)}
          sx={{ minWidth: 180 }}
        >
          <MenuItem value="">All Batch Statuses</MenuItem>
          <MenuItem value="pending">Pending</MenuItem>
          <MenuItem value="mixing">Mixing</MenuItem>
          <MenuItem value="testing">Testing</MenuItem>
          <MenuItem value="packaging">Packaging</MenuItem>
          <MenuItem value="completed">Completed</MenuItem>
          <MenuItem value="approved">Approved</MenuItem>
          <MenuItem value="rejected">Rejected</MenuItem>
        </TextField>
      </Stack>

      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Batch</TableCell>
              <TableCell>Product</TableCell>
              <TableCell>Batch Status</TableCell>
              <TableCell>QC Status</TableCell>
              <TableCell>Latest Results</TableCell>
              <TableCell>Last Test</TableCell>
              <TableCell>Tests</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {batches.map((batch) => (
              <TableRow key={batch.id}>
                <TableCell>
                  <Typography sx={{ fontFamily: 'monospace' }}>{batch.batch_number}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    {batch.production_date ? new Date(batch.production_date).toLocaleDateString() : 'No production date'}
                  </Typography>
                </TableCell>
                <TableCell>
                  <Typography variant="body2">{batch.product_name}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    {batch.product_sku} | Worker: {batch.worker_name || '-'}
                  </Typography>
                </TableCell>
                <TableCell>
                  <Chip label={batch.status} size="small" color={getBatchStatusColor(batch.status) as any} />
                </TableCell>
                <TableCell>
                  <Chip label={batch.qc_status} size="small" color={getQcColor(batch.qc_status) as any} />
                </TableCell>
                <TableCell>
                  <Typography variant="body2">Viscosity: {formatMetric(batch.latest_viscosity, 3)}</Typography>
                  <Typography variant="body2">Density: {formatMetric(batch.latest_density, 3)}</Typography>
                  <Typography variant="body2">Color: {formatPercentage(batch.latest_color_accuracy)}</Typography>
                </TableCell>
                <TableCell>
                  {batch.latest_qc_tested_at ? (
                    <>
                      <Typography variant="body2">{batch.latest_qc_tested_by || 'Unassigned'}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {new Date(batch.latest_qc_tested_at).toLocaleString()} | {batch.latest_qc_result || 'pending'}
                      </Typography>
                    </>
                  ) : (
                    <Typography variant="body2" color="text.secondary">
                      No QC test recorded
                    </Typography>
                  )}
                </TableCell>
                <TableCell>{Number(batch.qc_test_count || 0)}</TableCell>
                <TableCell align="right">
                  <Button
                    size="small"
                    startIcon={<ScienceIcon />}
                    variant="contained"
                    onClick={() => openRecordDialog(batch)}
                    sx={{ mr: 1, mb: { xs: 1, sm: 0 } }}
                  >
                    Record
                  </Button>
                  <Button
                    size="small"
                    startIcon={<HistoryIcon />}
                    variant="outlined"
                    onClick={() => openHistoryDialog(batch)}
                  >
                    History
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {batches.length === 0 && (
        <Paper sx={{ mt: 2, p: 4, textAlign: 'center' }}>
          <Typography variant="h6" color="text.secondary">
            No batches found for the selected filters.
          </Typography>
        </Paper>
      )}

      <Dialog open={recordDialogOpen} onClose={() => setRecordDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Record QC Result</DialogTitle>
        <DialogContent>
          {selectedBatch && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1, mb: 2 }}>
              {selectedBatch.batch_number} | {selectedBatch.product_name}
            </Typography>
          )}

          <Stack spacing={2}>
            <TextField
              label="Viscosity"
              type="number"
              value={formData.viscosity}
              onChange={(event) => setFormData((prev) => ({ ...prev, viscosity: event.target.value }))}
              inputProps={{ min: 0, step: '0.001' }}
              fullWidth
            />
            <TextField
              label="Density"
              type="number"
              value={formData.density}
              onChange={(event) => setFormData((prev) => ({ ...prev, density: event.target.value }))}
              inputProps={{ min: 0, step: '0.001' }}
              fullWidth
            />
            <TextField
              label="Color Accuracy (%)"
              type="number"
              value={formData.colorAccuracy}
              onChange={(event) => setFormData((prev) => ({ ...prev, colorAccuracy: event.target.value }))}
              inputProps={{ min: 0, max: 100, step: '0.1' }}
              fullWidth
            />
            <TextField
              select
              label="QC Status"
              value={formData.status}
              onChange={(event) => setFormData((prev) => ({ ...prev, status: event.target.value }))}
              fullWidth
            >
              <MenuItem value="pending">Pending</MenuItem>
              <MenuItem value="approved">Approved</MenuItem>
              <MenuItem value="rejected">Rejected</MenuItem>
            </TextField>
            <TextField
              label="Remarks"
              value={formData.remarks}
              onChange={(event) => setFormData((prev) => ({ ...prev, remarks: event.target.value }))}
              multiline
              minRows={3}
              fullWidth
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRecordDialogOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={handleRecordResult} disabled={saving}>
            {saving ? 'Saving...' : 'Save Result'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={historyDialogOpen} onClose={() => setHistoryDialogOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>QC Test History</DialogTitle>
        <DialogContent>
          {selectedBatch && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1, mb: 2 }}>
              {selectedBatch.batch_number} | {selectedBatch.product_name}
            </Typography>
          )}

          {historyLoading ? (
            <Box display="flex" justifyContent="center" py={4}>
              <CircularProgress size={28} />
            </Box>
          ) : history.length === 0 ? (
            <Alert severity="info">No QC tests have been recorded for this batch yet.</Alert>
          ) : (
            <TableContainer component={Paper} variant="outlined">
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Measured At</TableCell>
                    <TableCell>Technician</TableCell>
                    <TableCell>Viscosity</TableCell>
                    <TableCell>Density</TableCell>
                    <TableCell>Color Accuracy</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Remarks</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {history.map((test) => (
                    <TableRow key={test.id}>
                      <TableCell>{new Date(test.tested_at).toLocaleString()}</TableCell>
                      <TableCell>{test.tested_by_name || '-'}</TableCell>
                      <TableCell>{formatMetric(test.viscosity, 3)}</TableCell>
                      <TableCell>{formatMetric(test.density, 3)}</TableCell>
                      <TableCell>{formatPercentage(test.color_accuracy)}</TableCell>
                      <TableCell>
                        <Chip label={test.status} size="small" color={getQcColor(test.status) as any} />
                      </TableCell>
                      <TableCell>{test.remarks || '-'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setHistoryDialogOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default QualityControl;
