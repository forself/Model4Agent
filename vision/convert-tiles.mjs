// Model4Agent · MIT. Only for the verified BiRefNet Lite 512 pack, in a dedicated
// worker. Expand FP16 values in memory for WebGPU devices without shader-f16.
// Do not change the original ONNX buffer used by the CPU fallback.
const sourceHash = '40812198f12949a9e54e8d484dcbb684942905879ed2bd0f06d0d4ccfb86a35b';
const sourceSize = 94203011;

// Half-open NodeProto index ranges of the verified ONNX graph. Replace the
// wide decoder splits and concatenations with equivalent reshapes/transposes
// [C, n, h, n, w] -> [n, n, C, h, w] -> [1, n*n*C, h, w] and remove dead
// shape constants. Group two other concatenations by four. Encoded data
// contains only generated NodeProtos and shapes, no learned weights.
const ranges = [[3000, 4057, ""],
  [4082, 4355, ""],
  [4379, 4452, ""],
  [4476, 4497, ""],
  [5837, 6895, "CloSCHRpbGVzMzJhGgh0aWxlczMyYSIIQ29uc3RhbnQqOgoFdmFsdWUqLggFEAdKKAMAAAAAAAAAIAAAAAAAAAAQAAAAAAAAACAAAAAAAAAAEAAAAAAAAACgAQQKQQoYL2RlY29kZXIvR2F0aGVyX291dHB1dF8wCgh0aWxlczMyYRIIdGlsZXMzMmIaCHRpbGVzMzJiIgdSZXNoYXBlCj4KCHRpbGVzMzJiEgh0aWxlczMyYxoIdGlsZXMzMmMiCVRyYW5zcG9zZSoTCgRwZXJtQANAAUAAQAJABKABBwpSEgh0aWxlczMyZBoIdGlsZXMzMmQiCENvbnN0YW50KjIKBXZhbHVlKiYIBBAHSiABAAAAAAAAAAAMAAAAAAAAEAAAAAAAAAAQAAAAAAAAAKABBApBCgh0aWxlczMyYwoIdGlsZXMzMmQSGC9kZWNvZGVyL0NvbmNhdF9vdXRwdXRfMBoIdGlsZXMzMmUiB1Jlc2hhcGU="],
  [6899, 7173, "CloSCHRpbGVzMTZhGgh0aWxlczE2YSIIQ29uc3RhbnQqOgoFdmFsdWUqLggFEAdKKAMAAAAAAAAAEAAAAAAAAAAgAAAAAAAAABAAAAAAAAAAIAAAAAAAAACgAQQKQQoYL2RlY29kZXIvR2F0aGVyX291dHB1dF8wCgh0aWxlczE2YRIIdGlsZXMxNmIaCHRpbGVzMTZiIgdSZXNoYXBlCj4KCHRpbGVzMTZiEgh0aWxlczE2YxoIdGlsZXMxNmMiCVRyYW5zcG9zZSoTCgRwZXJtQANAAUAAQAJABKABBwpSEgh0aWxlczE2ZBoIdGlsZXMxNmQiCENvbnN0YW50KjIKBXZhbHVlKiYIBBAHSiABAAAAAAAAAAADAAAAAAAAIAAAAAAAAAAgAAAAAAAAAKABBApDCgh0aWxlczE2YwoIdGlsZXMxNmQSGi9kZWNvZGVyL0NvbmNhdF83X291dHB1dF8wGgh0aWxlczE2ZSIHUmVzaGFwZQ=="],
  [7176, 7250, "ClgSB3RpbGVzOGEaB3RpbGVzOGEiCENvbnN0YW50KjoKBXZhbHVlKi4IBRAHSigDAAAAAAAAAAgAAAAAAAAAQAAAAAAAAAAIAAAAAAAAAEAAAAAAAAAAoAEECj4KGC9kZWNvZGVyL0dhdGhlcl9vdXRwdXRfMAoHdGlsZXM4YRIHdGlsZXM4YhoHdGlsZXM4YiIHUmVzaGFwZQo7Cgd0aWxlczhiEgd0aWxlczhjGgd0aWxlczhjIglUcmFuc3Bvc2UqEwoEcGVybUADQAFAAEACQASgAQcKUBIHdGlsZXM4ZBoHdGlsZXM4ZCIIQ29uc3RhbnQqMgoFdmFsdWUqJggEEAdKIAEAAAAAAAAAwAAAAAAAAABAAAAAAAAAAEAAAAAAAAAAoAEECkEKB3RpbGVzOGMKB3RpbGVzOGQSGy9kZWNvZGVyL0NvbmNhdF8xNF9vdXRwdXRfMBoHdGlsZXM4ZSIHUmVzaGFwZQ=="],
  [7253, 7275, "ClgSB3RpbGVzNGEaB3RpbGVzNGEiCENvbnN0YW50KjoKBXZhbHVlKi4IBRAHSigDAAAAAAAAAAQAAAAAAAAAgAAAAAAAAAAEAAAAAAAAAIAAAAAAAAAAoAEECj4KGC9kZWNvZGVyL0dhdGhlcl9vdXRwdXRfMAoHdGlsZXM0YRIHdGlsZXM0YhoHdGlsZXM0YiIHUmVzaGFwZQo7Cgd0aWxlczRiEgd0aWxlczRjGgd0aWxlczRjIglUcmFuc3Bvc2UqEwoEcGVybUADQAFAAEACQASgAQcKUBIHdGlsZXM0ZBoHdGlsZXM0ZCIIQ29uc3RhbnQqMgoFdmFsdWUqJggEEAdKIAEAAAAAAAAAMAAAAAAAAACAAAAAAAAAAIAAAAAAAAAAoAEECkEKB3RpbGVzNGMKB3RpbGVzNGQSGy9kZWNvZGVyL0NvbmNhdF8yMV9vdXRwdXRfMBoHdGlsZXM0ZSIHUmVzaGFwZQ=="],
  [9717, 9718, "CmEKCmRjMTYvY29udjAKCmRjMTYvY29udjgKC2RjMTYvY29udjE2CgtkYzE2L2NvbnYyNBILZGMxNi9tZXJnZTAaC2RjMTYvbWVyZ2UwIgZDb25jYXQqCwoEYXhpcxgCoAECCmMKC2RjMTYvY29udjMyCgtkYzE2L2NvbnY0MAoLZGMxNi9jb252NDgKC2RjMTYvY29udjU2EgtkYzE2L21lcmdlNBoLZGMxNi9tZXJnZTQiBkNvbmNhdCoLCgRheGlzGAKgAQIKhQEKC2RjMTYvbWVyZ2UwCgtkYzE2L21lcmdlNBJIL2RlY29kZXIvZGVjb2Rlcl9ibG9jazIvZGVjX2F0dC9hc3BwX2RlZm9ybXMuMi9hdHJvdXNfY29udi9Db252X291dHB1dF8wGgpkYzE2L21lcmdlIgZDb25jYXQqCwoEYXhpcxgCoAEC"],
  [9984, 9985, "CmEKCmRjMjAvY29udjAKCmRjMjAvY29udjgKC2RjMjAvY29udjE2CgtkYzIwL2NvbnYyNBILZGMyMC9tZXJnZTAaC2RjMjAvbWVyZ2UwIgZDb25jYXQqCwoEYXhpcxgCoAECCmMKC2RjMjAvY29udjMyCgtkYzIwL2NvbnY0MAoLZGMyMC9jb252NDgKC2RjMjAvY29udjU2EgtkYzIwL21lcmdlNBoLZGMyMC9tZXJnZTQiBkNvbmNhdCoLCgRheGlzGAKgAQIKYwoLZGMyMC9jb252NjQKC2RjMjAvY29udjcyCgtkYzIwL2NvbnY4MAoLZGMyMC9jb252ODgSC2RjMjAvbWVyZ2U4GgtkYzIwL21lcmdlOCIGQ29uY2F0KgsKBGF4aXMYAqABAgpoCgtkYzIwL2NvbnY5NgoMZGMyMC9jb252MTA0CgxkYzIwL2NvbnYxMTIKDGRjMjAvY29udjEyMBIMZGMyMC9tZXJnZTEyGgxkYzIwL21lcmdlMTIiBkNvbmNhdCoLCgRheGlzGAKgAQIKoAEKC2RjMjAvbWVyZ2UwCgtkYzIwL21lcmdlNAoLZGMyMC9tZXJnZTgKDGRjMjAvbWVyZ2UxMhJIL2RlY29kZXIvZGVjb2Rlcl9ibG9jazEvZGVjX2F0dC9hc3BwX2RlZm9ybXMuMi9hdHJvdXNfY29udi9Db252X291dHB1dF8wGgpkYzIwL21lcmdlIgZDb25jYXQqCwoEYXhpcxgCoAEC"]];

// Protobuf field numbers reachable in this exact ONNX graph. Skip everything
// else byte-for-byte, including integer shapes, initializers and UTF-8 names.
const children = {
  model: {7: 'graph'},
  graph: {1: 'node', 5: 'tensor'},
  node: {5: 'attribute'},
  attribute: {5: 'tensor'}
};

function varint(n) {
  const b = [];
  while (n >= 128) {
    b.push((n & 127) | 128);
    n >>>= 7;
  }
  b.push(n);
  return b;
}

// All finite binary16 numbers are exactly representable as binary32.
// Precompute the lookup table once to avoid branching on every weight.
function halfTable() {
  const table = new Float32Array(65536);
  for (let i = 0; i < 32768; ++i) {
    const e = i >> 10, m = i & 1023;
    const x = e === 31 ? (m ? NaN : Infinity) :
      e === 0 ? m * 2 ** -24 : (1024 + m) * 2 ** (e - 25);
    table[i] = x;
    table[i | 32768] = -x;
  }
  return table;
}

/** @param {Uint8Array} bytes @returns {Promise<Uint8Array>} */
export async function promote(bytes, fp32 = true) {
  const targetSize = fp32 ? 186434301 : 93785946;
  const invalid = () => { throw Error('Unexpected BiRefNet Lite 512 model'); };
  if (!(bytes instanceof Uint8Array) || bytes.byteLength !== sourceSize) invalid();
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  if (Array.from(digest, b => b.toString(16).padStart(2, '0')).join('') !== sourceHash) invalid();

  let tensors = 0, casts = 0, nodeIndex = 0, rangeIndex = 0;
  // Record sparse edits and propagate the encoded sizes up the message tree.
  // This avoids a second 180 MiB model copy while rewriting nested lengths.
  function scan(kind, pos, end) {
    const edits = [];
    let delta = 0, fp16 = false, to = false;
    function read() {
      let n = 0, shift = 0, byte;
      do {
        if (pos >= end || shift > 28) invalid();
        byte = bytes[pos++];
        n |= (byte & 127) << shift;
        shift += 7;
      } while (byte & 128);
      return n;
    }
    while (pos < end) {
      const tag = pos, key = read(), field = key >>> 3, wire = key & 7, start = pos;
      if (wire === 0) {
        while (pos < end && (bytes[pos++] & 128)) {}
        if (pos === start + 1 && bytes[start] === 10) {
          if (kind === 'tensor' && field === 2) { // TensorProto.data_type
            fp16 = true;
            edits.push({start, end: pos, value: [1]});
          } else if (kind === 'attribute' && field === 3 && to) { // Cast.to
            ++casts;
            edits.push({start, end: pos, value: [1]});
          }
        }
      } else if (wire === 2) {
        const size = read(), next = pos + size, child = children[kind]?.[field];
        if (next > end || size < 0) invalid();
        if (child === 'node') {
          const patch = ranges[rangeIndex], index = nodeIndex++;
          if (patch && index >= patch[0]) {
            const value = index === patch[0] ? Uint8Array.from(atob(patch[2]), c => c.charCodeAt(0)) : [];
            edits.push({start: tag, end: next, value});
            delta += value.length - (next - tag);
            if (index + 1 === patch[1]) ++rangeIndex;
            pos = next;
            continue;
          }
        }
        if (child && (fp32 || child === 'graph')) {
          const nested = scan(child, pos, next);
          if (nested.delta) {
            const value = varint(size + nested.delta);
            edits.push({start, end: pos, value});
            delta += nested.delta + value.length - (pos - start);
          }
          if (nested.edits.length) edits.push(...nested.edits);
        } else if (kind === 'attribute' && field === 1) {
          to = size === 2 && bytes[pos] === 116 && bytes[pos + 1] === 111;
        } else if (fp16 && field === 9) { // TensorProto.raw_data
          if (size % 2) invalid();
          const value = varint(size * 2);
          edits.push({start, end: pos, value}, {start: pos, end: next});
          delta += size + value.length - (pos - start);
          ++tensors;
        }
        pos = next;
      } else if (wire === 1) pos += 8;
      else if (wire === 5) pos += 4;
      else invalid();
    }
    if (pos !== end) invalid();
    return {delta, edits};
  }

  const {delta, edits} = scan('model', 0, sourceSize);
  if (fp32 && (tensors !== 670 || casts !== 23)) invalid();
  if (rangeIndex !== ranges.length || sourceSize + delta !== targetSize) invalid();
  const dst = new Uint8Array(targetSize), view = new DataView(dst.buffer), lut = fp32 && halfTable();
  let src = 0, out = 0;
  for (const {start, end, value} of edits) {
    dst.set(bytes.subarray(src, start), out);
    out += start - src;
    if (value) {
      dst.set(value, out);
      out += value.length;
    } else {
      for (let i = start; i < end; i += 2) {
        view.setFloat32(out, lut[bytes[i] | (bytes[i + 1] << 8)], true);
        out += 4;
      }
    }
    src = end;
  }
  if (out + sourceSize - src !== targetSize) invalid();
  dst.set(bytes.subarray(src), out);
  return dst;
}
