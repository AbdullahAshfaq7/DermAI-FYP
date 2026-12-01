#!/usr/bin/env bash
# Downloads the free skin models into backend/models (MIT, huggingface.co/mufasabrownie/glowlytics-skin-models).
# acne_detector.onnx is used as published; skin_signals.onnx is rebuilt from its PyTorch weights (see
# scripts/export_skin_signals.py). torch and timm are only pulled into a temporary env for that one step.
set -euo pipefail
cd "$(dirname "$0")/.."
REPO=https://huggingface.co/mufasabrownie/glowlytics-skin-models/resolve/main
mkdir -p models
[ -f models/acne_detector.onnx ] || curl -fSL -o models/acne_detector.onnx "$REPO/acne_detector.onnx"
if [ ! -f models/skin_signals.onnx ]; then
  tmp=$(mktemp -d)
  trap 'rm -rf "$tmp"' EXIT
  curl -fSL -o "$tmp/skin_signals_best.pt" "$REPO/skin_signals_best.pt"
  cp scripts/export_skin_signals.py "$tmp/"
  (cd "$tmp" && uv run --no-project --with torch --with timm --with onnx python -I export_skin_signals.py skin_signals_best.pt "$OLDPWD/models/skin_signals.onnx")
fi
if [ ! -f models/skin_type.onnx ]; then
  # Skin type (dry/normal/oily): dima806/skin_types_image_detection, Apache-2.0, pinned revision, safetensors only.
  ST=https://huggingface.co/dima806/skin_types_image_detection/resolve/5aace4f4df0ba3265a07fbddab12a4ad38e0f6a6
  tmp2=$(mktemp -d)
  trap 'rm -rf "$tmp2"' EXIT
  mkdir -p "$tmp2/vit"
  for f in config.json preprocessor_config.json model.safetensors; do curl -fSL -o "$tmp2/vit/$f" "$ST/$f"; done
  cp scripts/export_skin_type.py "$tmp2/"
  (cd "$tmp2" && uv run --no-project --with torch --with transformers --with onnx --with onnxruntime --with pillow python -I export_skin_type.py vit "$OLDPWD/models/skin_type.onnx" "$OLDPWD/tests/fixtures/face.jpg")
fi
ls -la models
