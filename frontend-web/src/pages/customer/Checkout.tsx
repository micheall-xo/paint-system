import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Typography,
  Paper,
  TextField,
  Button,
  Grid,
  Card,
  CardContent,
  Stepper,
  Step,
  StepLabel,
  CircularProgress,
  ToggleButton,
  ToggleButtonGroup,
  Alert,
} from '@mui/material';
import { Payment as PaymentIcon, LocalShipping as ShippingIcon } from '@mui/icons-material';
import { useCartStore } from '../../store/cartStore';
import api from '../../services/api';
import { useAuthStore } from '../../store/authStore';

const steps = ['Shipping Information', 'Payment', 'Confirmation'];

const Checkout: React.FC = () => {
  const navigate = useNavigate();
  const { items, getTotal, clearCart } = useCartStore();
  const user = useAuthStore((state) => state.user);
  const [activeStep, setActiveStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [shippingInfo, setShippingInfo] = useState({
    firstName: '',
    lastName: '',
    address: '',
    city: '',
    state: '',
    zipCode: '',
    country: '',
    phone: '',
  });
  const [paymentInfo, setPaymentInfo] = useState({
    cardNumber: '',
    expiryDate: '',
    cvv: '',
    cardName: '',
  });
  const [orderId, setOrderId] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState('stripe');
  const [paymentError, setPaymentError] = useState('');

  const handleShippingNext = () => {
    const missing = Object.values(shippingInfo).some((value) => !value.trim());
    if (missing) {
      alert('Please complete all shipping fields.');
      return;
    }
    setActiveStep(1);
  };

  const handlePaymentNext = async () => {
    setLoading(true);
    setPaymentError('');
    try {
      // Create order
      const orderResponse = await api.post('/customer/orders', {
        items: items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
        })),
        shippingAddress: shippingInfo,
      });

      const order = orderResponse.data;

    
      const paymentResponse = await api.post('/payments/create-intent', {
        orderId: order.id,
        amount: getTotal(),
        customerEmail: user?.email || 'customer@example.com',
        provider: paymentMethod,
        phoneNumber: shippingInfo.phone,
        country: shippingInfo.country,
      });

      if (paymentMethod === 'paypal' && paymentResponse.data.approvalUrl) {
        window.open(paymentResponse.data.approvalUrl, '_blank');
      }

      await api.post('/payments/confirm', {
        paymentIntentId: paymentResponse.data.paymentIntentId,
      });

      setOrderId(order.id);
      setActiveStep(2);
      clearCart();
    } catch (error: any) {
      const message = error.response?.data?.error || 'Checkout failed';
      setPaymentError(message);
    } finally {
      setLoading(false);
    }
  };

  if (items.length === 0 && activeStep < 2) {
    return (
      <Box>
        <Typography variant="h4" gutterBottom>
          Checkout
        </Typography>
        <Paper sx={{ p: 4, textAlign: 'center' }}>
          <Typography variant="h6" color="text.secondary">
            Your cart is empty
          </Typography>
          <Button
            variant="contained"
            onClick={() => navigate('/customer/products')}
            sx={{ mt: 2 }}
          >
            Browse Products
          </Button>
        </Paper>
      </Box>
    );
  }

  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        Checkout
      </Typography>

      <Stepper activeStep={activeStep} sx={{ mb: 4 }}>
        {steps.map((label) => (
          <Step key={label}>
            <StepLabel>{label}</StepLabel>
          </Step>
        ))}
      </Stepper>

      <Grid container spacing={3}>
        <Grid item xs={12} md={8}>
          {activeStep === 0 && (
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Shipping Information
              </Typography>
              <Grid container spacing={2} sx={{ mt: 1 }}>
                <Grid item xs={12} sm={6}>
                  <TextField
                    label="First Name"
                    fullWidth
                    required
                    value={shippingInfo.firstName}
                    onChange={(e) =>
                      setShippingInfo({ ...shippingInfo, firstName: e.target.value })
                    }
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    label="Last Name"
                    fullWidth
                    required
                    value={shippingInfo.lastName}
                    onChange={(e) =>
                      setShippingInfo({ ...shippingInfo, lastName: e.target.value })
                    }
                  />
                </Grid>
                <Grid item xs={12}>
                  <TextField
                    label="Address"
                    fullWidth
                    required
                    value={shippingInfo.address}
                    onChange={(e) =>
                      setShippingInfo({ ...shippingInfo, address: e.target.value })
                    }
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    label="City"
                    fullWidth
                    required
                    value={shippingInfo.city}
                    onChange={(e) =>
                      setShippingInfo({ ...shippingInfo, city: e.target.value })
                    }
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    label="State"
                    fullWidth
                    required
                    value={shippingInfo.state}
                    onChange={(e) =>
                      setShippingInfo({ ...shippingInfo, state: e.target.value })
                    }
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    label="ZIP Code"
                    fullWidth
                    required
                    value={shippingInfo.zipCode}
                    onChange={(e) =>
                      setShippingInfo({ ...shippingInfo, zipCode: e.target.value })
                    }
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    label="Country"
                    fullWidth
                    required
                    value={shippingInfo.country}
                    onChange={(e) =>
                      setShippingInfo({ ...shippingInfo, country: e.target.value })
                    }
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    label="Phone"
                    fullWidth
                    required
                    value={shippingInfo.phone}
                    onChange={(e) =>
                      setShippingInfo({ ...shippingInfo, phone: e.target.value })
                    }
                  />
                </Grid>
              </Grid>
              <Button
                variant="contained"
                onClick={handleShippingNext}
                sx={{ mt: 3 }}
                startIcon={<ShippingIcon />}
              >
                Continue to Payment
              </Button>
            </Paper>
          )}

          {activeStep === 1 && (
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Payment Information
              </Typography>
              {paymentError && (
                <Alert severity="error" sx={{ mb: 2 }}>
                  {paymentError}
                </Alert>
              )}
              <ToggleButtonGroup
                value={paymentMethod}
                exclusive
                onChange={(_, value) => value && setPaymentMethod(value)}
                sx={{ mb: 3, flexWrap: 'wrap' }}
              >
                <ToggleButton value="stripe">Card (Stripe)</ToggleButton>
                <ToggleButton value="paypal">PayPal</ToggleButton>
                <ToggleButton value="mtn_momo">MTN MoMo (RW)</ToggleButton>
                <ToggleButton value="bank_transfer">Bank Transfer</ToggleButton>
              </ToggleButtonGroup>
              <Grid container spacing={2} sx={{ mt: 1 }}>
                {paymentMethod === 'stripe' && (
                  <>
                    <Grid item xs={12}>
                      <TextField
                        label="Card Number"
                        fullWidth
                        required
                        value={paymentInfo.cardNumber}
                        onChange={(e) =>
                          setPaymentInfo({ ...paymentInfo, cardNumber: e.target.value })
                        }
                      />
                    </Grid>
                    <Grid item xs={12}>
                      <TextField
                        label="Cardholder Name"
                        fullWidth
                        required
                        value={paymentInfo.cardName}
                        onChange={(e) =>
                          setPaymentInfo({ ...paymentInfo, cardName: e.target.value })
                        }
                      />
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <TextField
                        label="Expiry Date (MM/YY)"
                        fullWidth
                        required
                        value={paymentInfo.expiryDate}
                        onChange={(e) =>
                          setPaymentInfo({ ...paymentInfo, expiryDate: e.target.value })
                        }
                      />
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <TextField
                        label="CVV"
                        fullWidth
                        required
                        type="password"
                        value={paymentInfo.cvv}
                        onChange={(e) =>
                          setPaymentInfo({ ...paymentInfo, cvv: e.target.value })
                        }
                      />
                    </Grid>
                  </>
                )}
                {paymentMethod !== 'stripe' && (
                  <Grid item xs={12}>
                    <Alert severity="info">
                      {paymentMethod === 'paypal'
                        ? 'You will be redirected to PayPal (sandbox) after continuing.'
                        : paymentMethod === 'mtn_momo'
                          ? 'A Mobile Money prompt will be sent to your phone (sandbox).'
                          : 'Bank transfer instructions will be provided after confirmation.'}
                    </Alert>
                  </Grid>
                )}
              </Grid>
              <Button
                variant="contained"
                onClick={handlePaymentNext}
                sx={{ mt: 3 }}
                startIcon={loading ? <CircularProgress size={20} /> : <PaymentIcon />}
                disabled={loading}
              >
                {loading ? 'Processing...' : 'Complete Order'}
              </Button>
            </Paper>
          )}

          {activeStep === 2 && (
            <Paper sx={{ p: 4, textAlign: 'center' }}>
              <Typography variant="h4" color="success.main" gutterBottom>
                Order Confirmed!
              </Typography>
              <Typography variant="body1" sx={{ mb: 2 }}>
                Your order has been placed successfully.
              </Typography>
              {orderId && (
                <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                  Order ID: {orderId}
                </Typography>
              )}
              <Button
                variant="contained"
                onClick={() => navigate('/customer/orders')}
                sx={{ mr: 2 }}
              >
                View Orders
              </Button>
              <Button variant="outlined" onClick={() => navigate('/customer/products')}>
                Continue Shopping
              </Button>
            </Paper>
          )}
        </Grid>

        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Order Summary
              </Typography>
              {items.map((item) => (
                <Box key={item.productId} sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                  <Typography variant="body2">
                    {item.productName} x {item.quantity}
                  </Typography>
                  <Typography variant="body2">
                    ${(Number(item.price || 0) * item.quantity).toFixed(2)}
                  </Typography>
                </Box>
              ))}
              <Box sx={{ borderTop: 1, borderColor: 'divider', mt: 2, pt: 2 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="h6">Total:</Typography>
                  <Typography variant="h6">${getTotal().toFixed(2)}</Typography>
                </Box>
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
};

export default Checkout;
