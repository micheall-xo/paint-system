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
  Paper,
  Stack,
  Chip,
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

interface CustomerSummary {
  totalOrders: number;
  totalSpent: number;
  lastOrder: {
    id: string;
    order_number: string;
    created_at: string;
    status: string;
    total_amount: number;
  } | null;
}

const Home: React.FC = () => {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<CustomerSummary | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const addToCart = useCartStore((state) => state.addItem);
  const navigate = useNavigate();

  useEffect(() => {
    fetchHomeData();
  }, [search, categoryFilter]);

  const fetchHomeData = async () => {
    try {
      const params = new URLSearchParams({ limit: '12' });
      if (search) params.append('search', search);
      if (categoryFilter) params.append('category', categoryFilter);

      const [productsResponse, summaryResponse, categoriesResponse] = await Promise.all([
        api.get(`/customer/products?${params}`),
        api.get('/customer/dashboard'),
        api.get('/customer/products/categories'),
      ]);
      setProducts(productsResponse.data);
      setSummary(summaryResponse.data);
      setCategories(categoriesResponse.data);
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
        Welcome to Paint Store
      </Typography>
      <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
        Browse our premium paint collection
      </Typography>

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={12} md={4}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="overline">Total Orders</Typography>
            <Typography variant="h5">{summary?.totalOrders ?? 0}</Typography>
          </Paper>
        </Grid>
        <Grid item xs={12} md={4}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="overline">Total Spent</Typography>
            <Typography variant="h5">${(summary?.totalSpent ?? 0).toFixed(2)}</Typography>
          </Paper>
        </Grid>
        <Grid item xs={12} md={4}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="overline">Last Order</Typography>
            <Typography variant="body2" color="text.secondary">
              {summary?.lastOrder
                ? `${summary.lastOrder.order_number} • ${new Date(summary.lastOrder.created_at).toLocaleDateString()}`
                : 'No orders yet'}
            </Typography>
            {summary?.lastOrder && (
              <Chip label={summary.lastOrder.status} size="small" sx={{ mt: 1 }} />
            )}
          </Paper>
        </Grid>
      </Grid>

      <Box sx={{ display: 'flex', gap: 2, mb: 3 }}>
        <TextField
          label="Search Products"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          size="small"
          sx={{ flexGrow: 1 }}
        />
        <TextField
          select
          label="Category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          size="small"
          sx={{ minWidth: 150 }}
          SelectProps={{ native: true }}
        >
          <option value="">All Categories</option>
          {categories.map((category) => (
            <option key={category} value={category}>
              {category}
            </option>
          ))}
        </TextField>
      </Box>

      {categories.length > 0 && (
        <Stack direction="row" spacing={1} sx={{ mb: 3, flexWrap: 'wrap' }} useFlexGap>
          {categories.map((category) => (
            <Chip
              key={category}
              label={category}
              onClick={() => setCategoryFilter(category)}
              color={categoryFilter === category ? 'primary' : 'default'}
            />
          ))}
          {categoryFilter && (
            <Chip label="Clear" onClick={() => setCategoryFilter('')} variant="outlined" />
          )}
        </Stack>
      )}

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

      {products.length === 0 && (
        <Box textAlign="center" py={4}>
          <Typography variant="h6" color="text.secondary">
            No products found
          </Typography>
        </Box>
      )}
    </Box>
  );
};

export default Home;
