
const CHARS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function randIdent(len = 2) {
  let s = "";
  for (let i = 0; i < len; i++) s += CHARS[Math.floor(Math.random() * CHARS.length)];
  return s;
}

export function pickSlots() {
  const used = new Set();
  const nextSlot = () => {
    let n;
    do { n = Math.floor(Math.random() * 220) + 10; } while (used.has(n));
    used.add(n);
    return n;
  };
  return {
    bxorSlot: nextSlot(),
    charSlot: nextSlot(),
    concatSlot: nextSlot(),
    loadSlot: nextSlot(),
    fnStep: randIdent(2),
    fnDecode: randIdent(2)
  };
}
