// Polite downloading: one request at a time, a pause between requests and a clear user agent.

const USER_AGENT = 'GdanskNaDzis/0.1 (hackathon project; event data collector)';
const DELAY_MS = 800;
const TIMEOUT_MS = 20_000;
const RETRIES = 2;

let lastRequest = 0;

export async function fetchText(url: string): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    const wait = lastRequest + DELAY_MS - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    lastRequest = Date.now();

    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, 'Accept-Language': 'pl' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.ok) return await response.text();
      if (response.status < 500 || attempt >= RETRIES) {
        throw new Error(`HTTP ${response.status} for ${url}`);
      }
    } catch (error) {
      if (attempt >= RETRIES) throw error;
    }
  }
}
