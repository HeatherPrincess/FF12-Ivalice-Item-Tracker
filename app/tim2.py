"""TIM2 (PS2 texture) -> PNG, standard library only."""
import struct, zlib


def png(width, height, rows, palette=None, color=6):
    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    out = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, color, 0, 0, 0))
    if palette:
        out += chunk(b"PLTE", b"".join(bytes(c[:3]) for c in palette))
        out += chunk(b"tRNS", bytes(c[3] for c in palette))
    return out + chunk(b"IDAT", zlib.compress(b"".join(b"\0" + r for r in rows), 9)) + chunk(b"IEND", b"")


def decode(data, clut=0, offset=0):
    """Return (w, h, bpp_type, pixel_bytes, palettes). Handles 4/8 bit indexed and 32 bit."""
    assert data[offset:offset + 4] == b"TIM2", data[offset:offset + 4]
    fmt = data[offset + 5]
    p = offset + (0x80 if fmt == 1 else 0x10)
    total, clut_size, img_size, hdr, colors, pfmt, mips, clut_type, img_type, w, h = struct.unpack_from("<IIIHHBBBBHH", data, p)
    img = data[p + hdr:p + hdr + img_size]
    cl = data[p + hdr + img_size:p + hdr + img_size + clut_size]
    pals = []
    bpc = {1: 2, 2: 3, 3: 4}.get(clut_type & 0x3F, 4)
    n = 256 if img_type == 5 else 16
    if clut_size:
        cols = []
        for i in range(clut_size // bpc):
            if bpc == 4:
                r, g, b, a = cl[i * 4:i * 4 + 4]
                cols.append((r, g, b, min(255, a * 2)))
            elif bpc == 2:
                v = cl[i * 2] | cl[i * 2 + 1] << 8
                cols.append(((v & 31) << 3, (v >> 5 & 31) << 3, (v >> 10 & 31) << 3, 255 if v >> 15 else 0))
            else:
                cols.append((*cl[i * 3:i * 3 + 3], 255))
        for s in range(0, len(cols), n):
            pal = cols[s:s + n]
            if n == 256 and not clut_type & 0x80 and len(pal) == 256:  # CSM1 swizzle
                q = list(pal)
                for blk in range(0, 256, 32):
                    q[blk + 8:blk + 16], q[blk + 16:blk + 24] = pal[blk + 16:blk + 24], pal[blk + 8:blk + 16]
                pal = q
            pals.append(pal)
    return w, h, img_type, img, pals, dict(total=total, clut_size=clut_size, img=img_size, hdr=hdr, colors=colors, clut_type=clut_type, img_type=img_type, mips=mips)


def to_png(data, clut=0, offset=0):
    w, h, t, img, pals, info = decode(data, clut, offset)
    if t == 5:
        rows = [img[y * w:y * w + w] for y in range(h)]
        return png(w, h, rows, pals[clut], 3)
    if t == 4:
        tab_lo = bytes(i & 15 for i in range(256)); tab_hi = bytes(i >> 4 for i in range(256))
        rows = []
        for y in range(h):
            src = img[y * w // 2:(y + 1) * w // 2]
            r = bytearray(w); r[0::2] = src.translate(tab_lo); r[1::2] = src.translate(tab_hi)
            rows.append(bytes(r))
        return png(w, h, rows, pals[clut], 3)
    if t == 3:
        a2 = bytes(min(255, i * 2) for i in range(256))
        rows = []
        for y in range(h):
            r = bytearray(img[y * w * 4:(y + 1) * w * 4]); r[3::4] = bytes(r[3::4]).translate(a2); rows.append(bytes(r))
        return png(w, h, rows)
    raise ValueError("unsupported TIM2 type %d" % t)
