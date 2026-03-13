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
  Button,
  Typography,
  CircularProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Stack,
  FormControlLabel,
  Checkbox,
  IconButton,
} from '@mui/material';
import {
  Edit as EditIcon,
  Delete as DeleteIcon,
} from '@mui/icons-material';
import api from '../../services/api';

interface Product {
  id: string;
  sku: string;
  name: string;
  color_code: string | null;
  unit_price: number | string;
  unit_size: string | null;
  category: string | null;
  description: string | null;
  is_active: boolean;
}

const ProductManagement: React.FC = () => {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [newProduct, setNewProduct] = useState({
    sku: '',
    name: '',
    colorCode: '',
    unitPrice: '',
    unitSize: '',
    category: '',
    description: '',
    isActive: true,
  });
  const [editProduct, setEditProduct] = useState({
    id: '',
    sku: '',
    name: '',
    colorCode: '',
    unitPrice: '',
    unitSize: '',
    category: '',
    description: '',
    isActive: true,
  });

  useEffect(() => {
    fetchProducts();
  }, []);

  const fetchProducts = async () => {
    try {
      const response = await api.get('/admin/products?limit=200');
      setProducts(response.data);
    } catch (error) {
      console.error('Failed to fetch products:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAddProduct = async () => {
    try {
      await api.post('/admin/products', {
        sku: newProduct.sku.trim(),
        name: newProduct.name.trim(),
        colorCode: newProduct.colorCode.trim() || undefined,
        unitPrice: newProduct.unitPrice ? parseFloat(newProduct.unitPrice) : 0,
        unitSize: newProduct.unitSize.trim() || undefined,
        category: newProduct.category.trim() || undefined,
        description: newProduct.description.trim() || undefined,
        isActive: newProduct.isActive,
      });
      setAddDialogOpen(false);
      setNewProduct({
        sku: '',
        name: '',
        colorCode: '',
        unitPrice: '',
        unitSize: '',
        category: '',
        description: '',
        isActive: true,
      });
      fetchProducts();
    } catch (error: any) {
      alert(error.response?.data?.error || 'Failed to add product');
    }
  };

  const handleOpenEdit = (product: Product) => {
    setEditProduct({
      id: product.id,
      sku: product.sku,
      name: product.name,
      colorCode: product.color_code || '',
      unitPrice: product.unit_price ? String(product.unit_price) : '',
      unitSize: product.unit_size || '',
      category: product.category || '',
      description: product.description || '',
      isActive: product.is_active,
    });
    setEditDialogOpen(true);
  };

  const handleUpdateProduct = async () => {
    try {
      await api.put(`/admin/products/${editProduct.id}`, {
        sku: editProduct.sku.trim(),
        name: editProduct.name.trim(),
        colorCode: editProduct.colorCode.trim() || undefined,
        unitPrice: editProduct.unitPrice ? parseFloat(editProduct.unitPrice) : 0,
        unitSize: editProduct.unitSize.trim() || undefined,
        category: editProduct.category.trim() || undefined,
        description: editProduct.description.trim() || undefined,
        isActive: editProduct.isActive,
      });
      setEditDialogOpen(false);
      fetchProducts();
    } catch (error: any) {
      alert(error.response?.data?.error || 'Failed to update product');
    }
  };

  const handleDeleteProduct = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(`/admin/products/${deleteTarget.id}`);
      setDeleteTarget(null);
      fetchProducts();
    } catch (error: any) {
      alert(error.response?.data?.error || 'Failed to delete product');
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
        <Typography variant="h4">Product Management</Typography>
        <Button variant="contained" onClick={() => setAddDialogOpen(true)}>
          Add Product
        </Button>
      </Box>

      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>SKU</TableCell>
              <TableCell>Name</TableCell>
              <TableCell>Category</TableCell>
              <TableCell>Unit Size</TableCell>
              <TableCell>Color Code</TableCell>
              <TableCell align="right">Price</TableCell>
              <TableCell>Status</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {products.map((product) => (
              <TableRow key={product.id}>
                <TableCell>{product.sku}</TableCell>
                <TableCell>{product.name}</TableCell>
                <TableCell>{product.category || '-'}</TableCell>
              <TableCell>{product.unit_size || '-'}</TableCell>
              <TableCell>{product.color_code || '-'}</TableCell>
              <TableCell align="right">${Number(product.unit_price).toFixed(2)}</TableCell>
              <TableCell>{product.is_active ? 'Active' : 'Inactive'}</TableCell>
              <TableCell align="right">
                <IconButton size="small" onClick={() => handleOpenEdit(product)}>
                  <EditIcon />
                </IconButton>
                <IconButton size="small" color="error" onClick={() => setDeleteTarget(product)}>
                  <DeleteIcon />
                </IconButton>
              </TableCell>
            </TableRow>
          ))}
          {products.length === 0 && (
            <TableRow>
              <TableCell colSpan={8} align="center">
                No products found.
              </TableCell>
            </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={addDialogOpen} onClose={() => setAddDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Add Product</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField
              label="SKU"
              value={newProduct.sku}
              onChange={(e) => setNewProduct((prev) => ({ ...prev, sku: e.target.value }))}
              fullWidth
            />
            <TextField
              label="Name"
              value={newProduct.name}
              onChange={(e) => setNewProduct((prev) => ({ ...prev, name: e.target.value }))}
              fullWidth
            />
            <TextField
              label="Category"
              value={newProduct.category}
              onChange={(e) => setNewProduct((prev) => ({ ...prev, category: e.target.value }))}
              fullWidth
            />
            <TextField
              label="Unit Size"
              value={newProduct.unitSize}
              onChange={(e) => setNewProduct((prev) => ({ ...prev, unitSize: e.target.value }))}
              fullWidth
            />
            <TextField
              label="Color Code"
              value={newProduct.colorCode}
              onChange={(e) => setNewProduct((prev) => ({ ...prev, colorCode: e.target.value }))}
              fullWidth
            />
            <TextField
              label="Unit Price"
              type="number"
              value={newProduct.unitPrice}
              onChange={(e) => setNewProduct((prev) => ({ ...prev, unitPrice: e.target.value }))}
              inputProps={{ min: '0', step: '0.01' }}
              fullWidth
            />
            <TextField
              label="Description"
              value={newProduct.description}
              onChange={(e) => setNewProduct((prev) => ({ ...prev, description: e.target.value }))}
              fullWidth
              multiline
              minRows={2}
            />
            <FormControlLabel
              control={
                <Checkbox
                  checked={newProduct.isActive}
                  onChange={(e) => setNewProduct((prev) => ({ ...prev, isActive: e.target.checked }))}
                />
              }
              label="Active"
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAddDialogOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={handleAddProduct}
            disabled={!newProduct.sku.trim() || !newProduct.name.trim()}
          >
            Save
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={editDialogOpen} onClose={() => setEditDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Edit Product</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField
              label="SKU"
              value={editProduct.sku}
              onChange={(e) => setEditProduct((prev) => ({ ...prev, sku: e.target.value }))}
              fullWidth
            />
            <TextField
              label="Name"
              value={editProduct.name}
              onChange={(e) => setEditProduct((prev) => ({ ...prev, name: e.target.value }))}
              fullWidth
            />
            <TextField
              label="Category"
              value={editProduct.category}
              onChange={(e) => setEditProduct((prev) => ({ ...prev, category: e.target.value }))}
              fullWidth
            />
            <TextField
              label="Unit Size"
              value={editProduct.unitSize}
              onChange={(e) => setEditProduct((prev) => ({ ...prev, unitSize: e.target.value }))}
              fullWidth
            />
            <TextField
              label="Color Code"
              value={editProduct.colorCode}
              onChange={(e) => setEditProduct((prev) => ({ ...prev, colorCode: e.target.value }))}
              fullWidth
            />
            <TextField
              label="Unit Price"
              type="number"
              value={editProduct.unitPrice}
              onChange={(e) => setEditProduct((prev) => ({ ...prev, unitPrice: e.target.value }))}
              inputProps={{ min: '0', step: '0.01' }}
              fullWidth
            />
            <TextField
              label="Description"
              value={editProduct.description}
              onChange={(e) => setEditProduct((prev) => ({ ...prev, description: e.target.value }))}
              fullWidth
              multiline
              minRows={2}
            />
            <FormControlLabel
              control={
                <Checkbox
                  checked={editProduct.isActive}
                  onChange={(e) =>
                    setEditProduct((prev) => ({ ...prev, isActive: e.target.checked }))
                  }
                />
              }
              label="Active"
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditDialogOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={handleUpdateProduct}
            disabled={!editProduct.sku.trim() || !editProduct.name.trim()}
          >
            Update
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)}>
        <DialogTitle>Delete Product</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            Delete {deleteTarget?.name}? This cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteTarget(null)}>Cancel</Button>
          <Button onClick={handleDeleteProduct} variant="contained" color="error">
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default ProductManagement;
