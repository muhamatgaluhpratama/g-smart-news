import express from "express";
import dotenv from "dotenv";
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const NEWS_TOKEN = process.env.FOREX_NEWS_API_TOKEN;
app.use(express.static("public"));

async function getJson(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`Provider HTTP ${response.status}`);
  return response.json();
}

app.get("/api/health", (_req, res) => res.json({
  status: "ok",
  newsConfigured: Boolean(NEWS_TOKEN),
  timestamp: new Date().toISOString()
}));

// News feed real dari Forex News API. Token disimpan di backend, bukan di browser.
app.get("/api/news", async (_req, res) => {
  if (!NEWS_TOKEN) return res.status(503).json({
    error: "API key belum dipasang. Isi FOREX_NEWS_API_TOKEN di file .env."
  });
  try {
    const url = new URL("https://forexnewsapi.com/api/v1");
    url.searchParams.set("items", "30");
    url.searchParams.set("token", NEWS_TOKEN);
    url.searchParams.set("date", "last24hours");
    const data = await getJson(url);
    res.set("Cache-Control", "no-store").json({ ...data, fetchedAt: new Date().toISOString() });
  } catch (error) {
    res.status(502).json({ error: `Gagal mengambil berita: ${error.message}` });
  }
});

// Kalender ekonomi gratis, tidak memerlukan API key.
app.get("/api/calendar", async (_req, res) => {
  try {
    const url = "https://showmytrades.com/api/public/calendar/v1?currency=USD,EUR,GBP,JPY,AUD&impact=high,medium&days=7";
    const data = await getJson(url);
    res.set("Cache-Control", "public, max-age=300").json({ ...data, fetchedAt: new Date().toISOString() });
  } catch (error) {
    res.status(502).json({ error: `Gagal mengambil kalender: ${error.message}` });
  }
});

app.listen(PORT, () => console.log(`G SMART NEWS News berjalan di http://localhost:${PORT}`));
