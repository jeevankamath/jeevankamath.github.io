/* Pitch of a hum (McLeod pitch method), for the live hum graph. Pure; mirrored by Pitch.swift. Rules: spec/rules.md "Hum pitch". */
(function (G) {
  "use strict";
  const SQ = (G.SQ = G.SQ || {});
  const MIN_HZ = 70, MAX_HZ = 1000, MIN_RMS = 0.01, MIN_CLARITY = 0.8, PEAK_K = 0.9, LO_HZ = 80, HI_HZ = 600;
  /** Fundamental frequency in Hz of a mono buffer, or null when it is too quiet or not a clear note. */
  function detect(x, rate) {
    const n = x.length;
    let e = 0; for (let i = 0; i < n; i++) e += x[i] * x[i];
    if (n < 64 || Math.sqrt(e / n) < MIN_RMS) return null;
    const maxTau = Math.min(Math.floor(rate / MIN_HZ), Math.floor(n / 2)), minTau = Math.max(2, Math.floor(rate / MAX_HZ));
    const d = new Float64Array(maxTau + 2);
    for (let t = 0; t <= maxTau + 1; t++) {
      let r = 0, m = 0;
      for (let i = 0; i + t < n; i++) { r += x[i] * x[i + t]; m += x[i] * x[i] + x[i + t] * x[i + t]; }
      d[t] = m > 0 ? 2 * r / m : 0;
    }
    // Key maxima: the highest point of each positive stretch after the first dip below zero.
    const keys = []; let t = 1;
    while (t <= maxTau && d[t] > 0) t++;
    while (t <= maxTau) {
      while (t <= maxTau && d[t] <= 0) t++;
      let best = -1;
      while (t <= maxTau && d[t] > 0) { if (best < 0 || d[t] > d[best]) best = t; t++; }
      if (best >= minTau) keys.push(best);
    }
    if (!keys.length) return null;
    const top = Math.max(...keys.map(k => d[k]));
    const k = keys.find(j => d[j] >= PEAK_K * top);
    const a = d[k - 1], b = d[k], c = d[k + 1], den = a - 2 * b + c;
    const shift = den !== 0 ? Math.max(-1, Math.min(1, 0.5 * (a - c) / den)) : 0;
    const clarity = b - 0.25 * (a - c) * shift;
    if (clarity < MIN_CLARITY) return null;
    const hz = rate / (k + shift);
    return hz >= MIN_HZ && hz <= MAX_HZ ? hz : null;
  }
  /** Height on the hum graph, 0 (low) to 1 (high), on a log scale from 80 Hz to 600 Hz. */
  const toUnit = hz => Math.min(1, Math.max(0, Math.log2(hz / LO_HZ) / Math.log2(HI_HZ / LO_HZ)));
  /** The fixture signal: a sum of harmonics. Shared with the Swift tests so both run the same input. */
  function tone(f, rate, n, amp, harmonics) {
    const x = new Float32Array(n);
    for (let i = 0; i < n; i++) { let v = 0; harmonics.forEach((h, j) => { v += h * Math.sin(2 * Math.PI * f * (j + 1) * i / rate); }); x[i] = amp * v; }
    return x;
  }
  SQ.pitch = { detect, toUnit, tone };
})(globalThis);
