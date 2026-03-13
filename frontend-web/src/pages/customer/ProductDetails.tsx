import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Box,
  Typography,
  Paper,
  Button,
  TextField,
  CircularProgress,
  Grid,
  Chip,
} from '@mui/material';
import {
  AddShoppingCart as AddCartIcon,
  ArrowBack as ArrowBackIcon,
} from '@mui/icons-material';
import api from '../../services/api';
import { useCartStore } from '../../store/cartStore';

interface Product {
  id: string;
  sku: string;
  name: string;
  color_code: string;
  formulation: any;
  unit_price: number | string;
  unit_size: string;
  category: string;
}

const ProductDetails: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [quantity, setQuantity] = useState(1);
  const addToCart = useCartStore((state) => state.addItem);

  useEffect(() => {
    if (id) {
      fetchProduct(id);
    }
  }, [id]);

  const fetchProduct = async (productId: string) => {
    try {
      const response = await api.get(`/customer/products/${productId}`);
      setProduct(response.data);
    } catch (error) {
      console.error('Failed to fetch product:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAddToCart = () => {
    if (!product) return;
    addToCart({
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      price: Number(product.unit_price || 0),
      quantity,
      unitSize: product.unit_size,
    });
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }

  if (!product) {
    return (
      <Box>
        <Typography variant="h6" color="error">
          Product not found
        </Typography>
        <Button startIcon={<ArrowBackIcon />} onClick={() => navigate('/customer/products')}>
          Back to Products
        </Button>
      </Box>
    );
  }

  return (
    <Box>
      <Button
        startIcon={<ArrowBackIcon />}
        onClick={() => navigate('/customer/products')}
        sx={{ mb: 2 }}
      >
        Back to Products
      </Button>

      <Grid container spacing={3}>
        <Grid item xs={12} md={6}>
          <Paper
            sx={{
              height: 400,
              backgroundColor: product.color_code || '#f5f5f5',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Typography variant="h4" color="text.secondary">
              {product.name}
            </Typography>
          </Paper>
        </Grid>
        <Grid item xs={12} md={6}>
          <Typography variant="h4" gutterBottom>
            {product.name}
          </Typography>
          <Typography variant="body1" color="text.secondary" gutterBottom>
            SKU: {product.sku}
          </Typography>
          <Chip label={product.category} sx={{ mb: 2 }} />
          <Typography variant="h5" color="primary" gutterBottom>
            ${Number(product.unit_price || 0).toFixed(2)}
          </Typography>
          <Typography variant="body1" gutterBottom>
            Size: {product.unit_size}
          </Typography>

          {product.formulation && (
            <Box sx={{ mt: 3 }}>
              <Typography variant="h6" gutterBottom>
                Formulation
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {JSON.stringify(product.formulation, null, 2)}
              </Typography>
            </Box>
          )}

          <Box sx={{ mt: 3, display: 'flex', gap: 2, alignItems: 'center' }}>
            <TextField
              label="Quantity"
              type="number"
              value={quantity}
              onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
              inputProps={{ min: 1 }}
              size="small"
              sx={{ width: 100 }}
            />
            <Button
              variant="contained"
              size="large"
              startIcon={<AddCartIcon />}
              onClick={handleAddToCart}
            >
              Add to Cart
            </Button>
          </Box>
        </Grid>
      </Grid>
    </Box>
  );
};

export default ProductDetails;
