
export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Pemeriksaan status server
    if (url.pathname === "/api/health") {
      return Response.json({
        status: "ok",
        newsConfigured: Boolean(env.FINNHUB_API_KEY),
        provider: "Finnhub",
        timestamp: new Date().toISOString()
      });
    }

    // Berita forex Finnhub
    if (url.pathname === "/api/news") {
      if (!env.FINNHUB_API_KEY) {
        return Response.json({
          error: "FINNHUB_API_KEY belum dipasang di Cloudflare Worker."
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

        const normalized = data.slice(0, 40).map(item => ({
          title: item.headline || "Forex market update",
          summary: item.summary || "",
          source: item.source || "Finnhub",
          datetime: item.datetime || null,
          url: item.url || "",
          category: item.category || "forex",
          related: item.related || ""
        }));

        return Response.json({
          provider: "Finnhub",
          data: normalized,
          fetchedAt: new Date().toISOString()
        }, {
          headers: { "Cache-Control": "public, max-age=120" }
        });

      } catch (error) {
        return Response.json({
          error: `Gagal mengambil berita: ${error.message}`
        }, { status: 502 });
      }
    }

    // Kalender ekonomi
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
          headers: { "Cache-Control": "public, max-age=300" }
        });

      } catch (error) {
        return Response.json({
          error: `Gagal mengambil kalender: ${error.message}`
        }, { status: 502 });
      }
    }

    return new Response("Not Found", { status: 404 });
  }
};
