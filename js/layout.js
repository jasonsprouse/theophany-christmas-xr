// Pure helpers shared by the tablet and menu (no THREE / DOM so they can be unit-tested in Node).

export function wrapText(measure, text, maxW) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (!line || measure(t) <= maxW) line = t;
    else { lines.push(line); line = w; }
  }
  if (line) lines.push(line);
  return lines;
}

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Convert a THREE uv (origin bottom-left) to screen coords measured from the TOP-left. */
export const uvToScreen = (uv) => ({ u: uv.x, v: 1 - uv.y });
