import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Pressable,
  Modal,
  TextInput,
  ActivityIndicator,
  ScrollView,
  Alert,
  ViewStyle,
} from 'react-native';
import api from '../../services/api';

interface Batch {
  id: string;
  batch_number: string;
  product_name: string;
  quantity: number;
  production_date: string;
  status: string;
}

interface Product {
  id: string;
  name: string;
  sku: string;
}

interface Formula {
  id: string;
  formula_code: string;
  name: string;
}

export default function ProductionScreen() {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [formulas, setFormulas] = useState<Formula[]>([]);
  const [loading, setLoading] = useState(true);
  const [openDialog, setOpenDialog] = useState(false);
  const [productPickerOpen, setProductPickerOpen] = useState(false);
  const [formulaPickerOpen, setFormulaPickerOpen] = useState(false);
  const [formData, setFormData] = useState({
    productId: '',
    formulaId: '',
    quantity: '',
    plannedOutput: '',
    productionDate: new Date().toISOString().split('T')[0],
    expiryDate: '',
  });

  useEffect(() => {
    fetchBatches();
    fetchProducts();
    fetchFormulas();
  }, []);

  const fetchBatches = async () => {
    try {
      const response = await api.get('/worker/history');
      setBatches(response.data || []);
    } catch (error) {
      console.error('Failed to fetch batches:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchProducts = async () => {
    try {
      const response = await api.get('/customer/products?limit=100');
      setProducts(response.data || []);
    } catch (error) {
      console.error('Failed to fetch products:', error);
    }
  };

  const fetchFormulas = async () => {
    try {
      const response = await api.get('/operations/formulas');
      setFormulas(response.data || []);
    } catch (error) {
      console.error('Failed to fetch formulas:', error);
    }
  };

  const resetForm = () => {
    setFormData({
      productId: '',
      formulaId: '',
      quantity: '',
      plannedOutput: '',
      productionDate: new Date().toISOString().split('T')[0],
      expiryDate: '',
    });
  };

  const handleCreateBatch = async () => {
    if (!formData.productId || !formData.formulaId || !formData.quantity) {
      Alert.alert('Missing fields', 'Please select a product, formula and quantity.');
      return;
    }
    try {
      await api.post('/worker/batches', {
        productId: formData.productId,
        formulaId: formData.formulaId,
        quantity: parseInt(formData.quantity, 10),
        plannedOutput: formData.plannedOutput ? parseInt(formData.plannedOutput, 10) : parseInt(formData.quantity, 10),
        productionDate: formData.productionDate,
        expiryDate: formData.expiryDate || null,
        status: 'mixing',
      });
      setOpenDialog(false);
      resetForm();
      fetchBatches();
      Alert.alert('Success', 'Batch created successfully.');
    } catch (error: any) {
      Alert.alert('Failed to create batch', error?.response?.data?.error || 'Try again.');
    }
  };

  const selectedProduct = products.find((product) => product.id === formData.productId);
  const selectedFormula = formulas.find((formula) => formula.id === formData.formulaId);

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>Production Batches</Text>
        <Pressable style={styles.primaryButton} onPress={() => setOpenDialog(true)}>
          <Text style={styles.buttonText}>Create Batch</Text>
        </Pressable>
      </View>

      <FlatList
        data={batches}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <View style={styles.batchCard}>
            <Text style={styles.batchNumber}>{item.batch_number}</Text>
            <Text style={styles.batchMeta}>{item.product_name}</Text>
            <Text style={styles.batchMeta}>Qty: {item.quantity}</Text>
            <Text style={styles.batchMeta}>
              Production: {new Date(item.production_date).toLocaleDateString()}
            </Text>
            <View style={[styles.badge, statusStyles[item.status] || statusStyles.default]}>
              <Text style={styles.badgeText}>{item.status}</Text>
            </View>
          </View>
        )}
        ListEmptyComponent={<Text style={styles.empty}>No batches created yet</Text>}
      />

      <Modal visible={openDialog} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <ScrollView contentContainerStyle={styles.modalCard}>
            <Text style={styles.modalTitle}>Create Production Batch</Text>

            <Text style={styles.label}>Product</Text>
            <Pressable style={styles.selectField} onPress={() => setProductPickerOpen(true)}>
              <Text style={styles.selectText}>
                {selectedProduct
                  ? `${selectedProduct.name} (${selectedProduct.sku})`
                  : 'Select Product'}
              </Text>
            </Pressable>

            <Text style={styles.label}>Formula</Text>
            <Pressable style={styles.selectField} onPress={() => setFormulaPickerOpen(true)}>
              <Text style={styles.selectText}>
                {selectedFormula
                  ? `${selectedFormula.formula_code} - ${selectedFormula.name}`
                  : 'Select Formula'}
              </Text>
            </Pressable>

            <Text style={styles.label}>Quantity</Text>
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              value={formData.quantity}
              onChangeText={(value) => setFormData({ ...formData, quantity: value })}
              placeholder="Enter quantity"
            />

            <Text style={styles.label}>Planned Output</Text>
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              value={formData.plannedOutput}
              onChangeText={(value) => setFormData({ ...formData, plannedOutput: value })}
              placeholder="Optional (defaults to quantity)"
            />

            <Text style={styles.label}>Production Date</Text>
            <TextInput
              style={styles.input}
              value={formData.productionDate}
              onChangeText={(value) => setFormData({ ...formData, productionDate: value })}
              placeholder="YYYY-MM-DD"
            />

            <Text style={styles.label}>Expiry Date (Optional)</Text>
            <TextInput
              style={styles.input}
              value={formData.expiryDate}
              onChangeText={(value) => setFormData({ ...formData, expiryDate: value })}
              placeholder="YYYY-MM-DD"
            />

            <View style={styles.modalActions}>
              <Pressable style={styles.outlineButton} onPress={() => setOpenDialog(false)}>
                <Text style={styles.outlineText}>Cancel</Text>
              </Pressable>
              <Pressable style={styles.primaryButton} onPress={handleCreateBatch}>
                <Text style={styles.buttonText}>Create Batch</Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </Modal>

      <Modal visible={productPickerOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.pickerCard}>
            <Text style={styles.modalTitle}>Select Product</Text>
            <FlatList
              data={products}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <Pressable
                  style={styles.pickerItem}
                  onPress={() => {
                    setFormData({ ...formData, productId: item.id });
                    setProductPickerOpen(false);
                  }}
                >
                  <Text style={styles.pickerText}>
                    {item.name} ({item.sku})
                  </Text>
                </Pressable>
              )}
            />
            <Pressable style={styles.outlineButton} onPress={() => setProductPickerOpen(false)}>
              <Text style={styles.outlineText}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={formulaPickerOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.pickerCard}>
            <Text style={styles.modalTitle}>Select Formula</Text>
            <FlatList
              data={formulas}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <Pressable
                  style={styles.pickerItem}
                  onPress={() => {
                    setFormData({ ...formData, formulaId: item.id });
                    setFormulaPickerOpen(false);
                  }}
                >
                  <Text style={styles.pickerText}>
                    {item.formula_code} - {item.name}
                  </Text>
                </Pressable>
              )}
            />
            <Pressable style={styles.outlineButton} onPress={() => setFormulaPickerOpen(false)}>
              <Text style={styles.outlineText}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
  },
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    gap: 10,
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
    flex: 1,
  },
  primaryButton: {
    backgroundColor: '#1976d2',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 6,
  },
  buttonText: {
    color: '#fff',
    fontWeight: '600',
  },
  batchCard: {
    backgroundColor: '#f5f5f5',
    padding: 16,
    borderRadius: 8,
    marginBottom: 12,
  },
  batchNumber: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 6,
    fontFamily: 'monospace',
  },
  batchMeta: {
    color: '#555',
    marginBottom: 4,
  },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    marginTop: 8,
  },
  badgeText: {
    color: '#fff',
    fontSize: 12,
    textTransform: 'capitalize',
  },
  empty: {
    textAlign: 'center',
    marginTop: 30,
    color: '#777',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 20,
    gap: 12,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  label: {
    fontSize: 14,
    color: '#555',
  },
  input: {
    borderWidth: 1,
    borderColor: '#ccc',
    padding: 10,
    borderRadius: 6,
  },
  selectField: {
    borderWidth: 1,
    borderColor: '#ccc',
    padding: 12,
    borderRadius: 6,
    backgroundColor: '#f9f9f9',
  },
  selectText: {
    color: '#333',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  outlineButton: {
    borderWidth: 1,
    borderColor: '#1976d2',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 6,
  },
  outlineText: {
    color: '#1976d2',
    fontWeight: '600',
  },
  pickerCard: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 20,
    maxHeight: '80%',
  },
  pickerItem: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  pickerText: {
    fontSize: 14,
    color: '#333',
  },
});

const statusStyles: Record<string, ViewStyle> = {
  approved: { backgroundColor: '#2e7d32' },
  completed: { backgroundColor: '#0288d1' },
  in_progress: { backgroundColor: '#ed6c02' },
  pending: { backgroundColor: '#f9a825' },
  default: { backgroundColor: '#6b7280' },
};
