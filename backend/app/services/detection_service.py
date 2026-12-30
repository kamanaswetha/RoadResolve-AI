"""Placeholder AI detection service for road damage analysis.

This module will host the computer-vision model loading and inference
pipeline in a later stage. No fake predictions are generated here.
"""


def get_detection_status() -> dict[str, object]:
    """Return the current readiness state of the AI detection service."""
    return {
        "status": "placeholder",
        "model_loaded": False,
        "message": "AI detection service is a placeholder. Model integration is pending.",
    }


def analyze_road_image(filename: str) -> dict[str, object]:
    """Placeholder entry point for analyzing an uploaded road image."""
    raise NotImplementedError(
        f"AI detection model is not integrated yet; cannot analyze '{filename}'."
    )
