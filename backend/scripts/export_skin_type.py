"""Builds skin_type.onnx from dima806/skin_types_image_detection (Apache-2.0, ViT-base, labels dry/normal/oily).

The weights are loaded from safetensors only (no pickle), exported to ONNX, then shrunk with dynamic int8
quantization (about 343 MB to about 90 MB). Prints the largest difference between the PyTorch and int8 outputs on a
test image so a bad export shows up straight away. Run by scripts/fetch_models.sh in a throwaway env with torch,
transformers, onnx and onnxruntime.

Usage: python export_skin_type.py <hf_dir with config.json + model.safetensors> out.onnx [test.jpg]
"""

import sys
import tempfile
from pathlib import Path

import numpy as np
import onnxruntime as ort
import torch
from onnxruntime.quantization import QuantType, quantize_dynamic
from PIL import Image
from transformers import ViTForImageClassification


class Probs(torch.nn.Module):
    """Returns softmax probabilities so the server needs no post-processing."""

    def __init__(self, m):
        super().__init__()
        self.m = m

    def forward(self, x):
        return torch.softmax(self.m(pixel_values=x).logits, dim=-1)


def prep(path: str) -> np.ndarray:
    im = Image.open(path).convert("RGB").resize((224, 224), Image.BILINEAR)
    return ((np.asarray(im, np.float32) / 255 - 0.5) / 0.5).transpose(2, 0, 1)[None]


if __name__ == "__main__":
    src, out = sys.argv[1:3]
    test = sys.argv[3] if len(sys.argv) > 3 else None
    m = ViTForImageClassification.from_pretrained(src, use_safetensors=True).eval()
    assert m.config.id2label == {0: "dry", 1: "normal", 2: "oily"}, m.config.id2label
    net = Probs(m).eval()
    with tempfile.TemporaryDirectory() as tmp:
        fp32 = str(Path(tmp) / "fp32.onnx")
        torch.onnx.export(net, torch.randn(1, 3, 224, 224), fp32, input_names=["image"], output_names=["probs"], opset_version=17, dynamo=False)
        quantize_dynamic(fp32, out, weight_type=QuantType.QInt8)
    print("wrote", out, f"{Path(out).stat().st_size / 1e6:.0f} MB")
    if test:
        x = prep(test)
        with torch.no_grad():
            ref = net(torch.from_numpy(x)).numpy()[0]
        q = ort.InferenceSession(out, providers=["CPUExecutionProvider"]).run(None, {"image": x})[0][0]
        print("torch", ref.round(3), "int8", q.round(3), "max diff", float(np.abs(ref - q).max()))
