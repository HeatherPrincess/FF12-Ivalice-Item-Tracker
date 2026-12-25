"""The game's random numbers: a Mersenne Twister (MT19937). Whoever knows its 624 numbers knows everything that comes next.
Here is only the arithmetic; the page turns the numbers into treasures and steals."""
N, M = 624, 397


def twist(s):
    """the next 624 numbers"""
    s = list(s)
    for i in range(N):
        y = s[i] & 0x80000000 | s[(i + 1) % N] & 0x7FFFFFFF
        s[i] = s[(i + M) % N] ^ y >> 1 ^ (0x9908B0DF if y & 1 else 0)
    return s


def temper(y):
    y ^= y >> 11
    y ^= y << 7 & 0x9D2C5680
    y ^= y << 15 & 0xEFC60000
    return y ^ y >> 18


def seeded(n):
    s = [n & 0xFFFFFFFF]
    for i in range(1, N):
        s.append((1812433253 * (s[-1] ^ s[-1] >> 30) + i) & 0xFFFFFFFF)
    return s


def ahead(state, used, n):
    """the next n random numbers"""
    out = []
    while len(out) < n:
        if used >= N:
            state, used = twist(state), 0
        part = state[used:used + n - len(out)]
        out += [temper(y) for y in part]
        used += len(part)
    return out


class Counter:
    """how many random numbers the game has used since the last look"""
    def __init__(self):
        self.state = self.used = None

    def look(self, state, used):
        """the number, or None if it cannot be told (the first look, or the game began anew)"""
        was, before, self.state, self.used = self.state, self.used, state, used
        if was is None:
            return None
        n = used - before
        for _ in range(12):  # that many blocks in a tenth of a second would be a lot
            if was[0] == state[0] and was[-1] == state[-1]:
                return n if n >= 0 else None
            was, n = twist(was), n + N
        return None
