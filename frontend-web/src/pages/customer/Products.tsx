import React, { useEffect, useState } from 'react';
import {
  Box,
  Typography,
  Grid,
  Card,
  CardContent,
  CardMedia,
  CardActions,
  Button,
  CircularProgress,
  TextField,
  Pagination,
} from '@mui/material';
import { AddShoppingCart as AddCartIcon } from '@mui/icons-material';
import api from '../../services/api';
import { useCartStore } from '../../store/cartStore';
import { useNavigate } from 'react-router-dom';

interface Product {
  id: string;
  sku: string;
  name: string;
  unit_price: number | string;
  unit_size: string;
  category: string;
  color_code?: string;
}

const Products: React.FC = () => {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const addToCart = useCartStore((state) => state.addItem);
  const navigate = useNavigate();

  useEffect(() => {
    fetchProducts();
  }, [page, search, categoryFilter]);

  const fetchProducts = async () => {
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: '20',
      });
      if (search) params.append('search', search);
      if (categoryFilter) params.append('category', categoryFilter);

      const response = await api.get(`/customer/products?${params}`);
      setProducts(response.data);
    } catch (error) {
      console.error('Failed to fetch products:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAddToCart = (product: Product) => {
    addToCart({
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      price: Number(product.unit_price || 0),
      quantity: 1,
      unitSize: product.unit_size,
    });
  };

  if (loading && products.length === 0) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        Products
      </Typography>

      <Box sx={{ display: 'flex', gap: 2, mb: 3 }}>
        <TextField
          label="Search Products"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          size="small"
          sx={{ flexGrow: 1 }}
        />
        <TextField
          select
          label="Category"
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(1);
          }}
          size="small"
          sx={{ minWidth: 150 }}
          SelectProps={{ native: true }}
        >
          <option value="">All Categories</option>
          <option value="interior">Interior</option>
          <option value="exterior">Exterior</option>
          <option value="primer">Primer</option>
        </TextField>
      </Box>

      <Grid container spacing={3}>
        {products.map((product) => (
          <Grid item xs={12} sm={6} md={4} lg={3} key={product.id}>
            <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
              <CardMedia
                sx={{
                  height: 200,
                  backgroundColor: product.color_code || '#f5f5f5',
                }}
                title={product.name}
              />
              <CardContent sx={{ flexGrow: 1 }}>
                <Typography variant="h6" component="h2" gutterBottom>
                  {product.name}
                </Typography>
                <Typography variant="body2" color="text.secondary" gutterBottom>
                  SKU: {product.sku}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Size: {product.unit_size}
                </Typography>
                <Typography variant="h6" color="primary" sx={{ mt: 2 }}>
                  ${Number(product.unit_price || 0).toFixed(2)}
                </Typography>
              </CardContent>
              <CardActions>
                <Button
                  size="small"
                  variant="contained"
                  startIcon={<AddCartIcon />}
                  onClick={() => handleAddToCart(product)}
                  fullWidth
                >
                  Add to Cart
                </Button>
                <Button
                  size="small"
                  onClick={() => navigate(`/customer/products/${product.id}`)}
                >
                  View Details
                </Button>
              </CardActions>
            </Card>
          </Grid>
        ))}
      </Grid>

      {products.length === 0 && !loading && (
        <Box textAlign="center" py={4}>
          <Typography variant="h6" color="text.secondary">
            No products found
          </Typography>
        </Box>
      )}

      <Box sx={{ display: 'flex', justifyContent: 'center', mt: 4 }}>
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

export default Products;
