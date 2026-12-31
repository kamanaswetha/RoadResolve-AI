"""Sparrow ONNX CPU road-damage detection service."""

from dataclasses import dataclass
from io import BytesIO
import json
import threading
import time
from typing import Optional

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageOps

from app.core.config import settings
from app.schemas.detection import (
    BoundingBox,
    DetectionAnalyzeResponse,
    DetectionItem,
    DetectionStatusResponse,
)
from app.schemas.report import DamageType

MODEL_NAME = "sparrow-rdd2022"
DEFAULT_CLASSES = ["D00", "D10", "D20", "D40"]

SPARROW_CLASS_MAP: dict[str, tuple[str, DamageType]] = {
    "D00": ("Longitudinal Crack", DamageType.CRACK),
    "D10": ("Transverse Crack", DamageType.CRACK),
    "D20": ("Alligator Crack", DamageType.CRACK),
    "D40": ("Pothole", DamageType.POTHOLE),
}


class ModelUnavailableError(RuntimeError):
    """Raised when the ONNX detection model cannot be loaded or executed."""


@dataclass
class _SparrowSession:
    session: ort.InferenceSession
    input_name: str
    in_h: int
    in_w: int
    class_names: list[str]


_session_lock = threading.Lock()
_cached_session: Optional[_SparrowSession] = None


def reset_detection_session() -> None:
    """Clear the cached ONNX session (intended for isolated unit tests)."""
    global _cached_session
    with _session_lock:
        _cached_session = None


def _get_or_load_session() -> _SparrowSession:
    """Lazily initialize and return the singleton CPU ONNX Runtime session."""
    global _cached_session
    with _session_lock:
        if _cached_session is not None:
            return _cached_session

        model_path = settings.SPARROW_MODEL_PATH
        if not model_path.is_file():
            raise ModelUnavailableError(
                "AI detection model is unavailable on this server."
            )

        options = ort.SessionOptions()
        options.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
        options.log_severity_level = 3

        try:
            session = ort.InferenceSession(
                str(model_path),
                sess_options=options,
                providers=["CPUExecutionProvider"],
            )
            input_spec = session.get_inputs()[0]
            in_shape = input_spec.shape
            in_h = (
                int(in_shape[2])
                if len(in_shape) == 4 and isinstance(in_shape[2], int)
                else 640
            )
            in_w = (
                int(in_shape[3])
                if len(in_shape) == 4 and isinstance(in_shape[3], int)
                else in_h
            )
            meta = session.get_modelmeta().custom_metadata_map or {}
            names_raw = meta.get("class_names")
            class_names = (
                json.loads(names_raw) if names_raw else list(DEFAULT_CLASSES)
            )
            _cached_session = _SparrowSession(
                session=session,
                input_name=input_spec.name,
                in_h=in_h,
                in_w=in_w,
                class_names=class_names,
            )
        except Exception as exc:
            raise ModelUnavailableError(
                "AI detection model failed to load on this server."
            ) from exc

        return _cached_session


def get_detection_status() -> DetectionStatusResponse:
    """Return the current readiness state of the Sparrow ONNX detection service."""
    try:
        loaded = _get_or_load_session()
        return DetectionStatusResponse(
            status="ready",
            model_loaded=True,
            model_name=MODEL_NAME,
            classes=list(loaded.class_names),
            message="Sparrow ONNX road-damage detection model is loaded on CPU.",
        )
    except ModelUnavailableError as exc:
        return DetectionStatusResponse(
            status="unavailable",
            model_loaded=False,
            model_name=MODEL_NAME,
            classes=list(DEFAULT_CLASSES),
            message=str(exc),
        )


def _load_rgb_image(image_bytes: bytes) -> Image.Image:
    """Decode image bytes, apply EXIF orientation, and convert to RGB."""
    with Image.open(BytesIO(image_bytes)) as opened:
        raw_im = opened.copy()
    try:
        raw_im = ImageOps.exif_transpose(raw_im)
    except Exception:
        pass
    return raw_im.convert("RGB")


def _prepare_tensor(
    rgb: Image.Image,
    in_h: int,
    in_w: int,
    scale_factor: float = 1.0,
) -> tuple[np.ndarray, int, int, int, int, int, int]:
    """Letterbox an RGB image onto a 114-padded NCHW float32 tensor."""
    orig_w, orig_h = rgb.size

    scale = min(in_w / max(1.0, orig_w), in_h / max(1.0, orig_h)) * scale_factor
    nw, nh = max(1, round(orig_w * scale)), max(1, round(orig_h * scale))
    left, top = (in_w - nw) // 2, (in_h - nh) // 2

    canvas = np.full((in_h, in_w, 3), 114, dtype=np.uint8)
    resized = (
        rgb
        if (nw, nh) == (orig_w, orig_h)
        else rgb.resize((nw, nh), Image.Resampling.BILINEAR)
    )
    canvas[top : top + nh, left : left + nw] = np.asarray(resized, dtype=np.uint8)
    tensor = np.ascontiguousarray(canvas.transpose(2, 0, 1)[None], dtype=np.float32) * (
        1.0 / 255.0
    )
    return tensor, orig_w, orig_h, nw, nh, left, top


def _preprocess_image(
    image_bytes: bytes,
    in_h: int,
    in_w: int,
    scale_factor: float = 1.0,
) -> tuple[np.ndarray, int, int, int, int, int, int]:
    """Apply Sparrow EXIF transpose, RGB conversion, and 640x640 letterbox."""
    rgb = _load_rgb_image(image_bytes)
    return _prepare_tensor(rgb, in_h, in_w, scale_factor=scale_factor)


def _postprocess_detections(
    raw_output: np.ndarray,
    class_names: list[str],
    orig_w: int,
    orig_h: int,
    nw: int,
    nh: int,
    left: int,
    top: int,
    conf_thres: float,
    iou_thres: float,
    max_det: int,
) -> list[DetectionItem]:
    """Run Sparrow class-aware NMS, weighted box blending, and native rescaling."""
    dets = raw_output[0]
    if dets.ndim != 2 or dets.shape[1] < 6:
        return []

    keep_c = (dets[:, 4] >= min(conf_thres, 0.05)) & np.isfinite(dets).all(axis=1)
    keep_c &= np.maximum(dets[:, 0], left) < np.minimum(dets[:, 2], left + nw)
    keep_c &= np.maximum(dets[:, 1], top) < np.minimum(dets[:, 3], top + nh)
    if not np.any(keep_c & (dets[:, 4] >= conf_thres)):
        return []

    cb = dets[keep_c, :4]
    cs = dets[keep_c, 4]
    cc = np.rint(dets[keep_c, 5]).astype(np.int64)

    order = np.argsort(-cs, kind="stable")
    if conf_thres > 0.01 and len(order) > 1:
        _, first = np.unique(cb[order], axis=0, return_index=True)
        order = order[np.sort(first)]
    cb, cs, cc = cb[order], cs[order], cc[order]

    areas = np.maximum(0.0, cb[:, 2] - cb[:, 0]) * np.maximum(0.0, cb[:, 3] - cb[:, 1])
    sup = np.zeros(len(cb), dtype=bool)
    keep: list[int] = []
    cap = max(1, int(max_det))
    n_cb = len(cb)

    for i in range(n_cb):
        if sup[i]:
            continue
        if cs[i] >= conf_thres:
            keep.append(i)
            if len(keep) >= cap:
                break
        if i + 1 < n_cb:
            rel_same = (~sup[i + 1 :]) & (cc[i + 1 :] == cc[i])
            if np.any(rel_same):
                ri = np.flatnonzero(rel_same) + (i + 1)
                inter = np.maximum(
                    0.0,
                    np.minimum(cb[i, 2], cb[ri, 2]) - np.maximum(cb[i, 0], cb[ri, 0]),
                ) * np.maximum(
                    0.0,
                    np.minimum(cb[i, 3], cb[ri, 3]) - np.maximum(cb[i, 1], cb[ri, 1]),
                )
                iou = inter / np.maximum(1e-6, areas[i] + areas[ri] - inter)
                sup[ri[iou > iou_thres]] = True

    if not keep:
        return []

    idx = np.asarray(keep, dtype=np.int64)
    kb, ks, kc = cb[idx].copy(), cs[idx].copy(), cc[idx].copy()

    if len(cb) > 1:
        same_c = kc[:, None] == cc[None, :]
        ix1 = np.maximum(kb[:, None, 0], cb[None, :, 0])
        iy1 = np.maximum(kb[:, None, 1], cb[None, :, 1])
        ix2 = np.minimum(kb[:, None, 2], cb[None, :, 2])
        iy2 = np.minimum(kb[:, None, 3], cb[None, :, 3])
        inter_v = np.maximum(0.0, ix2 - ix1) * np.maximum(0.0, iy2 - iy1)
        ious_v = inter_v / np.maximum(
            1e-6, areas[idx][:, None] + areas[None, :] - inter_v
        )
        rel_cs = cs[None, :] / np.maximum(1e-12, ks[:, None])
        bw = np.where(same_c & (ious_v >= 0.65), (rel_cs**4) * (ious_v**4), 0.0)
        bw_sum = bw.sum(axis=1, keepdims=True)
        kb = np.where(bw_sum > 0.0, (bw @ cb) / np.maximum(1e-9, bw_sum), kb).astype(
            np.float32
        )

    sx = nw / max(1.0, orig_w)
    sy = nh / max(1.0, orig_h)
    nat = np.stack(
        [
            np.clip((kb[:, 0] - left) / sx, 0, orig_w),
            np.clip((kb[:, 1] - top) / sy, 0, orig_h),
            np.clip((kb[:, 2] - left) / sx, 0, orig_w),
            np.clip((kb[:, 3] - top) / sy, 0, orig_h),
        ],
        axis=-1,
    ).astype(np.float32)

    items: list[DetectionItem] = []
    for box, score, cid in zip(nat, ks, kc):
        code = (
            class_names[int(cid)]
            if 0 <= int(cid) < len(class_names)
            else f"class_{int(cid)}"
        )
        if code not in SPARROW_CLASS_MAP:
            continue
        label, mapped_type = SPARROW_CLASS_MAP[code]
        clamped_score = min(1.0, max(0.0, float(score)))
        items.append(
            DetectionItem(
                class_code=code,
                class_label=label,
                mapped_damage_type=mapped_type,
                confidence=round(clamped_score, 4),
                bbox=BoundingBox(
                    x1=round(float(box[0]), 2),
                    y1=round(float(box[1]), 2),
                    x2=round(float(box[2]), 2),
                    y2=round(float(box[3]), 2),
                ),
            )
        )

    items.sort(key=lambda item: item.confidence, reverse=True)
    return items


def _run_inference_pass(
    loaded: _SparrowSession,
    rgb: Image.Image,
    *,
    scale_factor: float,
    conf_thres: float,
) -> list[DetectionItem]:
    """Run a single ONNX Runtime pass and postprocess detections to original coords."""
    tensor, orig_w, orig_h, nw, nh, left, top = _prepare_tensor(
        rgb, loaded.in_h, loaded.in_w, scale_factor=scale_factor
    )
    try:
        outs = loaded.session.run(None, {loaded.input_name: tensor})
    except Exception as exc:
        raise ModelUnavailableError("AI detection inference failed.") from exc

    return _postprocess_detections(
        raw_output=outs[0],
        class_names=loaded.class_names,
        orig_w=orig_w,
        orig_h=orig_h,
        nw=nw,
        nh=nh,
        left=left,
        top=top,
        conf_thres=conf_thres,
        iou_thres=settings.DETECTION_IOU_THRESHOLD,
        max_det=settings.DETECTION_MAX_DET,
    )


def analyze_road_image_bytes(image_bytes: bytes) -> DetectionAnalyzeResponse:
    """Run Sparrow ONNX CPU inference with controlled zoomed-out D40 fallback."""
    loaded = _get_or_load_session()
    rgb = _load_rgb_image(image_bytes)
    orig_w, orig_h = rgb.size

    t0 = time.perf_counter()
    detections = _run_inference_pass(
        loaded,
        rgb,
        scale_factor=1.0,
        conf_thres=settings.DETECTION_CONFIDENCE_THRESHOLD,
    )

    if not detections and settings.DETECTION_ENABLE_FALLBACK:
        fallback_min_conf = max(
            settings.DETECTION_CONFIDENCE_THRESHOLD,
            settings.DETECTION_FALLBACK_MIN_CONFIDENCE,
        )
        fallback_items = _run_inference_pass(
            loaded,
            rgb,
            scale_factor=settings.DETECTION_FALLBACK_SCALE,
            conf_thres=fallback_min_conf,
        )
        detections = [
            item
            for item in fallback_items
            if item.class_code == "D40"
            and item.confidence >= fallback_min_conf
            and item.bbox.x2 > item.bbox.x1
            and item.bbox.y2 > item.bbox.y1
        ]

    infer_ms = (time.perf_counter() - t0) * 1000.0

    damage_detected = len(detections) > 0
    suggested_type = detections[0].mapped_damage_type if damage_detected else None
    message = (
        f"Detected {len(detections)} road damage region(s)."
        if damage_detected
        else "No road damage detected above confidence threshold."
    )

    return DetectionAnalyzeResponse(
        success=True,
        damage_detected=damage_detected,
        suggested_damage_type=suggested_type,
        detections=detections,
        image_width=orig_w,
        image_height=orig_h,
        inference_time_ms=round(infer_ms, 2),
        message=message,
    )
