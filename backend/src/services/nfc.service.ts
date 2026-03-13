import { pool } from '../config/database';
import { createError } from '../middleware/error.middleware';
import ledgerService from './ledger.service';
import mlService from './ml.service';

export interface NFCScanData {
  tagUid: string;
  batchId?: string;
  scanType: 'production' | 'shipment' | 'inventory' | 'return';
  location?: { lat: number; lng: number };
  deviceInfo?: any;
  imageHash?: string;
}

export class NFCService {
  async registerTag(tagUid: string, batchId: string, userId: string) {
    // Check if tag already exists
    const existing = await pool.query(
      'SELECT id FROM nfc_tags WHERE tag_uid = $1',
      [tagUid]
    );

    if (existing.rows.length > 0) {
      throw createError('NFC tag already registered', 409);
    }

    // Verify batch exists
    const batch = await pool.query(
      'SELECT id FROM production_batches WHERE id = $1',
      [batchId]
    );

    if (batch.rows.length === 0) {
      throw createError('Batch not found', 404);
    }

    // Register tag
    const result = await pool.query(
      `INSERT INTO nfc_tags (tag_uid, batch_id, registered_by)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [tagUid, batchId, userId]
    );

    // Add to ledger
    await ledgerService.createTransaction(
      'nfc_register',
      'nfc_tags',
      result.rows[0].id,
      { tagUid, batchId },
      userId
    );

    return result.rows[0];
  }

  async scanTag(scanData: NFCScanData, userId: string) {
    const { tagUid, batchId, scanType, location, deviceInfo, imageHash } = scanData;

    // Find tag
    const tagResult = await pool.query(
      `SELECT n.*, b.id as batch_id, b.status as batch_status, b.product_id
       FROM nfc_tags n
       JOIN production_batches b ON n.batch_id = b.id
       WHERE n.tag_uid = $1 AND n.is_active = true`,
      [tagUid]
    );

    if (tagResult.rows.length === 0) {
      throw createError('NFC tag not found or inactive', 404);
    }

    const tag = tagResult.rows[0];

    // Check for duplicate scan (within time window)
    const duplicateWindow = parseInt(process.env.NFC_DUPLICATE_WINDOW_MINUTES || '5');
    const duplicateCheck = await pool.query(
      `SELECT id FROM inventory_movements 
       WHERE nfc_tag_id = $1 
       AND scan_timestamp > NOW() - INTERVAL '${duplicateWindow} minutes'`,
      [tag.id]
    );

    if (duplicateCheck.rows.length > 0) {
      throw createError('Duplicate scan detected within time window', 409);
    }

    // ML Anomaly Detection
    const anomalyCheck = await mlService.detectAnomaly({
      tagUid,
      batchId: tag.batch_id,
      scanType,
      location,
      deviceInfo,
      previousScans: await this.getTagScanHistory(tag.id),
    });

    if (anomalyCheck.isAnomaly && anomalyCheck.severity === 'critical') {
      // Log critical anomaly
      await pool.query(
        `INSERT INTO ml_anomalies (batch_id, nfc_tag_id, anomaly_type, severity, detected_by_model_id, details)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          tag.batch_id,
          tag.id,
          anomalyCheck.anomalyType,
          'critical',
          anomalyCheck.modelId,
          JSON.stringify(anomalyCheck),
        ]
      );

      throw createError('Critical anomaly detected: ' + anomalyCheck.message, 400);
    }

    // Create inventory movement
    const movementResult = await pool.query(
      `INSERT INTO inventory_movements 
       (batch_id, nfc_tag_id, movement_type, quantity, location, scanned_by, device_info, location_data)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        tag.batch_id,
        tag.id,
        scanType,
        1, // quantity
        location ? `${location.lat},${location.lng}` : null,
        userId,
        deviceInfo ? JSON.stringify(deviceInfo) : null,
        location ? JSON.stringify(location) : null,
      ]
    );

    const movement = movementResult.rows[0];

    // Add to ledger
    await ledgerService.createTransaction(
      'nfc_scan',
      'inventory_movements',
      movement.id,
      { tagUid, batchId: tag.batch_id, scanType, movementId: movement.id },
      userId
    );

    return {
      movement,
      tag,
      anomalyWarning: anomalyCheck.isAnomaly ? anomalyCheck : null,
    };
  }

  async getTagInfo(tagUid: string) {
    const result = await pool.query(
      `SELECT n.*, b.batch_number, b.production_date, b.status as batch_status,
              p.name as product_name, p.sku as product_sku
       FROM nfc_tags n
       JOIN production_batches b ON n.batch_id = b.id
       JOIN paint_products p ON b.product_id = p.id
       WHERE n.tag_uid = $1`,
      [tagUid]
    );

    if (result.rows.length === 0) {
      throw createError('NFC tag not found', 404);
    }

    return result.rows[0];
  }

  private async getTagScanHistory(tagId: string) {
    const result = await pool.query(
      `SELECT scan_timestamp, movement_type, location_data
       FROM inventory_movements
       WHERE nfc_tag_id = $1
       ORDER BY scan_timestamp DESC
       LIMIT 10`,
      [tagId]
    );

    return result.rows;
  }
}

export default new NFCService();
