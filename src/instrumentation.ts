const globalForKeepAlive = globalThis as unknown as {
  __himachalKeepAliveStarted?: boolean;
};

/**
 * Registers a lightweight periodic ping against Render's external HTTPS URL
 * (RENDER_EXTERNAL_URL / APP_URL) every 10 minutes in production so free-tier
 * instances stay warm while awake. Combined with an external cron (GitHub Actions
 * or cron-job.org), this prevents 15-minute idle spin-downs.
 */
export async function register() {
  if (
    process.env.NEXT_RUNTIME !== "nodejs" ||
    process.env.NODE_ENV !== "production" ||
    globalForKeepAlive.__himachalKeepAliveStarted
  ) {
    return;
  }

  const rawUrl = (
    process.env.RENDER_EXTERNAL_URL ||
    process.env.APP_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");

  if (!rawUrl.startsWith("https://")) {
    return;
  }

  globalForKeepAlive.__himachalKeepAliveStarted = true;
  const pingUrl = `${rawUrl}/api/ping`;

  const timer = setInterval(() => {
    fetch(pingUrl, {
      method: "GET",
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    }).catch(() => {
      // Ignore transient network errors; next interval retries
    });
  }, 10 * 60 * 1000);

  if (typeof timer.unref === "function") {
    timer.unref();
  }
}
