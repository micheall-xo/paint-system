import React, { useEffect, useState } from 'react';
import {
  Box,
  Typography,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  MenuItem,
  CircularProgress,
  Alert,
} from '@mui/material';
import {
  ReportProblem as DefectIcon,
} from '@mui/icons-material';
import api from '../../services/api';

interface Batch {
  id: string;
  batch_number: string;
  product_name: string;
}

const Defects: React.FC = () => {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);
  const [openDialog, setOpenDialog] = useState(false);
  const [formData, setFormData] = useState({
    batchId: '',
    description: '',
    severity: 'medium',
  });

  useEffect(() => {
    fetchBatches();
  }, []);

  const fetchBatches = async () => {
    try {
      const response = await api.get('/worker/history');
      setBatches(response.data);
    } catch (error) {
      console.error('Failed to fetch batches:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleReportDefect = async () => {
    if (!formData.batchId || !formData.description) {
      alert('Please fill in all required fields');
      return;
    }

    try {
      await api.post('/worker/defects', {
        batchId: formData.batchId,
        description: formData.description,
        severity: formData.severity,
      });
      setOpenDialog(false);
      resetForm();
      alert('Defect reported successfully');
    } catch (error: any) {
      alert(error.response?.data?.error || 'Failed to report defect');
    }
  };

  const resetForm = () => {
    setFormData({
      batchId: '',
      description: '',
      severity: 'medium',
    });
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
        <Typography variant="h4">Report Defect</Typography>
        <Button
          variant="contained"
          startIcon={<DefectIcon />}
          onClick={() => setOpenDialog(true)}
        >
          Report New Defect
        </Button>
      </Box>

      <Alert severity="info" sx={{ mb: 3 }}>
        Report any quality issues, defects, or anomalies you encounter during production.
      </Alert>

      <Dialog open={openDialog} onClose={() => setOpenDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Report Defect</DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 1 }}>
            <TextField
              select
              label="Batch"
              value={formData.batchId}
              onChange={(e) => setFormData({ ...formData, batchId: e.target.value })}
              fullWidth
              required
              SelectProps={{ native: true }}
            >
              <option value="">Select Batch</option>
              {batches.map((batch) => (
                <option key={batch.id} value={batch.id}>
                  {batch.batch_number} - {batch.product_name}
                </option>
              ))}
            </TextField>

            <TextField
              label="Description"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              fullWidth
              required
              multiline
              rows={4}
              placeholder="Describe the defect or issue..."
            />

            <TextField
              select
              label="Severity"
              value={formData.severity}
              onChange={(e) => setFormData({ ...formData, severity: e.target.value })}
              fullWidth
            >
              <MenuItem value="low">Low</MenuItem>
              <MenuItem value="medium">Medium</MenuItem>
              <MenuItem value="high">High</MenuItem>
              <MenuItem value="critical">Critical</MenuItem>
            </TextField>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenDialog(false)}>Cancel</Button>
          <Button
            onClick={handleReportDefect}
            variant="contained"
            disabled={!formData.batchId || !formData.description}
          >
            Submit Report
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default Defects;
