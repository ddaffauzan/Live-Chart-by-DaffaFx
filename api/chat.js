export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed. Use POST." });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: "GEMINI_API_KEY belum diatur di Vercel Environment Variables.",
    });
  }

  try {
    const { message, symbol = "XAUUSD", timeframe = "1H", history = [] } = req.body || {};

    if (!message || typeof message !== "string" || !message.trim()) {
      return res.status(400).json({ error: "Pesan pertanyaan tidak boleh kosong." });
    }

    const systemInstruction = [
      "Anda adalah Asisten Analisa Pasar DaffaFx.",
      "Berikan analisa teknikal, struktur pasar, likuiditas, bias tren, area POI/SNR konseptual, serta manajemen risiko yang jelas, padat, dan terstruktur dalam Bahasa Indonesia.",
      `Konteks chart aktif pengguna: Pair = ${symbol}, Timeframe = ${timeframe}.`,
      "Sertakan catatan singkat bahwa analisa ini bersifat edukatif dan bukan saran finansial pasti."
    ].join(" ");

    const contents = [];
    if (Array.isArray(history)) {
      for (const item of history.slice(-6)) {
        if (item && (item.role === "user" || item.role === "assistant") && item.text) {
          contents.push({
            role: item.role === "assistant" ? "model" : "user",
            parts: [{ text: String(item.text) }],
          });
        }
      }
    }

    contents.push({
      role: "user",
      parts: [
        {
          text: `[Konteks Aktif: ${symbol} • ${timeframe}]\n\n${message.trim()}`,
        },
      ],
    });

    const models = ["gemini-3.5-flash-lite", "gemini-flash-latest"];
    let lastError = "Gagal mendapatkan respons dari Gemini.";

    for (const model of models) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemInstruction }],
          },
          contents,
          generationConfig: {
            temperature: 0.5,
            maxOutputTokens: 1200,
          },
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        lastError = data?.error?.message || `HTTP ${response.status}`;
        continue;
      }

      const reply =
        data?.candidates?.[0]?.content?.parts
          ?.map((p) => p.text || "")
          .join("")
          .trim() || "";

      if (reply) {
        return res.status(200).json({ reply, model });
      }
      lastError = "Respons model kosong.";
    }

    return res.status(502).json({ error: lastError });
  } catch (err) {
    return res.status(500).json({
      error: err?.message || "Terjadi kesalahan internal pada server.",
    });
  }
}