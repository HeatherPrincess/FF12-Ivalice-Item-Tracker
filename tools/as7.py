"""Unpacks the game's .as7 item pictures.

"A7", u16 number of pictures, u32 place of the shared dictionary, one u32 offset per picture (all big endian).
The dictionary starts with u16 5 and u16 pixels per picture, then up to 1024 bytes of common pixel runs.
A picture is a list of commands: 1nnnnnnn = n+1 plain pixels follow; 0nnnnnpp pppppppp = n+3 pixels from
place p of the dictionary.
"""
import struct


def unpack(d):
    """-> list of pictures, one byte per pixel"""
    assert d[:2] == b"A7", "not an .as7 file"
    n, end = struct.unpack_from(">HI", d, 2)
    at = list(struct.unpack_from(">%dI" % n, d, 8)) + [end]
    size, = struct.unpack_from(">H", d, end + 2)
    book = d[end + 4:end + 1028].ljust(1024 + 34, b"\0")
    return [picture(d, at[i], size, book) for i in range(n)]


def picture(d, i, size, book):
    out = bytearray()
    while len(out) < size:
        c = d[i]
        if c & 0x80:
            out += d[i + 1:i + 2 + (c & 0x7F)]
            i += 2 + (c & 0x7F)
        else:
            p = (c & 3) << 8 | d[i + 1]
            out += book[p:p + (c >> 2) + 3]
            i += 2
    return bytes(out[:size])


def palettes(d):
    """item_clut.bin -> one list of 256 colours per kind of item (undoing the console's shuffled order)"""
    swap = [i + 8 if i & 24 == 8 else i - 8 if i & 24 == 16 else i for i in range(256)]
    return [[tuple(d[p + i * 4:p + i * 4 + 3]) for i in swap] for p in range(0, len(d) - 1023, 1024)]
