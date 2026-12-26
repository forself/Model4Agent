"""Model4Agent MIT. Development-only audit for the browser's BiRefNet graph edits.

Run with Python, ONNX 1.24 and numpy. Takes two local paths: the official
Model4Agent 512 ONNX and convert-tiles.mjs. No GPU, network or file writes.
"""
import base64
import hashlib
import json
from pathlib import Path
import sys

import numpy as np
import onnx
from onnx import helper as h
from onnx.reference import ReferenceEvaluator


def length(n):
    return bytes([n]) if n < 128 else bytes([128 | (n & 127)]) + length(n >> 7)


def replacements(nodes):
    """Generate the six replacement subgraphs and identify dead shape constants."""
    changes = {}
    for start, end, n in [(5837, 6894, 32), (6899, 7172, 16), (7176, 7249, 8), (7253, 7274, 4)]:
        side = 512 // n
        prefix = f"tiles{n}"
        def op(kind, sources, label, **attrs):
            return h.make_node(kind, sources, [prefix+label], name=prefix+label, **attrs)
        def shape(label, dims):
            val = onnx.numpy_helper.from_array(np.array(dims, np.int64))
            return op("Constant", [], label, value=val)

        assert nodes[start].op_type == "Split" and nodes[end].op_type == "Concat"
        changes[start] = [
            shape("a", [3, n, side, n, side]),
            op("Reshape", [nodes[start].input[0], prefix+"a"], "b"),
            op("Transpose", [prefix+"b"], "c", perm=[3, 1, 0, 2, 4]),
            shape("d", [1, 3*n*n, side, side]),
            h.make_node("Reshape", [prefix+"c", prefix+"d"], nodes[end].output, name=prefix+"e")
        ]
        for i in range(start + 1, end + 1):
            changes[i] = []

    for i in (9717, 9984):
        old = nodes[i]
        assert old.op_type == "Concat" and len(old.input) in (8, 16)
        partial = []
        for start in range(0, len(old.input), 4):
            name = old.name + str(start)
            partial.append(h.make_node("Concat", old.input[start:start+4], [name], axis=2, name=name))
        sources = [node.output[0] for node in partial]
        changes[i] = partial + [h.make_node("Concat", sources, old.output, axis=2, name=old.name)]

    keep = {"output_image"}
    for i in reversed(range(len(nodes))):
        for node in reversed(changes.get(i, [nodes[i]])):
            if keep.isdisjoint(node.output):
                assert i not in changes and node.op_type == "Constant"
                changes[i] = []
            else:
                keep.update(node.input)
    return changes


def encode(changes):
    """Reproduce the browser's literal NodeProto payload from the reference graph."""
    ranges = []
    for index in sorted(changes):
        if not ranges or ranges[-1][1] != index:
            ranges.append([index, index, bytearray()])
        ranges[-1][1] += 1
        for node in changes[index]:
            data = node.SerializeToString()
            ranges[-1][2].extend(b"\x0a" + length(len(data)) + data)
    return [[a, b, base64.b64encode(data).decode()] for a, b, data in ranges]


def run_subgraph(nodes, model, inputs, target, element_type):
    lookup = {key: n for n in nodes for key in n.output}
    seen = set()
    selected = []
    def visit(key):
        if key in inputs or lookup[key].name in seen:
            return
        node = lookup[key]
        seen.add(node.name)
        for value in node.input:
            visit(value)
        selected.append(node)
    visit(target)
    sources = [h.make_tensor_value_info(k, element_type, list(v.shape)) for k, v in inputs.items()]
    outputs = [h.make_tensor_value_info(target, element_type, None)]
    graph = h.make_graph(selected, "test", sources, outputs)
    test = h.make_model(graph, opset_imports=model.opset_import, ir_version=model.ir_version)
    return ReferenceEvaluator(test).run(None, inputs)[0]


def check(model, script, dtype, elem_type):
    nodes = model.graph.node
    changes = replacements(nodes)
    assert encode(changes) == json.loads(script.split("const ranges = ", 1)[1].split(";", 1)[0])
    updated = [n for i, old in enumerate(nodes) for n in changes.get(i, [old])]
    rng = np.random.default_rng(241226)
    for index in (6894, 7172, 7249, 7274, 9717, 9984):
        node = nodes[index]
        if index < 9717:
            inputs = {"/decoder/Gather_output_0": rng.normal(size=(3, 512, 512)).astype(dtype)}
        else:
            inputs = {k: rng.normal(size=(1, 16, j+1, 8)).astype(dtype) for j, k in enumerate(node.input)}
        left = run_subgraph(nodes, model, inputs, node.output[0], elem_type)
        right = run_subgraph(updated, model, inputs, node.output[0], elem_type)
        assert left.shape == right.shape and left.dtype == right.dtype == dtype
        assert left.tobytes() == right.tobytes()
        print(node.name, left.dtype, left.shape, "byte exact")
    del nodes[:]
    nodes.extend(updated)
    onnx.checker.check_model(model)
    print("Expected serialized SHA-256", hashlib.sha256(model.SerializeToString()).hexdigest())


def promote(tensor):
    if tensor.data_type == 10:
        tensor.raw_data = np.frombuffer(tensor.raw_data, dtype="<f2").astype("<f4").tobytes()
        tensor.data_type = 1


if __name__ == "__main__":
    path, script = map(Path, sys.argv[1:])
    data = path.read_bytes()
    assert hashlib.sha256(data).hexdigest() == "40812198f12949a9e54e8d484dcbb684942905879ed2bd0f06d0d4ccfb86a35b"
    code = script.read_text(encoding="utf8")
    check(onnx.load_from_string(data), code, np.float16, 10)
    model = onnx.load_from_string(data)
    for item in model.graph.initializer:
        promote(item)
    for node in model.graph.node:
        for attr in node.attribute:
            if node.op_type == "Cast" and attr.name == "to" and attr.i == 10:
                attr.i = 1
            if attr.HasField("t"):
                promote(attr.t)
    check(model, code, np.float32, 1)
