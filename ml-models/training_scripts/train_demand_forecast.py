import argparse
import json
import os
from datetime import datetime, timezone

import numpy as np


def get_random_forest():
    try:
        from sklearn.ensemble import RandomForestRegressor
    except Exception:
        return None
    return RandomForestRegressor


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


def build_synthetic_data(samples: int = 1800):
    rng = np.random.default_rng(21)
    product_id = rng.integers(1, 80, size=samples)
    day_of_year = rng.integers(1, 365, size=samples)
    seasonality = np.sin(2 * np.pi * day_of_year / 365)
    promo_flag = rng.integers(0, 2, size=samples)
    lagged_sales = rng.normal(120, 18, size=samples)

    X = np.column_stack(
        [product_id, day_of_year, seasonality, promo_flag, lagged_sales]
    )

    demand = (
        lagged_sales
        + 15 * seasonality
        + 18 * promo_flag
        + rng.normal(0, 5, size=samples)
    )
    demand = np.clip(demand, 20, 260)
    return X, demand


def train_fallback(X: np.ndarray, y: np.ndarray):
    X_aug = np.column_stack([np.ones(X.shape[0]), X])
    coef, *_ = np.linalg.lstsq(X_aug, y, rcond=None)
    return {"coef": coef.tolist()}


def main():
    parser = argparse.ArgumentParser(description="Train demand forecasting model.")
    parser.add_argument(
        "--output-dir",
        default=os.path.join("ml-models", "models", "demand_forecasting"),
        help="Directory to write model artifacts",
    )
    parser.add_argument("--samples", type=int, default=1800, help="Synthetic samples")
    args = parser.parse_args()

    X, y = build_synthetic_data(args.samples)

    RandomForestRegressor = get_random_forest()
    if RandomForestRegressor is not None:
        model = RandomForestRegressor(
            n_estimators=250,
            random_state=21,
        )
        model.fit(X, y)
        model = {"sklearn": "RandomForestRegressor", "n_estimators": 250}
        algorithm = "Random Forest Regressor"
    else:
        model = train_fallback(X, y)
        algorithm = "Linear regression baseline"

    metrics = {
        "train_samples": int(X.shape[0]),
        "target_output": "forecasted_demand",
    }

    model_path = write_artifacts(
        output_dir=args.output_dir,
        name="demand_forecasting",
        algorithm=algorithm,
        inputs=[
            "product_id",
            "day_of_year",
            "seasonality_index",
            "promotion_flag",
            "lagged_sales",
        ],
        outputs=["forecasted_demand"],
        model=model,
        metrics=metrics,
    )

    with open(os.path.join(args.output_dir, "model_paths.json"), "w", encoding="utf-8") as f:
        json.dump({"model_path": model_path, "model_format": "json"}, f, indent=2)


if __name__ == "__main__":
    main()
