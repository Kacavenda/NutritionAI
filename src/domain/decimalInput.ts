// Use periods for kg/RPE even when a pasted value or the current keyboard uses commas.
export const point = (text: string) => text.replace(/,/g, '.');
export function insertPoint(text: string, start: number, end: number, limit = Infinity) {
  const left = text.slice(0, start) || '0';
  const value = left + '.' + text.slice(end);
  if (value.length > limit || !/^\d+\.\d*$/.test(value)) return;
  return { value, cursor: left.length + 1 };
}

export function trainingNumber(n: number, digits = 3) {
  return String(Number(n.toFixed(digits)));
}
