
const PAIR_CURRENCIES = {
  XAUUSD: ["XAU", "GOLD", "USD"],
  EURUSD: ["EUR", "USD"],
  GBPUSD: ["GBP", "USD"],
  USDJPY: ["USD", "JPY"],
  AUDUSD: ["AUD", "USD"],
  GBPJPY: ["GBP", "JPY"]
};

function normalizeNews(item) {
  const title = item.headline || "Forex market update";
  const summary = item.summary || "";
  const related = item.related || "";

  const text = `${title} ${summary} ${related}`.toUpperCase();

  const currencies = ["USD", "EUR", "GBP", "JPY", "AUD", "NZD", "CAD", "CHF"];

  const detectedCurrencies = currencies.filter(currency => {
    const regex = new RegExp(`\\b${currency}\\b`, "i");
    return regex.test(text);
  });

  const matchedPairs = Object.entries(PAIR_CURRENCIES)
    .filter(([pair, codes]) => {
      if (pair === "XAUUSD") {
        return /\b(XAU|GOLD|GOLD PRICE|BULLION)\b/i.test(text) ||
          (/\bUSD\b/i.test(text) && /\b(GOLD|XAU)\b/i.test(text));
      }

      return codes.every(code => detectedCurrencies.includes(code));
    })
    .map(([pair]) => pair);

  return {
    title,
    summary,
    source: item.source || "Finnhub",
    datetime: item.datetime || null,
    url: item.url || "",
    category: item.category || "forex",
    related,
    currencies: detectedCurrencies,
    matchedPairs
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // STATUS SERVER
    if (url.pathname === "/api/health") {
      return Response.json({
        status: "ok",
        newsConfigured: Boolean(env.FINNHUB_API_KEY),
        provider: "Finnhub",
        timestamp: new Date().toISOString()
      });
    }

    // BERITA FOREX
    if (url.pathname === "/api/news") {
      if (!env.FINNHUB_API_KEY) {
        return Response.json({
          error: "FINNHUB_API_KEY belum dipasang."
        }, { status: 503 });
      }

      try {
        const apiUrl = new URL("https://finnhub.io/api/v1/news");

        apiUrl.searchParams.set("category", "forex");
        apiUrl.searchParams.set("token", env.FINNHUB_API_KEY);

        const response = await fetch(apiUrl, {
          signal: AbortSignal.timeout(15000)
        });

        if (!response.ok) {
          throw new Error(`Finnhub HTTP ${response.status}`);
        }

        const data = await response.json();

        if (!Array.isArray(data)) {
          throw new Error("Format berita Finnhub tidak sesuai.");
        }

        const normalized = data
          .map(normalizeNews)
          .sort((a, b) => (b.datetime || 0) - (a.datetime || 0));

        const pair = (url.searchParams.get("pair") || "").toUpperCase();

        // Filter opsional berdasarkan pair
        const filtered = PAIR_CURRENCIES[pair]
          ? normalized.filter(item => item.matchedPairs.includes(pair))
          : normalized;

        return Response.json({
          provider: "Finnhub",
          pair: pair || "ALL",
          total: filtered.length,
          totalAvailable: normalized.length,
          data: filtered.slice(0, 60),
          fetchedAt: new Date().toISOString()
        }, {
          headers: {
            "Cache-Control": "public, max-age=120"
          }
        });

      } catch (error) {
        return Response.json({
          error: `Gagal mengambil berita: ${error.message}`
        }, { status: 502 });
      }
    }

    // KALENDER EKONOMI
    if (url.pathname === "/api/calendar") {
      try {
        const calendarUrl =
          "https://showmytrades.com/api/public/calendar/v1?currency=USD,EUR,GBP,JPY,AUD&impact=high,medium&days=7";

        const response = await fetch(calendarUrl, {
          signal: AbortSignal.timeout(15000)
        });

        if (!response.ok) {
          throw new Error(`Calendar HTTP ${response.status}`);
        }

        const data = await response.json();

        return Response.json({
          ...data,
          fetchedAt: new Date().toISOString()
        }, {
          headers: {
            "Cache-Control": "public, max-age=300"
          }
        });

      } catch (error) {
        return Response.json({
          error: `Gagal mengambil kalender: ${error.message}`
        }, { status: 502 });
      }
    }

    // FILE WEBSITE
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("Not Found", { status: 404 });
  }
};
