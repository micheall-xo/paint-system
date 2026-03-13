# Machine Learning Models

This directory contains machine learning models for the paint manufacturing system.

## Model Types

### 1. Anomaly Detection
- **Purpose**: Detect counterfeit NFC tags, duplicate scans, and inventory mismatches
- **Input**: NFC scan data, location, device info, historical scans
- **Output**: Anomaly probability, type, severity
- **Algorithm**: Isolation Forest + Neural Network

### 2. Quality Control
- **Purpose**: Predict batch quality before final approval
- **Input**: Formulation data, material usage, production parameters
- **Output**: Quality score, defect probability, recommendations
- **Algorithm**: Random Forest + Gradient Boosting

### 3. Demand Forecasting
- **Purpose**: Predict inventory needs and production requirements
- **Input**: Historical sales, seasonal patterns, product categories
- **Output**: Forecasted demand per product
- **Algorithm**: LSTM or Prophet

## Model Training

Models are trained using Python with TensorFlow/PyTorch and saved in formats compatible with:
- **Server-side**: TensorFlow SavedModel or ONNX
- **On-device (Mobile)**: TensorFlow.js or TensorFlow Lite

## Training Scripts

```bash
# Train anomaly detection model
python training_scripts/train_anomaly_detection.py

# Train quality control model
python training_scripts/train_quality_control.py

# Train demand forecasting model
python training_scripts/train_demand_forecast.py
```

## Model Deployment

Models are registered in the database via the `ml_models` table. The backend ML service loads models based on the `model_path` field.

## Integration

- **Server-side**: Models run in Python service or as TensorFlow.js in Node.js
- **Mobile**: Lightweight TensorFlow Lite models for real-time inference
- **API**: `/api/v1/ml/predict/*` endpoints
