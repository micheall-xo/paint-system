import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import NfcManager, { NfcTech } from 'react-native-nfc-manager';
import { Camera, CameraView } from 'expo-camera';
import * as Location from 'expo-location';
import api from '../../services/api';

type ZoneName = 'mixing_room' | 'warehouse' | 'loading_dock';
type TrackingMode = 'material' | 'equipment';

type WorkerBatch = {
  id: string;
  batch_number: string;
  status: string;
};

export default function NFCScanScreen() {
  const [hasNfc, setHasNfc] = useState(false);
  const [hasPermission, setHasPermission] = useState(false);
  const [nfcLoading, setNfcLoading] = useState(false);
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [workedMinutesToday, setWorkedMinutesToday] = useState(0);
  const [isClockedIn, setIsClockedIn] = useState(false);
  const [workerBatches, setWorkerBatches] = useState<WorkerBatch[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState('');
  const [gateLocation, setGateLocation] = useState<'Main Gate' | 'North Gate' | 'South Gate' | 'Warehouse Gate'>(
    'Main Gate'
  );
  const [zoneName, setZoneName] = useState<ZoneName>('mixing_room');
  const [scanType, setScanType] = useState<'production' | 'shipment' | 'inventory' | 'return'>(
    'inventory'
  );
  const [trackingMode, setTrackingMode] = useState<TrackingMode>('material');
  const [scanCode, setScanCode] = useState('');
  const [quantityUsed, setQuantityUsed] = useState('1');
  const [trackingResult, setTrackingResult] = useState<any>(null);
  const [cameraVisible, setCameraVisible] = useState(false);
  const [cameraLocked, setCameraLocked] = useState(false);
  const [maintenanceForm, setMaintenanceForm] = useState({
    operationType: '',
    description: '',
    nextServiceDate: '',
    notes: '',
  });

  useEffect(() => {
    checkNfc();
    requestPermissions();
    loadAttendance();
    loadWorkerBatches();
  }, []);

  const activeBatch = useMemo(
    () => workerBatches.find((batch) => batch.id === selectedBatchId) || null,
    [workerBatches, selectedBatchId]
  );

  const checkNfc = async () => {
    const supported = await NfcManager.isSupported();
    if (supported) {
      await NfcManager.start();
      setHasNfc(true);
    }
  };

  const requestPermissions = async () => {
    const { status: cameraStatus } = await Camera.requestCameraPermissionsAsync();
    const { status: locationStatus } = await Location.requestForegroundPermissionsAsync();
    setHasPermission(cameraStatus === 'granted' && locationStatus === 'granted');
  };

  const loadAttendance = async () => {
    try {
      const response = await api.get('/operations/attendance/me');
      const payload = response.data || { workedMinutesToday: 0, logs: [] };
      setWorkedMinutesToday(Number(payload.workedMinutesToday || 0));
      const openSession = Array.isArray(payload.logs)
        ? payload.logs.find((log: any) => !!log.clock_in && !log.clock_out)
        : null;
      setIsClockedIn(Boolean(openSession));
    } catch {
      // Ignore until backend is available.
    }
  };

  const loadWorkerBatches = async () => {
    try {
      const response = await api.get('/worker/history?limit=50');
      const rows = Array.isArray(response.data) ? response.data : [];
      const mapped: WorkerBatch[] = rows.map((item: any) => ({
        id: item.id,
        batch_number: item.batch_number,
        status: item.status,
      }));
      setWorkerBatches(mapped);
      if (!selectedBatchId && mapped.length > 0) {
        setSelectedBatchId(mapped[0].id);
      }
    } catch {
      // Ignore until backend is available.
    }
  };

  const readTagUid = async () => {
    await NfcManager.requestTechnology(NfcTech.Ndef);
    const tag = await NfcManager.getTag();
    return tag?.id || '';
  };

  const handleClockIn = async () => {
    if (!hasNfc) {
      Alert.alert('Error', 'NFC is not supported on this device');
      return;
    }

    setAttendanceLoading(true);
    try {
      const tagUid = await readTagUid();
      await api.post('/operations/attendance/clock-in', {
        rfidTagUid: tagUid || undefined,
        gateLocation,
      });
      await loadAttendance();
      Alert.alert('Success', 'Clock-in recorded');
    } catch (error: any) {
      Alert.alert('Clock-In Error', error?.response?.data?.error || error.message);
    } finally {
      setAttendanceLoading(false);
      NfcManager.cancelTechnologyRequest();
    }
  };

  const handleClockOut = async () => {
    setAttendanceLoading(true);
    try {
      await api.post('/operations/attendance/clock-out');
      await loadAttendance();
      Alert.alert('Success', 'Clock-out recorded');
    } catch (error: any) {
      Alert.alert('Clock-Out Error', error?.response?.data?.error || error.message);
    } finally {
      setAttendanceLoading(false);
    }
  };

  const handleZoneEntry = async () => {
    setAttendanceLoading(true);
    try {
      await api.post('/operations/attendance/zone-entry', { zoneName });
      Alert.alert('Success', `Zone entry logged: ${zoneName}`);
    } catch (error: any) {
      Alert.alert('Zone Error', error?.response?.data?.error || error.message);
    } finally {
      setAttendanceLoading(false);
    }
  };

  const handleNfcInventoryScan = async () => {
    if (!hasNfc) {
      Alert.alert('Error', 'NFC is not supported on this device');
      return;
    }

    setNfcLoading(true);
    try {
      await NfcManager.requestTechnology(NfcTech.Ndef);
      const tag = await NfcManager.getTag();
      const tagUid = tag?.id || '';
      const location = await Location.getCurrentPositionAsync({});

      const response = await api.post('/nfc/scan', {
        tagUid,
        scanType,
        location: {
          lat: location.coords.latitude,
          lng: location.coords.longitude,
        },
      });

      const data = response.data;
      Alert.alert('Success', `NFC scanned: ${data.tag.batch_number}`);
    } catch (error: any) {
      Alert.alert('NFC Scan Error', error?.response?.data?.error || error.message);
    } finally {
      setNfcLoading(false);
      NfcManager.cancelTechnologyRequest();
    }
  };

  const openCameraScanner = () => {
    if (!hasPermission) {
      Alert.alert('Permission required', 'Camera permission is required for QR/barcode scanning.');
      return;
    }
    setCameraLocked(false);
    setCameraVisible(true);
  };

  const handleBarcodeScanned = ({ data }: { data: string }) => {
    if (cameraLocked) return;
    setCameraLocked(true);
    setScanCode(data);
    setCameraVisible(false);
    Alert.alert('Scan captured', `Code: ${data}`);
  };

  const handleMaterialScan = async () => {
    if (!scanCode.trim()) {
      Alert.alert('Missing code', 'Scan or enter a material container code.');
      return;
    }
    if (!selectedBatchId) {
      Alert.alert('Missing batch', 'Select a batch first.');
      return;
    }

    setTrackingLoading(true);
    setTrackingResult(null);
    try {
      const response = await api.post('/tracking/materials/scan', {
        scanCode: scanCode.trim(),
        batchId: selectedBatchId,
        quantityUsed: Number(quantityUsed) > 0 ? Number(quantityUsed) : undefined,
      });
      setTrackingResult(response.data);
      Alert.alert('Success', 'Material verified and inventory deducted.');
    } catch (error: any) {
      const message = error?.response?.data?.error || error.message;
      Alert.alert('Material Scan Error', message);
      if (error?.response?.data) {
        setTrackingResult(error.response.data);
      }
    } finally {
      setTrackingLoading(false);
    }
  };

  const handleEquipmentScan = async () => {
    if (!scanCode.trim()) {
      Alert.alert('Missing code', 'Scan or enter an equipment code.');
      return;
    }

    setTrackingLoading(true);
    setTrackingResult(null);
    try {
      const response = await api.post('/tracking/equipment/scan', {
        scanCode: scanCode.trim(),
      });
      setTrackingResult(response.data);
      Alert.alert('Success', 'Equipment data loaded.');
    } catch (error: any) {
      Alert.alert('Equipment Scan Error', error?.response?.data?.error || error.message);
    } finally {
      setTrackingLoading(false);
    }
  };

  const handleRecordMaintenance = async () => {
    const equipmentId = trackingResult?.equipment?.id;
    if (!equipmentId) {
      Alert.alert('No equipment selected', 'Scan equipment first.');
      return;
    }
    if (!maintenanceForm.operationType.trim() || !maintenanceForm.description.trim()) {
      Alert.alert('Missing fields', 'Operation type and description are required.');
      return;
    }

    setTrackingLoading(true);
    try {
      await api.post(`/tracking/equipment/${equipmentId}/maintenance`, {
        operationType: maintenanceForm.operationType.trim(),
        description: maintenanceForm.description.trim(),
        nextServiceDate: maintenanceForm.nextServiceDate.trim() || undefined,
        notes: maintenanceForm.notes.trim() || undefined,
      });

      const refreshed = await api.post('/tracking/equipment/scan', {
        scanCode: trackingResult.equipment.asset_code,
      });
      setTrackingResult(refreshed.data);
      setMaintenanceForm({
        operationType: '',
        description: '',
        nextServiceDate: '',
        notes: '',
      });
      Alert.alert('Success', 'Maintenance operation recorded.');
    } catch (error: any) {
      Alert.alert('Maintenance Error', error?.response?.data?.error || error.message);
    } finally {
      setTrackingLoading(false);
    }
  };

  const formatWorked = (minutes: number) => {
    const value = Math.max(0, Math.floor(minutes || 0));
    return `${Math.floor(value / 60)}h ${value % 60}m`;
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Scanner Console</Text>

      <Text style={styles.sectionTitle}>Workforce Access</Text>
      <View style={styles.card}>
        <Text style={styles.summaryText}>Status: {isClockedIn ? 'Clocked In' : 'Clocked Out'}</Text>
        <Text style={styles.summaryText}>Worked Today: {formatWorked(workedMinutesToday)}</Text>
      </View>

      <Text style={styles.label}>Gate Location</Text>
      <View style={styles.chipRow}>
        {(['Main Gate', 'North Gate', 'South Gate', 'Warehouse Gate'] as const).map((gate) => (
          <Pressable
            key={gate}
            onPress={() => setGateLocation(gate)}
            style={[styles.chip, gateLocation === gate && styles.chipActive]}
          >
            <Text style={[styles.chipText, gateLocation === gate && styles.chipTextActive]}>
              {gate}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.actionRow}>
        <Button
          title={attendanceLoading ? 'Please wait...' : 'Clock In (NFC Tap)'}
          onPress={handleClockIn}
          disabled={!hasNfc || attendanceLoading || isClockedIn}
        />
      </View>
      <View style={styles.actionRow}>
        <Button
          title={attendanceLoading ? 'Please wait...' : 'Clock Out'}
          onPress={handleClockOut}
          disabled={attendanceLoading || !isClockedIn}
        />
      </View>

      <Text style={styles.label}>Zone Checkpoint</Text>
      <View style={styles.chipRow}>
        {(
          [
            { value: 'mixing_room', label: 'Mixing Room' },
            { value: 'warehouse', label: 'Warehouse' },
            { value: 'loading_dock', label: 'Loading Dock' },
          ] as const
        ).map((zone) => (
          <Pressable
            key={zone.value}
            onPress={() => setZoneName(zone.value)}
            style={[styles.chip, zoneName === zone.value && styles.chipActive]}
          >
            <Text style={[styles.chipText, zoneName === zone.value && styles.chipTextActive]}>
              {zone.label}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.actionRow}>
        <Button
          title={attendanceLoading ? 'Please wait...' : 'Log Zone Entry'}
          onPress={handleZoneEntry}
          disabled={attendanceLoading}
        />
      </View>

      <Text style={styles.sectionTitle}>NFC Inventory Scan</Text>
      <Text style={styles.label}>NFC Scan Type</Text>
      <View style={styles.chipRow}>
        {(['production', 'shipment', 'inventory', 'return'] as const).map((type) => (
          <Pressable
            key={type}
            onPress={() => setScanType(type)}
            style={[styles.chip, scanType === type && styles.chipActive]}
          >
            <Text style={[styles.chipText, scanType === type && styles.chipTextActive]}>
              {type}
            </Text>
          </Pressable>
        ))}
      </View>
      {!hasNfc && <Text style={styles.error}>NFC not supported on this device</Text>}
      {!hasPermission && <Text style={styles.error}>Camera/location permissions required</Text>}
      <View style={styles.actionRow}>
        <Button
          title={nfcLoading ? 'Scanning...' : 'Scan NFC Tag'}
          onPress={handleNfcInventoryScan}
          disabled={!hasNfc || !hasPermission || nfcLoading}
        />
      </View>

      <Text style={styles.sectionTitle}>Smart Inventory and Batch Tracking</Text>
      <Text style={styles.label}>Tracking Mode</Text>
      <View style={styles.chipRow}>
        {(['material', 'equipment'] as const).map((mode) => (
          <Pressable
            key={mode}
            onPress={() => setTrackingMode(mode)}
            style={[styles.chip, trackingMode === mode && styles.chipActive]}
          >
            <Text style={[styles.chipText, trackingMode === mode && styles.chipTextActive]}>
              {mode === 'material' ? 'Raw Material' : 'Equipment'}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>QR/Barcode Code</Text>
      <TextInput
        style={styles.input}
        value={scanCode}
        onChangeText={setScanCode}
        placeholder="Scan or enter code"
      />
      <View style={styles.actionRow}>
        <Button title="Open Camera Scanner" onPress={openCameraScanner} />
      </View>

      {trackingMode === 'material' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Raw Material Tracking</Text>
          <Text style={styles.label}>Batch</Text>
          <View style={styles.chipRow}>
            {workerBatches.map((batch) => (
              <Pressable
                key={batch.id}
                onPress={() => setSelectedBatchId(batch.id)}
                style={[styles.chip, selectedBatchId === batch.id && styles.chipActive]}
              >
                <Text style={[styles.chipText, selectedBatchId === batch.id && styles.chipTextActive]}>
                  {batch.batch_number}
                </Text>
              </Pressable>
            ))}
          </View>
          {!activeBatch && <Text style={styles.error}>No batch selected</Text>}
          <Text style={styles.label}>Quantity Used</Text>
          <TextInput
            style={styles.input}
            value={quantityUsed}
            onChangeText={setQuantityUsed}
            keyboardType="numeric"
            placeholder="1"
          />
          <View style={styles.actionRow}>
            <Button
              title={trackingLoading ? 'Processing...' : 'Verify Ingredient and Deduct Stock'}
              onPress={handleMaterialScan}
              disabled={trackingLoading}
            />
          </View>
        </View>
      )}

      {trackingMode === 'equipment' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Equipment Scanning</Text>
          <View style={styles.actionRow}>
            <Button
              title={trackingLoading ? 'Processing...' : 'Load Maintenance History'}
              onPress={handleEquipmentScan}
              disabled={trackingLoading}
            />
          </View>

          {trackingResult?.equipment && (
            <>
              <Text style={styles.summaryText}>
                Machine: {trackingResult.equipment.machine_name} ({trackingResult.equipment.asset_code})
              </Text>
              <Text style={styles.summaryText}>
                Last Service: {trackingResult.lastServiceDate || '-'}
              </Text>
              <Text style={styles.summaryText}>
                Next Service: {trackingResult.nextServiceDate || '-'}
              </Text>
              <Text style={styles.label}>Operation Type</Text>
              <TextInput
                style={styles.input}
                value={maintenanceForm.operationType}
                onChangeText={(value) => setMaintenanceForm((prev) => ({ ...prev, operationType: value }))}
                placeholder="Routine service"
              />
              <Text style={styles.label}>Description</Text>
              <TextInput
                style={[styles.input, styles.multilineInput]}
                value={maintenanceForm.description}
                onChangeText={(value) => setMaintenanceForm((prev) => ({ ...prev, description: value }))}
                placeholder="What maintenance operation was completed?"
                multiline
              />
              <Text style={styles.label}>Next Service Date (YYYY-MM-DD)</Text>
              <TextInput
                style={styles.input}
                value={maintenanceForm.nextServiceDate}
                onChangeText={(value) => setMaintenanceForm((prev) => ({ ...prev, nextServiceDate: value }))}
                placeholder="2026-08-20"
              />
              <Text style={styles.label}>Notes (Optional)</Text>
              <TextInput
                style={[styles.input, styles.multilineInput]}
                value={maintenanceForm.notes}
                onChangeText={(value) => setMaintenanceForm((prev) => ({ ...prev, notes: value }))}
                placeholder="Additional notes"
                multiline
              />
              <View style={styles.actionRow}>
                <Button
                  title={trackingLoading ? 'Saving...' : 'Record Maintenance Operation'}
                  onPress={handleRecordMaintenance}
                  disabled={trackingLoading}
                />
              </View>
              <Text style={styles.label}>Recent Maintenance History</Text>
              {(trackingResult.maintenanceHistory || []).slice(0, 5).map((item: any) => (
                <View key={item.id} style={styles.historyCard}>
                  <Text style={styles.historyText}>
                    {item.operation_type} - {new Date(item.performed_at).toLocaleString()}
                  </Text>
                  <Text style={styles.historyText}>{item.description}</Text>
                </View>
              ))}
            </>
          )}
        </View>
      )}

      {trackingResult?.verified && trackingMode === 'material' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Material Scan Result</Text>
          <Text style={styles.summaryText}>Batch: {trackingResult.batchNumber}</Text>
          <Text style={styles.summaryText}>Material: {trackingResult.material?.name}</Text>
          <Text style={styles.summaryText}>
            Deducted: {trackingResult.deductedQuantity} {trackingResult.material?.unit}
          </Text>
          <Text style={styles.summaryText}>
            Remaining Stock: {trackingResult.material?.remainingStock}
          </Text>
          <Text style={styles.summaryText}>
            Container Remaining: {trackingResult.container?.remainingQuantity}
          </Text>
        </View>
      )}

      <View style={styles.actionRow}>
        <Button
          title="Refresh Attendance and Batches"
          onPress={() => {
            loadAttendance();
            loadWorkerBatches();
          }}
        />
      </View>

      <Modal visible={cameraVisible} animationType="slide" onRequestClose={() => setCameraVisible(false)}>
        <View style={styles.cameraContainer}>
          <CameraView
            style={styles.camera}
            facing="back"
            barcodeScannerSettings={{
              barcodeTypes: ['qr', 'code128', 'code39', 'ean13', 'ean8', 'upc_a', 'upc_e'],
            }}
            onBarcodeScanned={cameraLocked ? undefined : handleBarcodeScanned}
          />
          <View style={styles.cameraFooter}>
            <Button title="Close Scanner" onPress={() => setCameraVisible(false)} />
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: 16,
    backgroundColor: '#fff',
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 12,
    color: '#1b1b1b',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1b1b1b',
    marginTop: 14,
    marginBottom: 8,
  },
  label: {
    fontSize: 13,
    color: '#444',
    marginBottom: 6,
  },
  card: {
    borderWidth: 1,
    borderColor: '#d9d9d9',
    borderRadius: 8,
    padding: 12,
    marginBottom: 10,
    backgroundColor: '#fafafa',
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 8,
    color: '#222',
  },
  summaryText: {
    fontSize: 13,
    color: '#333',
    marginBottom: 4,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  chip: {
    borderWidth: 1,
    borderColor: '#1976d2',
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  chipActive: {
    backgroundColor: '#1976d2',
  },
  chipText: {
    color: '#1976d2',
    fontSize: 12,
  },
  chipTextActive: {
    color: '#fff',
  },
  input: {
    borderWidth: 1,
    borderColor: '#cfcfcf',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 10,
    backgroundColor: '#fff',
  },
  multilineInput: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
  actionRow: {
    marginBottom: 10,
  },
  error: {
    color: '#b71c1c',
    marginBottom: 10,
  },
  historyCard: {
    borderWidth: 1,
    borderColor: '#e5e5e5',
    borderRadius: 6,
    padding: 8,
    marginBottom: 6,
    backgroundColor: '#fff',
  },
  historyText: {
    fontSize: 12,
    color: '#333',
  },
  cameraContainer: {
    flex: 1,
    backgroundColor: '#000',
  },
  camera: {
    flex: 1,
  },
  cameraFooter: {
    padding: 12,
    backgroundColor: '#111',
  },
});
