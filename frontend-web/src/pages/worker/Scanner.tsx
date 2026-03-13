import React, { useEffect, useState } from 'react';
import {
  Box,
  Typography,
  Paper,
  Button,
  TextField,
  Alert,
  CircularProgress,
} from '@mui/material';
import {
  QrCodeScanner as ScannerIcon,
} from '@mui/icons-material';
import api from '../../services/api';

const Scanner: React.FC = () => {
  const [tagUid, setTagUid] = useState('');
  const [scanType, setScanType] = useState('inventory');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');
  const [availableTags, setAvailableTags] = useState<
    { tag_uid: string; batch_number: string; product_name: string }[]
  >([]);

  useEffect(() => {
    fetchTags();
  }, []);

  const fetchTags = async () => {
    try {
      const response = await api.get('/worker/nfc-tags');
      setAvailableTags(response.data || []);
    } catch (err) {
      // Non-blocking; user can still enter tag manually
      console.error('Failed to load NFC tags:', err);
    }
  };

  const handleScan = async () => {
    if (!tagUid.trim()) {
      setError('Please enter NFC tag UID');
      return;
    }

    setLoading(true);
    setError('');
    setResult(null);

    try {
      const response = await api.post('/nfc/scan', {
        tagUid: tagUid.trim(),
        scanType,
        location: {
          lat: 0, // Would get from geolocation in real app
          lng: 0,
        },
      });
      setResult(response.data);
      setTagUid('');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Scan failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        NFC Scanner
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        Scan NFC tags on paint containers to track inventory
      </Typography>

      <Paper sx={{ p: 3 }}>
        <Alert severity="info" sx={{ mb: 3 }}>
          Note: For actual NFC scanning, use the mobile app. This page allows manual entry for testing.
        </Alert>

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <TextField
            select
            label="Select NFC Tag (Assigned)"
            value={tagUid}
            onChange={(e) => setTagUid(e.target.value)}
            fullWidth
            SelectProps={{ native: true }}
            disabled={loading || availableTags.length === 0}
            helperText={
              availableTags.length === 0
                ? 'No assigned NFC tags found. You can enter a tag manually.'
                : 'Pick a tag assigned to your batches.'
            }
          >
            <option value="">Select NFC tag</option>
            {availableTags.map((tag) => (
              <option key={tag.tag_uid} value={tag.tag_uid}>
                {tag.tag_uid} • {tag.batch_number} • {tag.product_name}
              </option>
            ))}
          </TextField>

          <TextField
            label="NFC Tag UID"
            value={tagUid}
            onChange={(e) => setTagUid(e.target.value)}
            placeholder="Enter NFC tag UID"
            fullWidth
            disabled={loading}
          />

          <TextField
            select
            label="Scan Type"
            value={scanType}
            onChange={(e) => setScanType(e.target.value)}
            fullWidth
            SelectProps={{ native: true }}
          >
            <option value="production">Production</option>
            <option value="shipment">Shipment</option>
            <option value="inventory">Inventory</option>
            <option value="return">Return</option>
          </TextField>

          <Button
            variant="contained"
            startIcon={loading ? <CircularProgress size={20} /> : <ScannerIcon />}
            onClick={handleScan}
            disabled={loading || !tagUid.trim()}
            size="large"
          >
            {loading ? 'Scanning...' : 'Scan Tag'}
          </Button>
        </Box>

        {error && (
          <Alert severity="error" sx={{ mt: 2 }}>
            {error}
          </Alert>
        )}

        {result && (
          <Paper sx={{ p: 2, mt: 3, backgroundColor: '#f5f5f5' }}>
            <Typography variant="h6" gutterBottom>
              Scan Result
            </Typography>
            <Typography variant="body2" gutterBottom>
              <strong>Batch Number:</strong> {result.tag?.batch_number || 'N/A'}
            </Typography>
            <Typography variant="body2" gutterBottom>
              <strong>Product:</strong> {result.tag?.product_name || 'N/A'}
            </Typography>
            <Typography variant="body2" gutterBottom>
              <strong>Status:</strong> {result.movement?.movement_type || 'N/A'}
            </Typography>
            {result.anomalyWarning && (
              <Alert severity="warning" sx={{ mt: 2 }}>
                Anomaly detected: {result.anomalyWarning.message}
              </Alert>
            )}
          </Paper>
        )}
      </Paper>
    </Box>
  );
};

export default Scanner;
