// Headings, buttons and labels are written Like This. Whole sentences stay as they are.
const SMALL = new Set(['a', 'an', 'the', 'and', 'but', 'or', 'nor', 'of', 'to', 'in', 'on', 'at', 'for', 'by', 'with', 'from', 'as', 'than', 'per']);
export const cap = text => {
  const words = String(text).split(' ');
  return words.map((w, k) => {
    const plain = w.replace(/[^\p{L}]/gu, ''), edge = !k || k === words.length - 1 || /[.:?!\u2013]$/.test(words[k - 1]);
    return !plain || plain !== plain.toLowerCase() || SMALL.has(plain) && !edge ? w : w.replace(/\p{L}/u, c => c.toUpperCase());
  }).join(' ');
};
export const upper = text => String(text).replace(/^([^\p{L}]*)(\p{L})/u, (_, a, b) => a + b.toUpperCase()); // only the first letter
