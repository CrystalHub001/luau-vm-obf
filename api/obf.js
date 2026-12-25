import { buildLocalVm } from "../engine/emitter.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const code = typeof body.code === "string" ? body.code.trim() : "";
    if (!code) {
      return res.status(400).json({ error: "Missing code" });
    }
    return res.status(200).json({ output: buildLocalVm(code) });
  } catch (err) {
    return res.status(500).json({ error: err?.message || "Build failed" });
  }
}
