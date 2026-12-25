# Turns the game's room pictures (4 pixels per map unit) into outlines the app can draw sharply at any zoom.
# Src: records of u16 name length, u16 width, u16 height, name, pixels. Dst: JSON {name: "x y dx dy ...;..."} in 1/20 map units.
param([string]$Src, [string]$Dst)
Add-Type -TypeDefinition @'
using System; using System.Collections.Generic; using System.IO; using System.Text; using System.Threading.Tasks;
public static class Trace {
  const float ISO = 0.5f;
  public static void Run(string src, string dst) {
    byte[] d = File.ReadAllBytes(src); var jobs = new List<int>(); int p = 0;
    while (p < d.Length) { jobs.Add(p); p += 6 + BitConverter.ToUInt16(d, p) + BitConverter.ToUInt16(d, p + 2) * BitConverter.ToUInt16(d, p + 4); }
    var res = new string[jobs.Count];
    Parallel.For(0, jobs.Count, i => {
      int q = jobs[i], n = BitConverter.ToUInt16(d, q), w = BitConverter.ToUInt16(d, q + 2), h = BitConverter.ToUInt16(d, q + 4);
      res[i] = "\"" + Encoding.ASCII.GetString(d, q + 6, n) + "\":\"" + Room(d, q + 6 + n, w, h) + "\"";
    });
    File.WriteAllText(dst, "{" + string.Join(",\n", res) + "}", new UTF8Encoding(false));
  }
  static string Room(byte[] d, int o, int w0, int h0) {
    const int P = 4; int w = w0 + 2 * P, h = h0 + 2 * P;
    var a = new float[w * h]; var b = new float[w * h];
    for (int y = 0; y < h0; y++) for (int x = 0; x < w0; x++) if (d[o + y * w0 + x] >= 64) a[(y + P) * w + x + P] = 1;
    float[] K = { 1/16f, 4/16f, 6/16f, 4/16f, 1/16f };                       // softens the pixel staircase
    for (int y = 0; y < h; y++) for (int x = 2; x < w - 2; x++) { float s = 0; for (int k = -2; k < 3; k++) s += K[k + 2] * a[y * w + x + k]; b[y * w + x] = s; }
    Array.Clear(a, 0, a.Length);
    for (int y = 2; y < h - 2; y++) for (int x = 0; x < w; x++) { float s = 0; for (int k = -2; k < 3; k++) s += K[k + 2] * b[(y + k) * w + x]; a[y * w + x] = s; }
    // marching squares: every crossed cell edge gets a number; next[] links them into loops (inside on the left)
    var next = new Dictionary<int, int>();
    for (int y = 0; y < h - 1; y++) for (int x = 0; x < w - 1; x++) {
      int i = y * w + x; bool A = a[i] > ISO, B = a[i + 1] > ISO, C = a[i + w + 1] > ISO, D = a[i + w] > ISO;
      int c = (A ? 1 : 0) | (B ? 2 : 0) | (C ? 4 : 0) | (D ? 8 : 0); if (c == 0 || c == 15) continue;
      int T = i * 2, L = i * 2 + 1, R = (i + 1) * 2 + 1, U = (i + w) * 2;      // top, left, right, bottom edges
      switch (c) {
        case 1: next[T] = L; break; case 2: next[R] = T; break; case 3: next[R] = L; break; case 4: next[U] = R; break;
        case 5: next[T] = L; next[U] = R; break; case 6: next[U] = T; break; case 7: next[U] = L; break; case 8: next[L] = U; break;
        case 9: next[T] = U; break; case 10: next[R] = T; next[L] = U; break; case 11: next[R] = U; break; case 12: next[L] = R; break;
        case 13: next[T] = R; break; case 14: next[L] = T; break;
      }
    }
    var sb = new StringBuilder(); var used = new HashSet<int>();
    foreach (int s in new List<int>(next.Keys)) {
      if (used.Contains(s)) continue;
      var pts = new List<double[]>(); int e = s;
      while (used.Add(e)) {
        int i = e >> 1, x = i % w, y = i / w, j = (e & 1) == 0 ? i + 1 : i + w; double t = (ISO - a[i]) / (a[j] - a[i]);
        pts.Add(new double[] { x - P + .5 + ((e & 1) == 0 ? t : 0), y - P + .5 + ((e & 1) == 1 ? t : 0) });
        if (!next.TryGetValue(e, out e)) break;
      }
      double area = 0; for (int i = 0; i < pts.Count; i++) { var u = pts[i]; var v = pts[(i + 1) % pts.Count]; area += u[0] * v[1] - v[0] * u[1]; }
      if (Math.Abs(area) / 2 < 8) continue;
      // Douglas-Peucker on the two halves of the loop
      int far = 0; double fd = 0; for (int i = 0; i < pts.Count; i++) { double q = Math.Pow(pts[i][0] - pts[0][0], 2) + Math.Pow(pts[i][1] - pts[0][1], 2); if (q > fd) { fd = q; far = i; } }
      var keep = new bool[pts.Count + 1]; pts.Add(pts[0]); keep[0] = keep[far] = true; Simplify(pts, keep, 0, far, .22); Simplify(pts, keep, far, pts.Count - 1, .22);
      int px = 0, py = 0; if (sb.Length > 0) sb.Append(';'); bool first = true;
      for (int i = 0; i < pts.Count - 1; i++) if (keep[i]) {
        int x = (int)Math.Round(pts[i][0] * 5), y = (int)Math.Round(pts[i][1] * 5);
        sb.Append(first ? "" : " ").Append(x - px).Append(' ').Append(y - py); px = x; py = y; first = false;
      }
    }
    return sb.ToString();
  }
  static void Simplify(List<double[]> p, bool[] keep, int a, int b, double tol) {
    var st = new Stack<int[]>(); st.Push(new[] { a, b });
    while (st.Count > 0) {
      var r = st.Pop(); a = r[0]; b = r[1]; if (b - a < 2) continue;
      double dx = p[b][0] - p[a][0], dy = p[b][1] - p[a][1], len = Math.Sqrt(dx * dx + dy * dy), worst = 0; int at = -1;
      for (int i = a + 1; i < b; i++) {
        double q = len < 1e-9 ? Math.Sqrt(Math.Pow(p[i][0] - p[a][0], 2) + Math.Pow(p[i][1] - p[a][1], 2)) : Math.Abs((p[i][0] - p[a][0]) * dy - (p[i][1] - p[a][1]) * dx) / len;
        if (q > worst) { worst = q; at = i; }
      }
      if (worst > tol) { keep[at] = true; st.Push(new[] { a, at }); st.Push(new[] { at, b }); }
    }
  }
}
'@
[Trace]::Run($Src, $Dst)
