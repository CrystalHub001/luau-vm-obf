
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
    raw.endsWith(q) ? -1 : undefined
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

function encodeString(raw) {
  const value = decodeString(raw);

  const bytes = new TextEncoder().encode(value);

  if (!bytes.length) return '""';

  const chunks = [];

  for (let i = 0; i < bytes.length; i += 48) {
    const part = Array.from(
      bytes.slice(i, i + 48)
    );

    chunks.push(
      "string.char(" + part.join(",") + ")"
    );
  }

  return chunks.length === 1
    ? chunks[0]
    : "(" + chunks.join("..") + ")";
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

function transform(src, options) {
  const tokens = tokenize(src, options.stripComments);

  const cooked = tokens
    .map(token => {
      if (
        token.t === "string" &&
        options.encodeStrings
      ) {
        return {
          t: "expr",
          v: encodeString(token.v)
        };
      }

      return token;
    })
    .filter(token =>
      !(options.stripComments && token.t === "comment")
    );

  let result = "";
  let previous = null;

  for (let i = 0; i < cooked.length; i++) {
    const token = cooked[i];

    if (token.t === "ws") {
      if (!options.compact) {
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
      }

      continue;
    }

    if (options.compact && needsSpace(previous, token)) {
      result += " ";
    }

    result += token.v;
    previous = token;
  }

  return result.trim();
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
      compact: $("compact").checked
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
