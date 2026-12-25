export function encodePayload(source) {
  const raw = new TextEncoder().encode(source);
  const seed = Math.floor(Math.random() * 199) + 31;
  const bytes = Array.from(raw, (b, i) => ((b ^ ((seed + i * 17) & 255)) + (i % 7)) & 255);
  return { seed, bytes };
}

