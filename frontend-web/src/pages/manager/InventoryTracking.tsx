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
  Pagination,
} from '@mui/material';
import api from '../../services/api';

interface InventoryMovement {
  id: string;
  batch_number: string;
  product_name: string;
  movement_type: string;
  quantity: number;
  location: string;
  scanned_by_name: string;
  scan_timestamp: string;
}

const InventoryTracking: React.FC = () => {
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);

  useEffect(() => {
    fetchInventoryMovements();
  }, [page]);

  const fetchInventoryMovements = async () => {
    try {
      const response = await api.get(`/manager/inventory/movements?page=${page}&limit=50`);
      setMovements(response.data);
    } catch (error) {
      console.error('Failed to fetch inventory movements:', error);
    } finally {
      setLoading(false);
    }
  };

  const getMovementTypeColor = (type: string) => {
    switch (type) {
      case 'production':
        return 'success';
      case 'shipment':
        return 'info';
      case 'return':
        return 'warning';
      case 'damage':
        return 'error';
      default:
        return 'default';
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
        Inventory Tracking
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        Track all inventory movements via NFC scans
      </Typography>

      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Batch Number</TableCell>
              <TableCell>Product</TableCell>
              <TableCell>Movement Type</TableCell>
              <TableCell>Quantity</TableCell>
              <TableCell>Location</TableCell>
              <TableCell>Scanned By</TableCell>
              <TableCell>Scan Time</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {movements.map((movement) => (
              <TableRow key={movement.id}>
                <TableCell sx={{ fontFamily: 'monospace' }}>
                  {movement.batch_number}
                </TableCell>
                <TableCell>{movement.product_name}</TableCell>
                <TableCell>
                  <Chip
                    label={movement.movement_type}
                    size="small"
                    color={getMovementTypeColor(movement.movement_type) as any}
                  />
                </TableCell>
                <TableCell>{movement.quantity}</TableCell>
                <TableCell>{movement.location || '-'}</TableCell>
                <TableCell>{movement.scanned_by_name || '-'}</TableCell>
                <TableCell>
                  {new Date(movement.scan_timestamp).toLocaleString()}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {movements.length === 0 && (
        <Paper sx={{ p: 4, textAlign: 'center', mt: 2 }}>
          <Typography variant="h6" color="text.secondary">
            No inventory movements recorded
          </Typography>
        </Paper>
      )}

      <Box sx={{ display: 'flex', justifyContent: 'center', mt: 3 }}>
        <Pagination
          count={10}
          page={page}
          onChange={(_, value) => setPage(value)}
          color="primary"
        />
      </Box>
    </Box>
  );
};

export default InventoryTracking;
