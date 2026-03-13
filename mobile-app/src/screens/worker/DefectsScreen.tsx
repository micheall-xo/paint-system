import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Modal,
  TextInput,
  FlatList,
  ActivityIndicator,
  Alert,
} from 'react-native';
import api from '../../services/api';

interface Batch {
  id: string;
  batch_number: string;
  product_name: string;
}

const severityOptions = ['low', 'medium', 'high', 'critical'] as const;

export default function DefectsScreen() {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);
  const [openDialog, setOpenDialog] = useState(false);
  const [batchPickerOpen, setBatchPickerOpen] = useState(false);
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
      setBatches(response.data || []);
    } catch (error) {
      console.error('Failed to fetch batches:', error);
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setFormData({
      batchId: '',
      description: '',
      severity: 'medium',
    });
  };

  const handleReportDefect = async () => {
    if (!formData.batchId || !formData.description) {
      Alert.alert('Missing fields', 'Please select a batch and add a description.');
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
      Alert.alert('Success', 'Defect reported successfully.');
    } catch (error: any) {
      Alert.alert('Report failed', error?.response?.data?.error || 'Try again.');
    }
  };

  const selectedBatch = batches.find((batch) => batch.id === formData.batchId);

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
        <Text style={styles.title}>Report Defect</Text>
        <Pressable style={styles.primaryButton} onPress={() => setOpenDialog(true)}>
          <Text style={styles.buttonText}>Report New Defect</Text>
        </Pressable>
      </View>

      <Text style={styles.infoText}>
        Report any quality issues, defects, or anomalies you encounter during production.
      </Text>

      <Modal visible={openDialog} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Report Defect</Text>

            <Text style={styles.label}>Batch</Text>
            <Pressable style={styles.selectField} onPress={() => setBatchPickerOpen(true)}>
              <Text style={styles.selectText}>
                {selectedBatch
                  ? `${selectedBatch.batch_number} - ${selectedBatch.product_name}`
                  : 'Select Batch'}
              </Text>
            </Pressable>

            <Text style={styles.label}>Description</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={formData.description}
              onChangeText={(value) => setFormData({ ...formData, description: value })}
              placeholder="Describe the defect or issue..."
              multiline
            />

            <Text style={styles.label}>Severity</Text>
            <View style={styles.severityRow}>
              {severityOptions.map((option) => (
                <Pressable
                  key={option}
                  style={[
                    styles.severityChip,
                    formData.severity === option && styles.severityChipActive,
                  ]}
                  onPress={() => setFormData({ ...formData, severity: option })}
                >
                  <Text
                    style={[
                      styles.severityText,
                      formData.severity === option && styles.severityTextActive,
                    ]}
                  >
                    {option}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.modalActions}>
              <Pressable style={styles.outlineButton} onPress={() => setOpenDialog(false)}>
                <Text style={styles.outlineText}>Cancel</Text>
              </Pressable>
              <Pressable style={styles.primaryButton} onPress={handleReportDefect}>
                <Text style={styles.buttonText}>Submit Report</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={batchPickerOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.pickerCard}>
            <Text style={styles.modalTitle}>Select Batch</Text>
            <FlatList
              data={batches}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <Pressable
                  style={styles.pickerItem}
                  onPress={() => {
                    setFormData({ ...formData, batchId: item.id });
                    setBatchPickerOpen(false);
                  }}
                >
                  <Text style={styles.pickerText}>
                    {item.batch_number} - {item.product_name}
                  </Text>
                </Pressable>
              )}
            />
            <Pressable style={styles.outlineButton} onPress={() => setBatchPickerOpen(false)}>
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
  infoText: {
    fontSize: 14,
    color: '#666',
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
  textArea: {
    minHeight: 90,
    textAlignVertical: 'top',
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
  severityRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  severityChip: {
    borderWidth: 1,
    borderColor: '#1976d2',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
  },
  severityChipActive: {
    backgroundColor: '#1976d2',
  },
  severityText: {
    fontSize: 12,
    color: '#1976d2',
    textTransform: 'capitalize',
  },
  severityTextActive: {
    color: '#fff',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 10,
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
