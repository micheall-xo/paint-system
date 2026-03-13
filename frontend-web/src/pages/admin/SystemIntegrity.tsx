import React, { useEffect, useState } from 'react';
import {
  Box,
  Paper,
  Typography,
  Button,
  CircularProgress,
  Alert,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
} from '@mui/material';
import {
  Security as SecurityIcon,
  Refresh as RefreshIcon,
} from '@mui/icons-material';
import api from '../../services/api';

interface IntegrityReport {
  isValid: boolean;
  totalBlocks: number;
  issues: string[];
}

interface LedgerBlock {
  block_number: number;
  transaction_hash: string;
  transaction_type: string;
  entity_type: string;
  created_at: string;
}

const SystemIntegrity: React.FC = () => {
  const [integrityReport, setIntegrityReport] = useState<IntegrityReport | null>(null);
  const [ledgerBlocks, setLedgerBlocks] = useState<LedgerBlock[]>([]);
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);

  const verifyIntegrity = async () => {
    setVerifying(true);
    try {
      const response = await api.get('/ledger/verify');
      setIntegrityReport(response.data);
    } catch (error) {
      console.error('Failed to verify integrity:', error);
    } finally {
      setVerifying(false);
    }
  };

  const fetchLedger = async () => {
    setLoading(true);
    try {
      const response = await api.get('/ledger/chain?limit=50');
      setLedgerBlocks(response.data.blocks);
    } catch (error) {
      console.error('Failed to fetch ledger:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    verifyIntegrity();
    fetchLedger();
  }, []);

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 3 }}>
        <Typography variant="h4">System Integrity</Typography>
        <Button
          variant="outlined"
          startIcon={<RefreshIcon />}
          onClick={verifyIntegrity}
          disabled={verifying}
        >
          Verify Integrity
        </Button>
      </Box>

      {integrityReport && (
        <Paper sx={{ p: 3, mb: 3 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
            <SecurityIcon sx={{ mr: 1 }} />
            <Typography variant="h6">Integrity Report</Typography>
          </Box>
          
          <Alert
            severity={integrityReport.isValid ? 'success' : 'error'}
            sx={{ mb: 2 }}
          >
            {integrityReport.isValid
              ? 'System integrity verified. All blocks are valid.'
              : `Integrity check failed. Found ${integrityReport.issues.length} issue(s).`}
          </Alert>

          <Typography variant="body2" color="text.secondary">
            Total Blocks: {integrityReport.totalBlocks}
          </Typography>

          {integrityReport.issues.length > 0 && (
            <Box sx={{ mt: 2 }}>
              <Typography variant="subtitle2" gutterBottom>
                Issues Found:
              </Typography>
              <ul>
                {integrityReport.issues.map((issue, index) => (
                  <li key={index}>
                    <Typography variant="body2" color="error">
                      {issue}
                    </Typography>
                  </li>
                ))}
              </ul>
            </Box>
          )}
        </Paper>
      )}

      <Paper sx={{ p: 3 }}>
        <Typography variant="h6" gutterBottom>
          Transaction Ledger (Last 50 Blocks)
        </Typography>
        
        {loading ? (
          <Box display="flex" justifyContent="center" p={3}>
            <CircularProgress />
          </Box>
        ) : (
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Block #</TableCell>
                  <TableCell>Transaction Type</TableCell>
                  <TableCell>Entity Type</TableCell>
                  <TableCell>Hash</TableCell>
                  <TableCell>Timestamp</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {ledgerBlocks.map((block) => (
                  <TableRow key={block.block_number}>
                    <TableCell>{block.block_number}</TableCell>
                    <TableCell>{block.transaction_type}</TableCell>
                    <TableCell>{block.entity_type}</TableCell>
                    <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.75rem' }}>
                      {block.transaction_hash.substring(0, 16)}...
                    </TableCell>
                    <TableCell>{new Date(block.created_at).toLocaleString()}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Paper>
    </Box>
  );
};

export default SystemIntegrity;
