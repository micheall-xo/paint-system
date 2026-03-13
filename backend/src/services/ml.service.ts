import { pool } from '../config/database';
import { createError } from '../middleware/error.middleware';

export interface AnomalyPrediction {
  isAnomaly: boolean;
  anomalyType?: 'counterfeit_tag' | 'quality_issue' | 'inventory_mismatch' | 'duplicate_scan';
  severity?: 'low' | 'medium' | 'high' | 'critical';
  confidence: number;
  message: string;
  modelId?: string;
}

export interface QualityPrediction {
  qualityScore: number; // 0-1
  defectProbability: number;
  recommendations: string[];
  confidence: number;
}

export interface DemandForecast {
  productId: string;
  forecastedQuantity: number;
  confidence: number;
  timeframe: string;
}

export class MLService {
  async detectAnomaly(scanData: any): Promise<AnomalyPrediction> {
    // TODO: Integrate with actual ML model
    // For now, implement basic rule-based detection

    // Check for suspicious patterns
    const issues: string[] = [];
    let severity: 'low' | 'medium' | 'high' | 'critical' = 'low';

    // Check for duplicate scans in short time
    if (scanData.previousScans && scanData.previousScans.length > 0) {
      const recentScan = scanData.previousScans[0];
      const timeDiff = Date.now() - new Date(recentScan.scan_timestamp).getTime();
      if (timeDiff < 60000) { // Less than 1 minute
        issues.push('Very recent duplicate scan');
        severity = 'high';
      }
    }

    // Check location consistency
    if (scanData.location && scanData.previousScans && scanData.previousScans.length > 0) {
      const lastLocation = scanData.previousScans[0].location_data;
      if (lastLocation) {
        const distance = this.calculateDistance(
          scanData.location,
          lastLocation
        );
        if (distance > 1000) { // More than 1km in short time
          issues.push('Unusual location jump');
          severity = 'medium';
        }
      }
    }

    // Get active anomaly detection model
    const modelResult = await pool.query(
      `SELECT id FROM ml_models 
       WHERE model_type = 'anomaly_detection' AND is_active = true 
       ORDER BY deployed_at DESC LIMIT 1`
    );

    const modelId = modelResult.rows[0]?.id;

    if (issues.length > 0) {
      return {
        isAnomaly: true,
        anomalyType: 'inventory_mismatch',
        severity,
        confidence: 0.7,
        message: issues.join('; '),
        modelId,
      };
    }

    return {
      isAnomaly: false,
      confidence: 0.9,
      message: 'No anomalies detected',
      modelId,
    };
  }

  async predictQuality(batchData: any): Promise<QualityPrediction> {
    // TODO: Integrate with actual ML model
    // For now, return mock prediction

    const modelResult = await pool.query(
      `SELECT id FROM ml_models 
       WHERE model_type = 'quality_control' AND is_active = true 
       ORDER BY deployed_at DESC LIMIT 1`
    );

    // Mock quality prediction
    return {
      qualityScore: 0.85,
      defectProbability: 0.15,
      recommendations: [
        'Verify pigment ratios',
        'Check mixing temperature',
        'Review material batch dates',
      ],
      confidence: 0.8,
    };
  }

  async forecastDemand(
    productId: string,
    timeframe: string = '30d'
  ): Promise<DemandForecast> {
    // TODO: Integrate with actual ML model
    // For now, return mock forecast

    return {
      productId,
      forecastedQuantity: 100,
      confidence: 0.75,
      timeframe,
    };
  }

  async savePrediction(
    modelId: string,
    batchId: string,
    predictionType: string,
    inputData: any,
    predictionResult: any,
    confidenceScore: number
  ) {
    await pool.query(
      `INSERT INTO ml_predictions 
       (model_id, batch_id, prediction_type, input_data, prediction_result, confidence_score)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        modelId,
        batchId,
        predictionType,
        JSON.stringify(inputData),
        JSON.stringify(predictionResult),
        confidenceScore,
      ]
    );
  }

  private calculateDistance(
    loc1: { lat: number; lng: number },
    loc2: { lat: number; lng: number }
  ): number {
    // Haversine formula
    const R = 6371e3; // Earth radius in meters
    const phi1 = (loc1.lat * Math.PI) / 180;
    const phi2 = (loc2.lat * Math.PI) / 180;
    const deltaPhi = ((loc2.lat - loc1.lat) * Math.PI) / 180;
    const deltaLambda = ((loc2.lng - loc1.lng) * Math.PI) / 180;

    const a =
      Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
      Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c; // Distance in meters
  }
}

export default new MLService();
