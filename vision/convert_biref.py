"""Model4Agent (MIT) · Rebuild the 512×512 low-memory BiRefNet Lite graph.

Source: onnx-community/BiRefNet_lite-ONNX, revision
de15b22ba131738a16dff04aab8bdf8dc32e3ac1, onnx/model_fp16.onnx.
Requires Python 3.12, numpy 2.5.5, onnx 1.24.0 for tested reproduction.
No model code is imported or executed. No network requests.
"""

import argparse
import hashlib
import pathlib

import numpy as np
import onnx as o
from onnx import helper as h
from onnx import numpy_helper as nh

arg = argparse.ArgumentParser(description=__doc__)
arg.add_argument("input", type=pathlib.Path)
arg.add_argument("output", type=pathlib.Path)
args = arg.parse_args()
size = 512
source_sha = "d39b897ceb16ae654c1731f3dba0cf9b368d9cae74b5a57459b455cc8bfec402"
target_sha = "40812198f12949a9e54e8d484dcbb684942905879ed2bd0f06d0d4ccfb86a35b"
raw = args.input.read_bytes()
if hashlib.sha256(raw).hexdigest() != source_sha:
    raise ValueError("This transform only supports the pinned fp16 graph")
m = o.load_from_string(raw)
del raw
g = m.graph
nodes = list(g.node)
vals = {x.name: nh.to_array(x) for x in g.initializer}
vals.update(
    {
        x.output[0]: nh.to_array(a.t)
        for x in nodes
        if x.op_type == "Constant"
        for a in x.attribute
        if a.name == "value"
    }
)
# The graph lowers each modulated deformable convolution into four GatherND
# branches, a bilinear weighted sum, modulation and a strided convolution.
# Preserve the learned offset, mask and kernels. Replace the four copies with
# a bilinear GridSample on the full source and split only the output rows.
refs = {y: x for x in nodes for y in x.output}


def attr(node):
    return {a.name: h.get_attribute_value(a) for a in node.attribute}


fp32 = o.TensorProto.FLOAT
fp16 = o.TensorProto.FLOAT16
packed = []
extra = []
cnt = 0
prefix = ""


def c(s, v):
    name = prefix + s
    extra.append(nh.from_array(np.asarray(v), name))
    return name


def op(s, kind, inputs, out=None, **kwargs):
    name = prefix + s
    packed.append(h.make_node(kind, inputs, [out or name], name=name, **kwargs))
    return out or name


def reshape(s, x, dims):
    return op(s, "Reshape", [x, c(s + "shape", dims)])


for i, n in enumerate(nodes):
    if not n.name.endswith("atrous_conv/Conv"):
        packed.append(n)
        continue
    cnt += 1
    assert (
        n.op_type == "Conv"
        and nodes[i - 69].name.endswith("offset_conv/Conv")
        and nodes[i - 66].op_type == "Mul"
        and nodes[i - 64].op_type == "Add"
    )
    w = vals[n.input[1]]
    Out, C, K, _ = w.shape
    xy = vals[nodes[i - 64].input[0]]
    H = xy.shape[-1]
    A = K * K
    assert xy.shape == (1, 1, A, 2, H, H) and w.shape == (Out, C, K, K)
    yx0 = np.indices([H, H], dtype=np.float16)[None]
    yx1 = np.indices([K, K], dtype=np.float16).reshape(2, A).T.reshape(A, 2, 1, 1)
    assert np.array_equal(yx0 + yx1 + int(K == 1), xy.reshape(A, 2, H, H))
    source = nodes[i - 69].input[0]
    offset = nodes[i - 69].output[0]
    mask = nodes[i - 66].output[0]
    H = H * size // 1024
    yx0 = np.indices([H, H], dtype=np.float16)[None]
    prefix = "dc" + str(cnt) + "/"

    x = reshape("offset", offset, [1, A, 2, H, H])
    x = op("base", "Add", [x, c("grid", yx0)])
    x = op("shift", "Add", [x, c("kernel", yx1)])
    # align_corners=0 normalizes x as 2*(x+0.5-pad)/H-1.
    x = op("scale", "Mul", [x, c("ratio", np.float16(2 / H))])
    x = op("bias", "Add", [x, c("biasval", np.float16(-1 + (1 - K + 1) / H))])
    x = op("reverse", "Gather", [x, c("xyidx", [1, 0])], axis=2)
    x = op("perm", "Transpose", [x], perm=[0, 1, 3, 4, 2])
    width = 8 if H >= 64 and A == 49 else (32 if H >= 128 and A == 9 else H)
    # The output channels now use a flattened channel/kernel axis.
    weight = c("kernel1x1", w.reshape(Out, C * A, 1, 1))
    chunks = []
    for t in range(0, H, width):
        tail = str(t)

        def cut(key, src, t=t, tail=tail, width=width, H=H):
            return (
                op(
                    key + tail,
                    "Slice",
                    [
                        src,
                        c(key + tail + "a", [t]),
                        c(key + tail + "b", [t + width]),
                        c(key + tail + "dim", [2]),
                    ],
                )
                if width < H
                else src
            )

        grid = reshape("grid" + tail, cut("coords", x), [1, A * width, H, 2])
        modulation = reshape("mask" + tail, cut("mod", mask), [1, 1, A * width, H])
        col = op(
            "sample" + tail,
            "GridSample",
            [source, grid],
            mode="bilinear",
            align_corners=0,
            padding_mode="zeros",
        )
        col = op("apply" + tail, "Mul", [col, modulation])
        col = reshape("fold" + tail, col, [1, C * A, width, H])
        chunks.append(
            op(
                "conv" + tail,
                "Conv",
                [col, weight],
                kernel_shape=[1, 1],
                out=n.output[0] if width == H else None,
            )
        )
    if width < H:
        op("merge", "Concat", chunks, axis=2, out=n.output[0])
assert cnt == 20
# Rebuild the two Swin branches' shifted 7x7 windows for this resolution.
# Spatial constants depend on the pinned export. Feature widths stay fixed.
for v in [g.input[0], g.output[0]]:
    for i in [2, 3]:
        v.type.tensor_type.shape.dim[i].dim_value = size


def scale(x):
    return x * size // 1024


masknames = sorted(
    {
        n.input[1]
        for n in nodes
        if n.op_type == "Add" and "attn" in n.name and "Add_1" in n.name
    }
)
assert len(masknames) == 8
for name in masknames:
    depth = int(name.split("layers.")[1][0]) + int("attn_1/" in name)
    w = (scale(256 >> depth) + 6) // 7
    d = w * 7
    yr = np.zeros(d, dtype=np.int8)
    yr[-7:-3] = 1
    yr[-3:] = 2
    windows = (
        (yr[:, None] * 3 + yr[None, :])
        .reshape(w, 7, w, 7)
        .transpose(0, 2, 1, 3)
        .reshape(w * w, 49)
    )
    mask = np.where(windows[:, :, None] != windows[:, None, :], -100, 0).astype(
        np.float16
    )
    extra.append(nh.from_array(mask[None, :, None, :, :], name))
packed = [n for n in packed if set(n.output).isdisjoint(masknames)]
for n in packed:
    if n.op_type != "Constant" or n.output[0] not in vals:
        continue
    v = vals[n.output[0]]
    if v.dtype != np.int64 or not v.size:
        continue

    def update(a, v=v, n=n):
        if np.array_equal(v, a):
            return
        n.attribute[0].t.CopyFrom(nh.from_array(np.asarray(a, dtype=np.int64)))

    if n.name.startswith("/bb"):
        if (
            "/attn" in n.name
            and v.size == 1
            and int(v.item()) in [1369, 361, 100, 25, 9]
        ):
            depth = int(n.name.split("layers.")[1][0]) + int("attn_1/" in n.name)
            update(np.full_like(v, ((scale(256 >> depth) + 6) // 7) ** 2))
        elif v.size == 1 and int(v.item()) in [32, 64, 128, 256]:
            update(scale(v))
        elif v.size == 4 and v[1] in [32, 64, 128, 256] and v[1] == v[2]:
            z = v.copy()
            z[1:3] = scale(v[1:3])
            update(z)
        elif v.size == 4 and v[2] == v[3] == 256:
            z = v.copy()
            z[2:] = scale(v[2:])
            update(z)
        elif v.size == 3 and v[1] in [65536, 16384, 4096, 1024]:
            z = v.copy()
            z[1] = scale(int(v[1] ** 0.5)) ** 2
            update(z)
    elif v.flat[0] in [32, 64, 128, 256, 512, 1024] and np.all(v == v.flat[0]):
        update(scale(v))

# Isolate projection of each branch before addition to avoid enormous concatenations.
old = packed
packed = []
for n in old:
    if n.name.endswith("dec_att/conv1/Conv") and (
        "decoder_block1/" in n.name or "decoder_block2/" in n.name
    ):
        prefix = "project_" + n.name.split("/")[2] + "/"
        branches = refs[n.input[0]]
        weights = vals[n.input[1]]
        assert len(branches.input) == 5 and weights.shape == (64, 1280, 1, 1)
        terms = []
        for j, src in enumerate(branches.input):
            piece = weights[:, j * 256 : j * 256 + 256, :, :]
            terms.append(
                op(
                    "term" + str(j),
                    "Conv",
                    [src, c("weight" + str(j), piece)]
                    + ([n.input[2]] if j == 0 else []),
                    kernel_shape=[1, 1],
                )
            )
        op("sum", "Sum", terms, out=n.output[0])
    elif n.name == "/decoder/conv_out1/conv_out1.0/Conv":
        prefix = "project_out/"
        weights = vals[n.input[1]]
        assert weights.shape == (1, 120, 1, 1)
        assert (
            nodes[16436].name == "/decoder/Resize_7"
            and attr(nodes[16436])["mode"] == b"linear"
        )
        # A 1x1 projection commutes with linear interpolation in real arithmetic.
        # Move the 96-channel projection before the upsample, add the bias once.
        low = op(
            "low",
            "Conv",
            [nodes[16431].output[0], c("low_weight", weights[:, :96])],
            kernel_shape=[1, 1],
        )
        low = op("upcast", "Cast", [low], to=fp32)
        low = op(
            "enlarge",
            "Resize",
            [low, "", "", c("shape", [1, 1, size, size])],
            **attr(nodes[16436]),
        )
        low = op("downcast", "Cast", [low], to=fp16)
        high = op(
            "high",
            "Conv",
            [nodes[16442].output[0], c("high_weight", weights[:, 96:]), n.input[2]],
            kernel_shape=[1, 1],
        )
        op("sum", "Add", [low, high], out=n.output[0])
    else:
        packed.append(n)

keep = {v.name for v in g.output}
survivors = []
for n in reversed(packed):
    if not keep.isdisjoint(n.output):
        survivors.append(n)
        keep.update(n.input)
del g.node[:]
g.node.extend(reversed(survivors))
init = [v for v in [*g.initializer, *extra] if v.name in keep]
del g.initializer[:]
g.initializer.extend(init)
del g.value_info[:]
o.checker.check_model(m)
blob = m.SerializeToString()
digest = hashlib.sha256(blob).hexdigest()
if target_sha != digest:
    raise RuntimeError("Unexpected model hash: " + digest)
with args.output.open("xb") as target:
    target.write(blob)
print(args.output, len(blob), digest)
