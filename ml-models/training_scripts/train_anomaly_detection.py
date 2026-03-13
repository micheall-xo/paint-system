import argparse
import json
import os
from datetime import datetime, timezone

import numpy as np


def get_isolation_forest():
    try:
        from sklearn.ensemble import IsolationForest
    except Exception:
        return None
    return IsolationForest


def write_artifacts(output_dir, name, algorithm, inputs, outputs, model, metrics):
    os.makedirs(output_dir, exist_ok=True)

    metadata = {
        "name": name,
        "version": "0.2.0",
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "algorithm": algorithm,
        "metrics": metrics,
        "model_format": "json",
        "notes": "Trained on synthetic data. Replace with real production training.",
    }

    signature = {
        "inputs": inputs,
        "outputs": outputs,
    }

    with open(os.path.join(output_dir, "model_metadata.json"), "w", encoding="utf-8") as f:
        json.dump(metadata, f, indent=2)

    with open(os.path.join(output_dir, "model_signature.json"), "w", encoding="utf-8") as f:
        json.dump(signature, f, indent=2)

    model_path = os.path.join(output_dir, "model.json")
    with open(model_path, "w", encoding="utf-8") as f:
        json.dump(model, f, indent=2)
    return model_path


def build_synthetic_data(samples: int = 1200):
    rng = np.random.default_rng(42)
    nfc_uid = rng.integers(1, 20000, size=samples)
    scan_timestamp = rng.integers(1_700_000_000, 1_750_000_000, size=samples)
    device_id = rng.integers(1, 2500, size=samples)
    location_lat = rng.normal(loc=6.5, scale=0.4, size=samples)
    location_lng = rng.normal(loc=3.3, scale=0.4, size=samples)
    scan_count_24h = rng.poisson(lam=3.2, size=samples)

    X = np.column_stack(
        [nfc_uid, scan_timestamp, device_id, location_lat, location_lng, scan_count_24h]
    )

    anomaly_idx = rng.choice(samples, size=int(samples * 0.05), replace=False)
    X[anomaly_idx, 3] += rng.normal(8, 1.5, size=anomaly_idx.size)
    X[anomaly_idx, 4] += rng.normal(8, 1.5, size=anomaly_idx.size)
    return X


def train_fallback(X: np.ndarray):
    mean = X.mean(axis=0)
    std = X.std(axis=0) + 1e-6
    return {"mean": mean.tolist(), "std": std.tolist()}


def main():
    parser = argparse.ArgumentParser(description="Train anomaly detection model.")
    parser.add_argument(
        "--output-dir",
        default=os.path.join("ml-models", "models", "anomaly_detection"),
        help="Directory to write model artifacts",
    )
    parser.add_argument("--samples", type=int, default=1200, help="Synthetic samples")
    args = parser.parse_args()

    X = build_synthetic_data(args.samples)

    IsolationForest = get_isolation_forest()
    if IsolationForest is not None:
        model_obj = IsolationForest(
            n_estimators=200,
            contamination=0.05,
            random_state=42,
        )
        model_obj.fit(X)
        model = {"sklearn": "IsolationForest", "n_estimators": 200, "contamination": 0.05}
        algorithm = "Isolation Forest"
    else:
        model = train_fallback(X)
        algorithm = "Z-score baseline"

    metrics = {
        "train_samples": int(X.shape[0]),
        "contamination": 0.05,
    }

    model_path = write_artifacts(
        output_dir=args.output_dir,
        name="anomaly_detection",
        algorithm=algorithm,
        inputs=[
            "nfc_uid",
            "scan_timestamp",
            "device_id",
            "location_lat",
            "location_lng",
            "scan_count_24h",
        ],
        outputs=["anomaly_score", "is_anomaly"],
        model=model,
        metrics=metrics,
    )

    with open(os.path.join(args.output_dir, "model_paths.json"), "w", encoding="utf-8") as f:
        json.dump({"model_path": model_path, "model_format": "json"}, f, indent=2)


if __name__ == "__main__":
    main()
