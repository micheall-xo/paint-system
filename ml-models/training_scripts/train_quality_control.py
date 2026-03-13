import argparse
import json
import os
from datetime import datetime, timezone

import numpy as np


def get_sklearn_models():
    try:
        from sklearn.ensemble import RandomForestRegressor
        from sklearn.multioutput import MultiOutputRegressor
    except Exception:
        return None, None
    return RandomForestRegressor, MultiOutputRegressor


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


def build_synthetic_data(samples: int = 1500):
    rng = np.random.default_rng(7)
    formulation_id = rng.integers(1, 120, size=samples)
    material_usage = rng.normal(100, 18, size=samples)
    mix_time_seconds = rng.normal(900, 120, size=samples)
    temperature_c = rng.normal(24, 2, size=samples)
    viscosity = rng.normal(50, 8, size=samples)

    X = np.column_stack(
        [formulation_id, material_usage, mix_time_seconds, temperature_c, viscosity]
    )

    quality_score = (
        0.8
        + 0.001 * (material_usage - 100)
        - 0.0008 * np.abs(mix_time_seconds - 900)
        - 0.01 * np.abs(temperature_c - 24)
        - 0.005 * np.abs(viscosity - 50)
    )
    quality_score = np.clip(quality_score, 0.4, 0.98)
    defect_probability = np.clip(1 - quality_score + rng.normal(0, 0.03, size=samples), 0.02, 0.6)

    y = np.column_stack([quality_score, defect_probability])
    return X, y


def train_fallback(X: np.ndarray, y: np.ndarray):
    X_aug = np.column_stack([np.ones(X.shape[0]), X])
    coef, *_ = np.linalg.lstsq(X_aug, y, rcond=None)
    return {"coef": coef.tolist()}


def main():
    parser = argparse.ArgumentParser(description="Train quality control model.")
    parser.add_argument(
        "--output-dir",
        default=os.path.join("ml-models", "models", "quality_control"),
        help="Directory to write model artifacts",
    )
    parser.add_argument("--samples", type=int, default=1500, help="Synthetic samples")
    args = parser.parse_args()

    X, y = build_synthetic_data(args.samples)

    RandomForestRegressor, MultiOutputRegressor = get_sklearn_models()
    if RandomForestRegressor is not None and MultiOutputRegressor is not None:
        base_model = RandomForestRegressor(
            n_estimators=200,
            random_state=7,
        )
        model = MultiOutputRegressor(base_model)
        model.fit(X, y)
        model = {"sklearn": "RandomForestRegressor", "n_estimators": 200, "multi_output": True}
        algorithm = "Random Forest (multi-output)"
    else:
        model = train_fallback(X, y)
        algorithm = "Linear regression baseline"

    metrics = {
        "train_samples": int(X.shape[0]),
        "target_outputs": ["quality_score", "defect_probability"],
    }

    model_path = write_artifacts(
        output_dir=args.output_dir,
        name="quality_control",
        algorithm=algorithm,
        inputs=[
            "formulation_id",
            "material_usage",
            "mix_time_seconds",
            "temperature_c",
            "viscosity",
        ],
        outputs=["quality_score", "defect_probability"],
        model=model,
        metrics=metrics,
    )

    with open(os.path.join(args.output_dir, "model_paths.json"), "w", encoding="utf-8") as f:
        json.dump({"model_path": model_path, "model_format": "json"}, f, indent=2)


if __name__ == "__main__":
    main()
