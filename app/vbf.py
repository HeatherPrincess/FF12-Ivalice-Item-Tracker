"""Read-only reader for the FF12 Zodiac Age .vbf archive. Never writes to the game folder."""
import struct, zlib, os

BLOCK = 0x10000


class VBF:
    def __init__(self, path):
        self.path = path
        self.f = open(path, "rb")
        magic, self.header_len, self.count = struct.unpack("<4sIQ", self.f.read(16))
        if magic != b"SRYK":
            raise ValueError("not a VBF archive: %r" % magic)
        n = self.count
        self.f.seek(16 + 16 * n)
        raw = self.f.read(32 * n)
        entries = [struct.unpack_from("<IIQQQ", raw, 32 * i) for i in range(n)]
        (str_len,) = struct.unpack("<I", self.f.read(4))
        names = self.f.read(str_len - 4)
        blocks_raw = self.f.read(self.header_len - self.f.tell())
        self.blocks = struct.unpack("<%dH" % (len(blocks_raw) // 2), blocks_raw)
        self.files = {}
        for first_block, _unk, size, offset, name_off in entries:
            end = names.index(b"\0", name_off)
            self.files[names[name_off:end].decode("utf-8", "replace")] = (first_block, size, offset)

    def read(self, name):
        first, size, offset = self.files[name]
        self.f.seek(offset)
        out = bytearray()
        i = first
        while len(out) < size:
            want = min(BLOCK, size - len(out))
            comp = self.blocks[i] or BLOCK
            chunk = self.f.read(comp)
            if comp == want or comp == BLOCK:
                out += chunk[:want]
            else:
                out += zlib.decompress(chunk)
            i += 1
        if len(out) != size:
            raise ValueError("size mismatch for %s: %d != %d" % (name, len(out), size))
        return bytes(out)
