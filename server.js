import express from "express";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 3000);
const FINNHUB_API_KEY = process.env.FINNHUB_API_KEY;

app.use(express.static("public"));

async function getJson(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Provider HTTP ${response.status}${detail ? `: ${detail.slice(0, 180)}` : ""}`);
  }
  return response.json();
}

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    newsConfigured: Boolean(FINNHUB_API_KEY),
    provider: "Finnhub",
    timestamp: new Date().toISOString()
  });
});

// Finnhub forex news. The API key stays on the server.
app.get("/api/news", async (_req, res) => {
  if (!FINNHUB_API_KEY) {
    return res.status(503).json({
      error: "FINNHUB_API_KEY belum tersedia. Tambahkan secret di GitHub Codespaces lalu restart server."
    });
  }

  try {
    const url = new URL("https://finnhub.io/api/v1/news");
    url.searchParams.set("category", "forex");
    url.searchParams.set("token", FINNHUB_API_KEY);

    const data = await getJson(url);
    if (!Array.isArray(data)) throw new Error("Format respons Finnhub tidak sesuai harapan.");

    const normalized = data.slice(0, 40).map((item) => ({
      title: item.headline || "Forex market update",
      summary: item.summary || "",
      source: item.source || "Finnhub",
      datetime: item.datetime || null,
      url: item.url || "",
      category: item.category || "forex",
      related: item.related || ""
    }));

    res.set("Cache-Control", "public, max-age=120").json({
      provider: "Finnhub",
      data: normalized,
      fetchedAt: new Date().toISOString()
    });
  } catch (error) {
    res.status(502).json({ error: `Gagal mengambil berita dari Finnhub: ${error.message}` });
  }
});

// Economic calendar is a separate public feed.
app.get("/api/calendar", async (_req, res) => {
  try {
    const url = "https://showmytrades.com/api/public/calendar/v1?currency=USD,EUR,GBP,JPY,AUD&impact=high,medium&days=7";
    const data = await getJson(url);
    res.set("Cache-Control", "public, max-age=300").json({
      ...data,
      fetchedAt: new Date().toISOString()
    });
  } catch (error) {
    res.status(502).json({ error: `Gagal mengambil kalender: ${error.message}` });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`G SMART NEWS berjalan di http://localhost:${PORT}`);
});
