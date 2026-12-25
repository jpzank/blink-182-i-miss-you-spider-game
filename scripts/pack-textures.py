"""Shrink the images inside a GLB: opaque PNGs become JPEGs, geometry stays as it is.

    python3 scripts/pack-textures.py dist/models/musicians-v6.glb [more.glb ...]

Run it after a Blender export (needs Pillow). Images with real transparency, tiny
images and anything a JPEG would not make at least a third smaller are left alone.
"""
import io
import json
import struct
import sys

from PIL import Image


def pack(path):
    data = open(path, 'rb').read()
    magic, version, _ = struct.unpack('<4sII', data[:12])
    assert magic == b'glTF' and version == 2, path
    size = struct.unpack('<I', data[12:16])[0]
    model, start = json.loads(data[20:20 + size]), 20 + size + 8
    views = model['bufferViews']
    blobs = [data[start + v.get('byteOffset', 0):][:v['byteLength']] for v in views]
    for item in model.get('images', []):
        k = item.get('bufferView')
        if k is None or item['mimeType'] != 'image/png' or len(blobs[k]) < 60_000:
            continue
        image = Image.open(io.BytesIO(blobs[k]))
        if image.convert('RGBA').getchannel('A').getextrema()[0] < 255:
            continue
        out = io.BytesIO()
        image.convert('RGB').save(out, 'JPEG', quality=92, subsampling=0, optimize=True)
        if out.tell() > len(blobs[k]) * .67:
            continue
        print(f"  {item.get('name')}: {len(blobs[k]) // 1000} KB -> {out.tell() // 1000} KB")
        blobs[k], item['mimeType'] = out.getvalue(), 'image/jpeg'
    body = bytearray()
    for view, blob in zip(views, blobs):
        body += b'\0' * (-len(body) % 4)
        view['byteOffset'], view['byteLength'] = len(body), len(blob)
        body += blob
    body += b'\0' * (-len(body) % 4)
    model['buffers'][0]['byteLength'] = len(body)
    text = json.dumps(model, separators=(',', ':'), ensure_ascii=False).encode()
    text += b' ' * (-len(text) % 4)
    total = 12 + 8 + len(text) + 8 + len(body)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, total) + struct.pack('<I4s', len(text), b'JSON') + text + struct.pack('<I4s', len(body), b'BIN\0') + body)
    print(f'{path}: {len(data) / 1e6:.2f} MB -> {total / 1e6:.2f} MB')


for name in sys.argv[1:]:
    pack(name)
