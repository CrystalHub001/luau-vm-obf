
const $ = id => document.getElementById(id);

const source = $("source");
const output = $("output");

function status(message) {
  $("status").textContent = message;
}

function stats() {
  $("inputStats").textContent =
    source.value.length.toLocaleString() + " characters";
}

source.addEventListener("input", stats);

// ===============================
// FILE UPLOAD SYSTEM
// ===============================

const fileInput = $("fileInput");

fileInput.addEventListener("change", async () => {
  const file = fileInput.files[0];

  if (!file) return;

  const ext = file.name.split(".").pop().toLowerCase();

  if (!["lua", "luau"].includes(ext)) {
    status("รองรับเฉพาะไฟล์ .lua และ .luau");
    fileInput.value = "";
    return;
  }

  const MAX_SIZE = 2 * 1024 * 1024;

  if (file.size > MAX_SIZE) {
    status("ไฟล์มีขนาดใหญ่เกิน 2 MB");
    fileInput.value = "";
    return;
  }

  try {
    const content = await file.text();

    if (content.includes("\u0000")) {
      status("ไฟล์นี้ไม่ใช่ Text Source Code");
      fileInput.value = "";
      return;
    }

    source.value = content;

    $("fileName").textContent = file.name;
    $("fileSize").textContent =
      (file.size / 1024).toFixed(2) + " KB";

    $("fileInfo").hidden = false;

    stats();
    status("โหลดไฟล์สำเร็จ: " + file.name);

  } catch (error) {
    status("ไม่สามารถอ่านไฟล์ได้");
  }
});

$("removeFile").onclick = () => {
  fileInput.value = "";
  $("fileInfo").hidden = true;
  source.value = "";
  stats();
  status("ลบไฟล์แล้ว");
};

$("clearInput").onclick = () => {
  source.value = "";
  fileInput.value = "";
  $("fileInfo").hidden = true;
  stats();
  status("ล้างโค้ดแล้ว");
};

// ===============================
// CLIPBOARD
// ===============================

$("pasteBtn").onclick = async () => {
  try {
    source.value = await navigator.clipboard.readText();
    stats();
    status("วางโค้ดสำเร็จ");
  } catch {
    status("ไม่สามารถเข้าถึง Clipboard ได้");
  }
};

$("copyBtn").onclick = async () => {
  if (!output.value) {
    status("ไม่มีโค้ดให้คัดลอก");
    return;
  }

  try {
    await navigator.clipboard.writeText(output.value);
    status("คัดลอกสำเร็จ");
  } catch {
    output.select();
    status("เลือกข้อความแล้ว กด Copy จากเมนูเครื่อง");
  }
};

// ===============================
// LUA TOKENIZER
// ===============================

function longBracket(src, i) {
  if (src[i] !== "[") return null;

  let j = i + 1;

  while (src[j] === "=") j++;

  if (src[j] !== "[") return null;

  const eq = src.slice(i + 1, j);
  const close = "]" + eq + "]";

  const end = src.indexOf(close, j + 1);

  return {
    end: end < 0 ? src.length : end + close.length,
    value: src.slice(i, end < 0 ? src.length : end + close.length)
  };
}

function tokenize(src, stripComments) {
  const out = [];
  let i = 0;

  while (i < src.length) {
    const start = i;
    const c = src[i];

    if (/\s/.test(c)) {
      i++;

      while (i < src.length && /\s/.test(src[i])) i++;

      out.push({
        t: "ws",
        v: src.slice(start, i)
      });

      continue;
    }

    // Comments
    if (c === "-" && src[i + 1] === "-") {
      i += 2;

      const lb = longBracket(src, i);

      if (lb) {
        i = lb.end;
      } else {
        while (i < src.length && src[i] !== "\n") i++;
      }

      if (!stripComments) {
        out.push({
          t: "comment",
          v: src.slice(start, i)
        });
      }

      continue;
    }

    // Quoted strings
    if (c === "'" || c === '"') {
      const quote = c;
      i++;

      while (i < src.length) {
        if (src[i] === "\\") {
          i += 2;
          continue;
        }

        if (src[i] === quote) {
          i++;
          break;
        }

        i++;
      }

      out.push({
        t: "string",
        v: src.slice(start, i)
      });

      continue;
    }

    // Long strings
    if (c === "[") {
      const lb = longBracket(src, i);

      if (lb) {
        i = lb.end;

        out.push({
          t: "string",
          v: lb.value
        });

        continue;
      }
    }

    // Identifiers
    if (/[A-Za-z_]/.test(c)) {
      i++;

      while (/[A-Za-z0-9_]/.test(src[i] || "")) i++;

      out.push({
        t: "word",
        v: src.slice(start, i)
      });

      continue;
    }

    // Numbers
    if (/[0-9]/.test(c) ||
        (c === "." && /[0-9]/.test(src[i + 1] || ""))) {

      i++;

      while (/[A-Za-z0-9_.]/.test(src[i] || "")) i++;

      out.push({
        t: "number",
        v: src.slice(start, i)
      });

      continue;
    }

    const operators = [
      "...", "//=", "<<=", ">>=", "..", "//",
      "==", "~=", "<=", ">=", "::", "<<", ">>",
      "+=", "-=", "*=", "/=", "%=", "^="
    ];

    const op = operators.find(x => src.startsWith(x, i));

    if (op) {
      i += op.length;

      out.push({
        t: "symbol",
        v: op
      });
    } else {
      i++;

      out.push({
        t: "symbol",
        v: c
      });
    }
  }

  return out;
}

// ===============================
// STRING ENCODER
// ===============================

function decodeString(raw) {
  const q = raw[0];

  let s = raw.slice(
    1,
    raw.endsWith(q) && raw.length > 1 ? -1 : undefined
  );

  let result = "";

  const simple = {
    a: "\x07",
    b: "\b",
    f: "\f",
    n: "\n",
    r: "\r",
    t: "\t",
    v: "\v",
    "\\": "\\",
    '"': '"',
    "'": "'"
  };

  for (let i = 0; i < s.length; i++) {
    if (s[i] !== "\\") {
      result += s[i];
      continue;
    }

    i++;

    const c = s[i];

    if (c === undefined) break;

    if (c in simple) {
      result += simple[c];
      continue;
    }

    if (/[0-9]/.test(c)) {
      let n = c;

      for (let k = 0; k < 2 &&
        /[0-9]/.test(s[i + 1] || ""); k++) {
        n += s[++i];
      }

      result += String.fromCharCode(Number(n) % 256);
      continue;
    }

    if (c === "\n") {
      result += "\n";
      continue;
    }

    result += c;
  }

  return result;
}

// ===============================
// IDENTIFIER RENAMER (scope-aware)
// ===============================
// Conservative, token-based scope tracker: every function header pushes
// its own scope (so closures/upvalues keep working), and every
// if/then/elseif/else/while/for/do/repeat body also gets its own child
// scope, so a `local` declared inside a block never leaks its renamed
// name to code after that block ends. Field keys after "." / ":" and
// table-constructor keys ({ key = value }) are left untouched. Labels
// and goto targets (::name:: / goto name) are left untouched too.
// This is still heuristic rather than a full parser, so review the
// output before shipping it (see README limitations).

const LUA_KEYWORDS = new Set([
  "and", "break", "do", "else", "elseif", "end", "false", "for", "function",
  "goto", "if", "in", "local", "nil", "not", "or", "repeat", "return",
  "then", "true", "until", "while"
]);

function prevSigToken(tokens, i) {
  for (let k = i - 1; k >= 0; k--) {
    if (tokens[k].t !== "ws" && tokens[k].t !== "comment") return tokens[k];
  }
  return null;
}

function nextSigToken(tokens, i) {
  for (let k = i + 1; k < tokens.length; k++) {
    if (tokens[k].t !== "ws" && tokens[k].t !== "comment") return tokens[k];
  }
  return null;
}

function renameIdentifiers(tokens) {
  let counter = 0;

  function genName() {
    const id = (counter++).toString(16).padStart(4, "0");
    return "_0x" + id;
  }

  const root = { parent: null, vars: new Map() };
  let frameStack = [root];
  let blockStack = [];

  function currentFrame() {
    return frameStack[frameStack.length - 1];
  }

  function lookup(name) {
    for (let f = currentFrame(); f; f = f.parent) {
      if (f.vars.has(name)) return f.vars.get(name);
    }
    return null;
  }

  function declare(name, frame) {
    if (frame.vars.has(name)) return frame.vars.get(name);
    const nn = genName();
    frame.vars.set(name, nn);
    return nn;
  }

  function pushFrame() {
    frameStack.push({ parent: currentFrame(), vars: new Map() });
  }

  let awaitingThen = false;
  let awaitingDo = false;
  let inLocalNameList = false;
  let inForVarList = false;
  let inAttribute = false;
  let pendingLocalFunction = false;
  let skipNextWord = false;

  let inFuncHeader = false;
  let funcNameSeen = 0;
  let funcIsColon = false;

  let collectingParams = false;
  let paramFrame = null;

  let braceDepth = 0;

  const out = tokens.map(t => ({ t: t.t, v: t.v }));

  for (let i = 0; i < out.length; i++) {
    const tok = out[i];

    if (tok.t === "ws" || tok.t === "comment" || tok.t === "string" || tok.t === "number") {
      continue;
    }

    if (tok.t === "symbol") {
      if (tok.v === "{") { braceDepth++; continue; }
      if (tok.v === "}") { braceDepth = Math.max(0, braceDepth - 1); continue; }

      if (inFuncHeader) {
        if (tok.v === ".") continue;
        if (tok.v === ":") { funcIsColon = true; continue; }
        if (tok.v === "(") {
          const newFrame = { parent: currentFrame(), vars: new Map() };
          blockStack.push({ type: "function" });
          frameStack.push(newFrame);
          if (funcIsColon) declare("self", newFrame);
          inFuncHeader = false;
          pendingLocalFunction = false;
          collectingParams = true;
          paramFrame = newFrame;
          continue;
        }
        inFuncHeader = false; // malformed/unexpected, bail defensively
      }

      if (collectingParams) {
        if (tok.v === ")") { collectingParams = false; paramFrame = null; }
        continue;
      }

      if (inLocalNameList) {
        if (tok.v === ",") continue;
        if (tok.v === "<") { inAttribute = true; continue; }
        if (tok.v === ">") { inAttribute = false; continue; }
        inLocalNameList = false; // name list ended (hit '=' or something else)
      }

      if (inForVarList) {
        if (tok.v === ",") continue;
        if (tok.v === "=") { inForVarList = false; continue; }
      }

      if (tok.v === "::") { skipNextWord = true; continue; }

      continue;
    }

    // tok.t === "word"
    const v = tok.v;

    if (LUA_KEYWORDS.has(v)) {
      switch (v) {
        case "local": {
          const nxt = nextSigToken(out, i);
          if (nxt && nxt.t === "word" && nxt.v === "function") {
            pendingLocalFunction = true;
          } else {
            inLocalNameList = true;
          }
          break;
        }
        case "function": {
          inFuncHeader = true;
          funcNameSeen = 0;
          funcIsColon = false;
          break;
        }
        case "if": {
          blockStack.push({ type: "if" });
          awaitingThen = true;
          break;
        }
        case "elseif": {
          frameStack.pop();
          awaitingThen = true;
          break;
        }
        case "then": {
          awaitingThen = false;
          pushFrame();
          break;
        }
        case "else": {
          frameStack.pop();
          pushFrame();
          break;
        }
        case "while": {
          blockStack.push({ type: "while" });
          pushFrame();
          awaitingDo = true;
          break;
        }
        case "for": {
          blockStack.push({ type: "for" });
          pushFrame();
          awaitingDo = true;
          inForVarList = true;
          break;
        }
        case "do": {
          if (awaitingDo) {
            awaitingDo = false;
          } else {
            blockStack.push({ type: "do" });
            pushFrame();
          }
          break;
        }
        case "repeat": {
          blockStack.push({ type: "repeat" });
          pushFrame();
          break;
        }
        case "until": {
          blockStack.pop();
          frameStack.pop();
          break;
        }
        case "end": {
          blockStack.pop();
          frameStack.pop();
          break;
        }
        case "in": {
          inForVarList = false;
          break;
        }
        case "goto": {
          skipNextWord = true;
          break;
        }
        default:
          break;
      }
      continue;
    }

    // non-keyword identifier
    if (skipNextWord) { skipNextWord = false; continue; }
    if (inAttribute) { continue; }

    if (inFuncHeader) {
      if (funcNameSeen === 0 && !funcIsColon) {
        if (pendingLocalFunction) {
          tok.v = declare(v, currentFrame());
        } else {
          const found = lookup(v);
          if (found) tok.v = found;
        }
      }
      funcNameSeen++;
      continue;
    }

    if (collectingParams) {
      tok.v = declare(v, paramFrame);
      continue;
    }

    if (inLocalNameList) {
      tok.v = declare(v, currentFrame());
      continue;
    }

    if (inForVarList) {
      tok.v = declare(v, currentFrame());
      continue;
    }

    const prev = prevSigToken(out, i);
    if (prev && prev.t === "symbol" && (prev.v === "." || prev.v === ":")) {
      continue; // field / method access key, never a variable
    }

    if (braceDepth > 0 && prev && prev.t === "symbol" && (prev.v === "{" || prev.v === ",")) {
      const nxt = nextSigToken(out, i);
      if (nxt && nxt.t === "symbol" && nxt.v === "=") {
        continue; // table constructor key ({ key = value })
      }
    }

    const found = lookup(v);
    if (found) tok.v = found;
  }

  return out;
}

// ===============================
// NUMBER OBFUSCATOR
// ===============================

function obfuscateNumberToken(raw) {
  // Only touch plain decimal integers; leave hex/float/exponent alone.
  if (!/^[0-9]+$/.test(raw)) return raw;

  const n = Number(raw);
  if (!Number.isSafeInteger(n) || n < 2) return raw;

  const strategies = [];

  strategies.push(() => {
    const a = 1 + Math.floor(Math.random() * (n - 1));
    const b = n - a;
    return "(" + a + "+" + b + ")";
  });

  strategies.push(() => {
    const a = n + 1 + Math.floor(Math.random() * 50);
    const b = a - n;
    return "(" + a + "-" + b + ")";
  });

  for (let d = 2; d <= 12; d++) {
    if (n % d === 0 && n / d >= 1) {
      strategies.push(() => "(" + d + "*" + (n / d) + ")");
      break;
    }
  }

  const pick = strategies[Math.floor(Math.random() * strategies.length)];
  return pick();
}

// ===============================
// STRING TABLE ENCODER
// ===============================

function encodeString(raw) {
  // Legacy single-literal encoder, kept for compatibility / reference.
  const value = decodeString(raw);
  const bytes = Array.from(new TextEncoder().encode(value));

  if (!bytes.length) return '""';

  const chunks = [];

  for (let i = 0; i < bytes.length; i += 48) {
    const part = bytes.slice(i, i + 48);
    chunks.push("string.char(" + part.join(",") + ")");
  }

  return chunks.length === 1 ? chunks[0] : "(" + chunks.join("..") + ")";
}

function buildStringEncoding(tokens) {
  // Pools every string literal into one shared byte table decoded at
  // runtime through a single helper, instead of scattering readable
  // string.char(...) calls everywhere.
  const key = 1 + Math.floor(Math.random() * 254);
  const suffix = Math.floor(Math.random() * 0xffff).toString(16);
  const dataName = "_SDT" + suffix;
  const decName = "_SDF" + suffix;
  const entries = [];
  let idx = 0;

  const out = tokens.map(tok => {
    if (tok.t !== "string") return tok;

    idx++;

    const value = decodeString(tok.v);
    const bytes = Array.from(new TextEncoder().encode(value));
    const stored = bytes.map(b => (b - key + 256) % 256);

    entries.push("{" + stored.join(",") + "}");

    return { t: "expr", v: decName + "(" + idx + ")" };
  });

  if (!entries.length) return { tokens: out, preamble: "" };

  const preamble =
    "local " + dataName + "={" + entries.join(",") + "}\n" +
    "local function " + decName + "(i) local t=" + dataName + "[i] local o={} " +
    "for j=1,#t do o[j]=string.char((t[j]+" + key + ")%256) end return table.concat(o) end\n";

  return { tokens: out, preamble };
}

// ===============================
// JUNK CODE PADDING
// ===============================
// Dead-code statements, safely inserted only at the very start/end of
// the script (depth 0), never spliced inside existing statements.

function genJunkStatement() {
  const n1 = 1 + Math.floor(Math.random() * 9000);
  const n2 = 1 + Math.floor(Math.random() * 9000);
  const name = "_J" + Math.floor(Math.random() * 0xffff).toString(16);

  const variants = [
    "local " + name + "=(" + n1 + "+" + n2 + ")-(" + n1 + "+" + n2 + ")",
    "local " + name + "=" + n1 + "%(" + n2 + "+1)",
    "if false then local " + name + "=" + n1 + " end",
    "do local " + name + "=" + n1 + "*0 end"
  ];

  return variants[Math.floor(Math.random() * variants.length)];
}

function genJunkBlock() {
  const count = 1 + Math.floor(Math.random() * 3);
  const lines = [];

  for (let i = 0; i < count; i++) lines.push(genJunkStatement());

  return lines.join("\n");
}

// ===============================
// COMPACT ENGINE
// ===============================

function isWord(c) {
  return !!c && /[A-Za-z0-9_]/.test(c);
}

function needsSpace(a, b) {
  if (!a || !b) return false;

  const left = a.v.slice(-1);
  const right = b.v[0];

  if (
    (isWord(left) || left === "." && /[0-9]/.test(right)) &&
    (isWord(right) || right === "." && /[0-9]/.test(left))
  ) return true;

  const dangerous = [
    ["-", "-"], [".", "."], ["/", "/"],
    ["=", "="], ["~", "="], ["<", "="],
    [">", "="]
  ];

  return dangerous.some(
    pair => pair[0] === left && pair[1] === right
  );
}

function stringify(cooked, compact) {
  let result = "";
  let previous = null;
  let skipNextSpaceCheck = false;

  for (let i = 0; i < cooked.length; i++) {
    const token = cooked[i];

    if (token.t === "ws") {
      if (!compact) {
        result += token.v;
        previous = null;
      } else {
        const next = cooked[i + 1];

        if (
          !result.endsWith(" ") &&
          !result.endsWith("\n") &&
          needsSpace(previous, next)
        ) {
          result += " ";
        }

        skipNextSpaceCheck = true;
      }

      continue;
    }

    if (compact && !skipNextSpaceCheck && needsSpace(previous, token)) {
      result += " ";
    }

    skipNextSpaceCheck = false;
    result += token.v;
    previous = token;
  }

  return result.trim();
}

function transform(src, options) {
  let tokens = tokenize(src, options.stripComments).filter(
    token => !(options.stripComments && token.t === "comment")
  );

  if (options.renameVars) {
    tokens = renameIdentifiers(tokens);
  }

  if (options.encodeNumbers) {
    tokens = tokens.map(tok =>
      tok.t === "number"
        ? { t: "expr", v: obfuscateNumberToken(tok.v) }
        : tok
    );
  }

  let preamble = "";

  if (options.encodeStrings) {
    const encoded = buildStringEncoding(tokens);
    tokens = encoded.tokens;
    preamble = encoded.preamble;
  }

  const body = stringify(tokens, options.compact);

  let junkHead = "";
  let junkTail = "";

  if (options.junkCode) {
    junkHead = genJunkBlock() + "\n";
    junkTail = "\n" + genJunkBlock();
  }

  return (preamble + junkHead + body + junkTail).trim();
}

// ===============================
// MAIN OBFUSCATOR
// ===============================

$("obfuscate").onclick = () => {
  try {
    if (!source.value.trim()) {
      status("กรุณาใส่โค้ดก่อน");
      return;
    }

    const result = transform(source.value, {
      encodeStrings: $("encodeStrings").checked,
      stripComments: $("stripComments").checked,
      compact: $("compact").checked,
      renameVars: $("renameVars").checked,
      encodeNumbers: $("encodeNumbers").checked,
      junkCode: $("junkCode").checked
    });

    output.value = result;

    $("outputStats").textContent =
      result.length.toLocaleString() + " CHARS";

    status("Obfuscation สำเร็จ");
  } catch (error) {
    status("Error: " + error.message);
  }
};

// ===============================
// DOWNLOAD
// ===============================

function download(ext) {
  if (!output.value) {
    status("ไม่มีผลลัพธ์");
    return;
  }

  const blob = new Blob(
    [output.value],
    { type: "text/plain;charset=utf-8" }
  );

  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");

  a.href = url;
  a.download = "crystal-obfuscated." + ext;

  document.body.appendChild(a);
  a.click();
  a.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

$("downloadLua").onclick = () => download("lua");

$("downloadLuau").onclick = () => download("luau");

stats();
