"""FF12 English text decoding."""
import struct

T = {0x04: " ", 0xA2: "/", 0x03: "\n", 0x02: " ", 0x83: "II", 0x8F: "\u2014", 0xA9: ";", 0xAD: '"'}
T.update({0x10 + i: chr(48 + i) for i in range(10)})
T.update({0x20 + i: chr(65 + i) for i in range(26)})
T.update({0x3A + i: chr(97 + i) for i in range(26)})
T.update({0xA5: "-"})


def dec(b):
    """Decode, dropping colour/format control codes (0x0F + command + arguments)."""
    out, i = [], 0
    while i < len(b):
        c = b[i]
        if c == 0x0F:
            cmd = b[i + 1] if i + 1 < len(b) else 0
            i += 6 if cmd == 0x29 else 4
            continue
        out.append(T.get(c, "<%02x>" % c))
        i += 1
    return "".join(out)


def table(b):
    """count, then count offsets; each entry = 4-byte-aligned zero terminated string"""
    n = struct.unpack_from("<I", b, 0)[0]
    return [b[o:] for o in struct.unpack_from("<%dI" % n, b, 4)]


def pack(data):
    """word.bin style pack -> list of lists of decoded strings"""
    n = struct.unpack_from("<I", data, 0)[0]
    secs = list(struct.unpack_from("<%dI" % (n + 1), data, 4))
    out = []
    for s in secs:
        b = data[s:]
        if len(b) < 8:
            continue
        c = struct.unpack_from("<I", b, 0)[0]
        row = []
        for o in struct.unpack_from("<%dI" % c, b, 4):
            e = b.find(b"\0", o + 2)
            row.append(dec(b[o + 2:e if e >= 0 else len(b)]))
        out.append(row)
    return out

T.update({0x85 + i: chr(48 + i) for i in range(10)})
T.update({0xA4: "+", 0xA6: "=", 0xAA: ":", 0xA7: ",", 0xA8: ".", 0xAC: "'", 0xA0: "&", 0xAE: "(", 0xAF: ")",
          0xC4: "\u2265", 0xB2: "<", 0x99: "!", 0x9A: "?", 0xA3: "/", 0x9E: "%", 0x81: "\u00fa", 0x73: "\u00e9"})


def entries(d):
    """'st2e' string file: ids at the header, then an offset table -> {id: undecoded text}"""
    n, _w, hdr, _z, so = struct.unpack_from("<5I", d, 4)
    ids = struct.unpack_from("<%dI" % n, d, hdr)
    base = so + 0x0C
    out = {}
    for i, o in zip(ids, struct.unpack_from("<%dI" % n, d, base + 4)):
        e = d.find(b"\0", base + o)
        out[i] = d[base + o:e if e >= 0 else len(d)]
    return out


def st2e(d):
    return {i: dec(b) for i, b in entries(d).items()}
