import React, { useEffect, useMemo, useState } from 'react';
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
  Grid,
  IconButton,
  MenuItem,
  Paper,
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
  Add as AddIcon,
  Build as CorrectionIcon,
  Edit as EditIcon,
  Visibility as ViewIcon,
} from '@mui/icons-material';
import api from '../../services/api';

type MaterialUsed = {
  materialId: string;
  materialName: string;
  materialSku: string | null;
  quantityUsed: number;
  unit: string;
  createdAt: string;
};

type Batch = {
  id: string;
  batch_number: string;
  product_id?: string;
  product_name: string;
  product_sku?: string;
  formula_id: string | null;
  formula_code: string | null;
  formula_name: string | null;
  quantity: number;
  planned_output: number;
  actual_output: number;
  waste_quantity: number;
  production_start_at: string | null;
  production_end_at: string | null;
  production_date: string | null;
  status: string;
  qc_status: 'pending' | 'approved' | 'rejected';
  materials_used?: MaterialUsed[];
};

type Product = {
  id: string;
  name: string;
  sku: string;
};

type Formula = {
  id: string;
  formula_code: string;
  name: string;
};

const statusOptions = ['mixing', 'testing', 'packaging', 'completed'] as const;

const Production: React.FC = () => {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [formulas, setFormulas] = useState<Formula[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [viewOpen, setViewOpen] = useState(false);
  const [correctionOpen, setCorrectionOpen] = useState(false);

  const [selectedBatch, setSelectedBatch] = useState<Batch | null>(null);

  const [formData, setFormData] = useState({
    productId: '',
    formulaId: '',
    quantity: '',
    plannedOutput: '',
    actualOutput: '',
    productionDate: new Date().toISOString().split('T')[0],
    expiryDate: '',
  });

  const [correctionData, setCorrectionData] = useState({
    reason: '',
    nextStatus: 'mixing',
    correctionDataJson: '{\n  "adjustment": "recalibrated pigment ratio"\n}',
  });

  const selectedProduct = useMemo(
    () => products.find((product) => product.id === formData.productId) || null,
    [products, formData.productId]
  );

  useEffect(() => {
    bootstrap();
  }, []);

  const bootstrap = async () => {
    setLoading(true);
    await Promise.all([fetchBatches(), fetchProducts(), fetchFormulas()]);
    setLoading(false);
  };

  const fetchBatches = async () => {
    try {
      const response = await api.get('/worker/history?limit=100');
      const list = Array.isArray(response.data) ? response.data : [];
      setBatches(
        list.map((row: any) => ({
          ...row,
          planned_output: Number(row.planned_output || 0),
          actual_output: Number(row.actual_output || 0),
          waste_quantity: Number(row.waste_quantity || 0),
          quantity: Number(row.quantity || 0),
          materials_used: Array.isArray(row.materials_used) ? row.materials_used : [],
        }))
      );
    } catch (error: any) {
      setNotice({ type: 'error', text: error?.response?.data?.error || 'Failed to fetch batches.' });
    }
  };

  const fetchProducts = async () => {
    try {
      const response = await api.get('/worker/products?limit=200');
      setProducts(Array.isArray(response.data) ? response.data : []);
    } catch (error: any) {
      setNotice({ type: 'error', text: error?.response?.data?.error || 'Failed to fetch products.' });
    }
  };

  const fetchFormulas = async () => {
    try {
      const response = await api.get('/operations/formulas');
      setFormulas(Array.isArray(response.data) ? response.data : []);
    } catch (error: any) {
      setNotice({ type: 'error', text: error?.response?.data?.error || 'Failed to fetch formulas.' });
    }
  };

  const resetForm = () => {
    setFormData({
      productId: '',
      formulaId: '',
      quantity: '',
      plannedOutput: '',
      actualOutput: '',
      productionDate: new Date().toISOString().split('T')[0],
      expiryDate: '',
    });
  };

  const parseNumber = (value: string) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  };

  const handleCreateBatch = async () => {
    if (!formData.productId || !formData.formulaId || !formData.quantity) {
      setNotice({ type: 'error', text: 'Product, formula and quantity are required.' });
      return;
    }

    try {
      await api.post('/worker/batches', {
        productId: formData.productId,
        formulaId: formData.formulaId,
        quantity: parseNumber(formData.quantity),
        plannedOutput: formData.plannedOutput ? parseNumber(formData.plannedOutput) : parseNumber(formData.quantity),
        productionDate: formData.productionDate,
        expiryDate: formData.expiryDate || null,
        status: 'mixing',
      });
      setCreateOpen(false);
      resetForm();
      await fetchBatches();
      setNotice({ type: 'success', text: 'Batch created successfully.' });
    } catch (error: any) {
      setNotice({ type: 'error', text: error?.response?.data?.error || 'Failed to create batch.' });
    }
  };

  const handleOpenEdit = (batch: Batch) => {
    setSelectedBatch(batch);
    setFormData({
      productId: batch.product_id || products.find((product) => product.name === batch.product_name)?.id || '',
      formulaId: batch.formula_id || '',
      quantity: String(batch.quantity || ''),
      plannedOutput: String(batch.planned_output || ''),
      actualOutput: String(batch.actual_output || ''),
      productionDate: batch.production_date ? batch.production_date.split('T')[0] : '',
      expiryDate: '',
    });
    setEditOpen(true);
  };

  const handleUpdateBatch = async () => {
    if (!selectedBatch) return;

    try {
      await api.put(`/worker/batches/${selectedBatch.id}`, {
        formulaId: formData.formulaId || undefined,
        quantity: formData.quantity ? parseNumber(formData.quantity) : undefined,
        plannedOutput: formData.plannedOutput ? parseNumber(formData.plannedOutput) : undefined,
        actualOutput: formData.actualOutput ? parseNumber(formData.actualOutput) : undefined,
        productionDate: formData.productionDate || undefined,
        expiryDate: formData.expiryDate || null,
      });
      setEditOpen(false);
      setSelectedBatch(null);
      resetForm();
      await fetchBatches();
      setNotice({ type: 'success', text: 'Batch updated.' });
    } catch (error: any) {
      setNotice({ type: 'error', text: error?.response?.data?.error || 'Failed to update batch.' });
    }
  };

  const handleStatusTransition = async (batch: Batch, nextStatus: (typeof statusOptions)[number]) => {
    try {
      await api.put(`/operations/batches/${batch.id}/status`, {
        status: nextStatus,
        plannedOutput: batch.planned_output,
        actualOutput: batch.actual_output,
      });
      await fetchBatches();
      setNotice({ type: 'success', text: `Batch moved to ${nextStatus}.` });
    } catch (error: any) {
      setNotice({ type: 'error', text: error?.response?.data?.error || 'Status update failed.' });
    }
  };

  const openViewDialog = async (batch: Batch) => {
    try {
      const response = await api.get(`/operations/batches/${batch.id}/details`);
      const details = response.data?.batch ? response.data.batch : batch;
      setSelectedBatch({
        ...details,
        materials_used: Array.isArray(response.data?.materialsUsed)
          ? response.data.materialsUsed.map((item: any) => ({
              materialId: item.material_id,
              materialName: item.material_name,
              materialSku: item.material_sku,
              quantityUsed: Number(item.quantity_used || 0),
              unit: item.unit,
              createdAt: item.created_at,
            }))
          : batch.materials_used || [],
      });
      setViewOpen(true);
    } catch {
      setSelectedBatch(batch);
      setViewOpen(true);
    }
  };

  const openCorrectionDialog = (batch: Batch) => {
    setSelectedBatch(batch);
    setCorrectionData({
      reason: '',
      nextStatus: 'mixing',
      correctionDataJson: '{\n  "adjustment": "recalibrated pigment ratio"\n}',
    });
    setCorrectionOpen(true);
  };

  const handleApplyCorrection = async () => {
    if (!selectedBatch) return;
    if (!correctionData.reason.trim()) {
      setNotice({ type: 'error', text: 'Correction reason is required.' });
      return;
    }

    let correctionPayload: Record<string, unknown> = {};
    try {
      correctionPayload = correctionData.correctionDataJson.trim()
        ? JSON.parse(correctionData.correctionDataJson)
        : {};
    } catch {
      setNotice({ type: 'error', text: 'Correction JSON is invalid.' });
      return;
    }

    try {
      await api.post(`/operations/batches/${selectedBatch.id}/corrections`, {
        reason: correctionData.reason,
        nextStatus: correctionData.nextStatus,
        correctionData: correctionPayload,
        resetQcStatus: true,
      });
      setCorrectionOpen(false);
      setSelectedBatch(null);
      await fetchBatches();
      setNotice({ type: 'success', text: 'Batch correction applied and QC reset to pending.' });
    } catch (error: any) {
      setNotice({ type: 'error', text: error?.response?.data?.error || 'Failed to apply correction.' });
    }
  };

  const statusColor = (status: string) => {
    if (status === 'completed') return 'success';
    if (status === 'packaging') return 'info';
    if (status === 'testing') return 'warning';
    if (status === 'mixing') return 'secondary';
    return 'default';
  };

  const qcColor = (status: string) => {
    if (status === 'approved') return 'success';
    if (status === 'rejected') return 'error';
    return 'default';
  };

  const canTransitionTo = (batch: Batch, nextStatus: (typeof statusOptions)[number]) => {
    if (nextStatus === 'packaging') {
      return batch.qc_status === 'approved';
    }
    if (nextStatus === 'completed') {
      return batch.status === 'packaging';
    }
    return true;
  };

  const renderBatchDialogFields = () => (
    <Grid container spacing={2} sx={{ mt: 1 }}>
      <Grid item xs={12}>
        <TextField
          select
          label="Product"
          value={formData.productId}
          onChange={(event) => setFormData((prev) => ({ ...prev, productId: event.target.value }))}
          fullWidth
          SelectProps={{ native: true }}
        >
          <option value="">Select Product</option>
          {products.map((product) => (
            <option key={product.id} value={product.id}>
              {product.name} ({product.sku})
            </option>
          ))}
        </TextField>
      </Grid>
      <Grid item xs={12}>
        <TextField
          select
          label="Formula"
          value={formData.formulaId}
          onChange={(event) => setFormData((prev) => ({ ...prev, formulaId: event.target.value }))}
          fullWidth
          SelectProps={{ native: true }}
        >
          <option value="">Select Formula</option>
          {formulas.map((formula) => (
            <option key={formula.id} value={formula.id}>
              {formula.formula_code} - {formula.name}
            </option>
          ))}
        </TextField>
      </Grid>
      <Grid item xs={12} sm={6}>
        <TextField
          label="Batch Quantity"
          type="number"
          value={formData.quantity}
          onChange={(event) => setFormData((prev) => ({ ...prev, quantity: event.target.value }))}
          fullWidth
          inputProps={{ min: 1 }}
        />
      </Grid>
      <Grid item xs={12} sm={6}>
        <TextField
          label="Planned Output"
          type="number"
          value={formData.plannedOutput}
          onChange={(event) => setFormData((prev) => ({ ...prev, plannedOutput: event.target.value }))}
          fullWidth
          inputProps={{ min: 0 }}
        />
      </Grid>
      <Grid item xs={12} sm={6}>
        <TextField
          label="Actual Output"
          type="number"
          value={formData.actualOutput}
          onChange={(event) => setFormData((prev) => ({ ...prev, actualOutput: event.target.value }))}
          fullWidth
          inputProps={{ min: 0 }}
        />
      </Grid>
      <Grid item xs={12} sm={6}>
        <TextField
          label="Production Date"
          type="date"
          value={formData.productionDate}
          onChange={(event) => setFormData((prev) => ({ ...prev, productionDate: event.target.value }))}
          fullWidth
          InputLabelProps={{ shrink: true }}
        />
      </Grid>
      <Grid item xs={12}>
        <Typography variant="caption" color="text.secondary">
          Product selected: {selectedProduct ? `${selectedProduct.name} (${selectedProduct.sku})` : '-'}
        </Typography>
      </Grid>
    </Grid>
  );

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="360px">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 3 }}>
        <Typography variant="h4">Production and Batch Management</Typography>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => setCreateOpen(true)}>
          Create Formula Batch
        </Button>
      </Box>

      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        Manage formula-linked batches, production timings, materials usage, waste, and QC-failure corrections.
      </Typography>

      {notice && (
        <Alert severity={notice.type} sx={{ mb: 2 }} onClose={() => setNotice(null)}>
          {notice.text}
        </Alert>
      )}

      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Batch ID</TableCell>
              <TableCell>Formula</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>QC</TableCell>
              <TableCell>Planned vs Actual</TableCell>
              <TableCell>Waste</TableCell>
              <TableCell>Start / End</TableCell>
              <TableCell>Materials Used</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {batches.map((batch) => (
              <TableRow key={batch.id}>
                <TableCell sx={{ fontFamily: 'monospace' }}>{batch.batch_number}</TableCell>
                <TableCell>
                  <Typography variant="body2">{batch.formula_code || '-'}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    {batch.formula_name || 'No formula'}
                  </Typography>
                </TableCell>
                <TableCell>
                  <Chip label={batch.status} size="small" color={statusColor(batch.status) as any} />
                </TableCell>
                <TableCell>
                  <Chip label={batch.qc_status || 'pending'} size="small" color={qcColor(batch.qc_status) as any} />
                </TableCell>
                <TableCell>
                  {Number(batch.planned_output || 0)} / {Number(batch.actual_output || 0)}
                </TableCell>
                <TableCell>
                  <Chip
                    size="small"
                    label={Number(batch.waste_quantity || 0)}
                    color={Number(batch.waste_quantity || 0) > 0 ? 'warning' : 'success'}
                  />
                </TableCell>
                <TableCell>
                  <Typography variant="caption" display="block">
                    {batch.production_start_at ? new Date(batch.production_start_at).toLocaleString() : '-'}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {batch.production_end_at ? new Date(batch.production_end_at).toLocaleString() : '-'}
                  </Typography>
                </TableCell>
                <TableCell>{Array.isArray(batch.materials_used) ? batch.materials_used.length : 0}</TableCell>
                <TableCell align="right">
                  <IconButton size="small" onClick={() => openViewDialog(batch)}>
                    <ViewIcon />
                  </IconButton>
                  <IconButton size="small" onClick={() => handleOpenEdit(batch)}>
                    <EditIcon />
                  </IconButton>
                  {statusOptions
                    .filter((status) => status !== batch.status)
                    .map((status) => (
                      <Button
                        key={status}
                        size="small"
                        sx={{ ml: 0.5, mb: 0.5 }}
                        variant="outlined"
                        disabled={!canTransitionTo(batch, status)}
                        onClick={() => handleStatusTransition(batch, status)}
                      >
                        {status}
                      </Button>
                    ))}
                  {batch.qc_status === 'rejected' && (
                    <Button
                      size="small"
                      sx={{ ml: 0.5, mt: 0.5 }}
                      startIcon={<CorrectionIcon />}
                      color="warning"
                      onClick={() => openCorrectionDialog(batch)}
                    >
                      Correct
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {batches.length === 0 && (
        <Paper sx={{ p: 3, textAlign: 'center', mt: 2 }}>
          <Typography variant="h6" color="text.secondary">
            No batches found.
          </Typography>
        </Paper>
      )}

      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>Create Batch</DialogTitle>
        <DialogContent>{renderBatchDialogFields()}</DialogContent>
        <DialogActions>
          <Button onClick={() => setCreateOpen(false)}>Cancel</Button>
          <Button
            onClick={handleCreateBatch}
            variant="contained"
            disabled={!formData.productId || !formData.formulaId || !formData.quantity}
          >
            Create
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={editOpen} onClose={() => setEditOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>Edit Batch</DialogTitle>
        <DialogContent>{renderBatchDialogFields()}</DialogContent>
        <DialogActions>
          <Button onClick={() => setEditOpen(false)}>Cancel</Button>
          <Button onClick={handleUpdateBatch} variant="contained">
            Save
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={viewOpen} onClose={() => setViewOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>Batch Details</DialogTitle>
        <DialogContent>
          {selectedBatch && (
            <Box sx={{ mt: 1 }}>
              <Typography variant="body2" gutterBottom>
                <strong>Batch ID:</strong> {selectedBatch.batch_number}
              </Typography>
              <Typography variant="body2" gutterBottom>
                <strong>Formula:</strong> {selectedBatch.formula_code || '-'} ({selectedBatch.formula_name || 'N/A'})
              </Typography>
              <Typography variant="body2" gutterBottom>
                <strong>Status:</strong> {selectedBatch.status} / QC {selectedBatch.qc_status}
              </Typography>
              <Typography variant="body2" gutterBottom>
                <strong>Production Start:</strong>{' '}
                {selectedBatch.production_start_at ? new Date(selectedBatch.production_start_at).toLocaleString() : '-'}
              </Typography>
              <Typography variant="body2" gutterBottom>
                <strong>Production End:</strong>{' '}
                {selectedBatch.production_end_at ? new Date(selectedBatch.production_end_at).toLocaleString() : '-'}
              </Typography>
              <Typography variant="body2" gutterBottom>
                <strong>Planned Output:</strong> {selectedBatch.planned_output}
              </Typography>
              <Typography variant="body2" gutterBottom>
                <strong>Actual Output:</strong> {selectedBatch.actual_output}
              </Typography>
              <Typography variant="body2" gutterBottom>
                <strong>Waste:</strong> {selectedBatch.waste_quantity}
              </Typography>

              <Typography variant="h6" sx={{ mt: 2, mb: 1 }}>
                Materials Used
              </Typography>
              {(selectedBatch.materials_used || []).length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  No materials recorded.
                </Typography>
              ) : (
                <TableContainer component={Paper} variant="outlined">
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Material</TableCell>
                        <TableCell>SKU</TableCell>
                        <TableCell>Qty</TableCell>
                        <TableCell>Time</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {(selectedBatch.materials_used || []).map((item) => (
                        <TableRow key={`${item.materialId}-${item.createdAt}`}>
                          <TableCell>{item.materialName}</TableCell>
                          <TableCell>{item.materialSku || '-'}</TableCell>
                          <TableCell>
                            {item.quantityUsed} {item.unit}
                          </TableCell>
                          <TableCell>{new Date(item.createdAt).toLocaleString()}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setViewOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={correctionOpen} onClose={() => setCorrectionOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>Apply Batch Correction</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Use this when QC fails. It records correction details and resets QC to pending.
          </Typography>
          <TextField
            label="Correction Reason"
            value={correctionData.reason}
            onChange={(event) => setCorrectionData((prev) => ({ ...prev, reason: event.target.value }))}
            fullWidth
            sx={{ mb: 2 }}
          />
          <TextField
            select
            label="Next Status"
            value={correctionData.nextStatus}
            onChange={(event) => setCorrectionData((prev) => ({ ...prev, nextStatus: event.target.value }))}
            fullWidth
            sx={{ mb: 2 }}
          >
            <MenuItem value="mixing">mixing</MenuItem>
            <MenuItem value="testing">testing</MenuItem>
            <MenuItem value="packaging">packaging</MenuItem>
            <MenuItem value="completed">completed</MenuItem>
          </TextField>
          <TextField
            label="Correction Data (JSON)"
            value={correctionData.correctionDataJson}
            onChange={(event) => setCorrectionData((prev) => ({ ...prev, correctionDataJson: event.target.value }))}
            fullWidth
            multiline
            minRows={6}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCorrectionOpen(false)}>Cancel</Button>
          <Button onClick={handleApplyCorrection} variant="contained" color="warning">
            Apply Correction
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default Production;
