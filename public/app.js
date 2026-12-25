const fileInput = document.getElementById("fileInput");
const srcEl = document.getElementById("src");
const outEl = document.getElementById("out");
const statusEl = document.getElementById("status");
let origName = "script.lua";

fileInput.addEventListener("change", async (e) => {
  const f = e.target.files?.[0];
  if (!f) return;
  if (!/\.(lua|luau|txt)$/i.test(f.name)) {
    statusEl.textContent = `ไม่รองรับไฟล์: ${f.name}`;
    fileInput.value = "";
    return;
  }
  srcEl.value = await f.text();
  origName = f.name;
  statusEl.textContent = `โหลดแล้ว: ${origName}`;
  fileInput.value = "";
});

document.getElementById("buildBtn").addEventListener("click", async () => {
  const code = srcEl.value.trim();
  if (!code) return (statusEl.textContent = "ยังไม่มีโค้ดต้นฉบับ");

  statusEl.textContent = "กำลังสร้าง VM...";
  try {
    const res = await fetch("/api/obf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    outEl.value = data.output;
    statusEl.textContent = `สร้างเสร็จ -> obf_${origName}`;
  } catch (err) {
    statusEl.textContent = `ผิดพลาด: ${err.message}`;
  }
});

document.getElementById("copyBtn").addEventListener("click", async () => {
  if (!outEl.value) return;
  try {
    await navigator.clipboard.writeText(outEl.value);
    statusEl.textContent = "คัดลอกแล้ว";
  } catch {
    outEl.select();
    document.execCommand("copy");
    statusEl.textContent = "คัดลอกแล้ว";
  }
});

document.getElementById("dlBtn").addEventListener("click", () => {
  if (!outEl.value) return;
  const downloadName = `obf_${origName}`;
  const blob = new Blob([outEl.value], { type: "text/plain;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = downloadName;
  a.click();
  URL.revokeObjectURL(a.href);
  statusEl.textContent = `ดาวน์โหลด ${downloadName} แล้ว`;
});

