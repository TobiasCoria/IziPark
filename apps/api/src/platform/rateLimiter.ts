import { createHash, randomUUID } from "node:crypto";

const WINDOW_MS = 60_000;
const redisScript = `
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now - window)
if redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[3]) then return 0 end
redis.call('ZADD', KEYS[1], now, ARGV[4])
redis.call('PEXPIRE', KEYS[1], window)
return 1
`;

const localWindows = new Map<string, number[]>();

export class RateLimitStorageUnavailable extends Error {
  constructor() {
    super("Shared rate-limit storage is unavailable.");
    this.name = "RateLimitStorageUnavailable";
  }
}

/** Shared Redis counter for deployed instances; bounded in-memory window for local development. */
export async function allowApiRequest(
  namespace: string,
  identity: string,
  limit: number,
  now = Date.now(),
): Promise<boolean> {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(
    /\/$/,
    "",
  );
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (Boolean(redisUrl) !== Boolean(redisToken)) {
    throw new RateLimitStorageUnavailable();
  }

  const digest = createHash("sha256")
    .update(`${namespace}:${identity}`)
    .digest("hex");

  if (redisUrl && redisToken) {
    let response: Response;
    try {
      response = await fetch(redisUrl, {
        method: "POST",
        headers: {
          authorization: `Bearer ${redisToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify([
          "EVAL",
          redisScript,
          1,
          `izipark:api:limit:v1:${digest}`,
          now,
          WINDOW_MS,
          limit,
          randomUUID(),
        ]),
        signal: AbortSignal.timeout(2_500),
      });
    } catch {
      throw new RateLimitStorageUnavailable();
    }
    if (!response.ok) throw new RateLimitStorageUnavailable();
    let body: { result?: unknown };
    try {
      body = (await response.json()) as { result?: unknown };
    } catch {
      throw new RateLimitStorageUnavailable();
    }
    if (body.result !== 0 && body.result !== 1) {
      throw new RateLimitStorageUnavailable();
    }
    return body.result === 1;
  }

  const key = `local:${digest}`;
  const recent = (localWindows.get(key) ?? []).filter(
    (timestamp) => now - timestamp < WINDOW_MS,
  );
  if (recent.length >= limit) {
    localWindows.set(key, recent);
    return false;
  }
  recent.push(now);
  localWindows.set(key, recent);
  if (localWindows.size > 2_000) {
    for (const [candidate, timestamps] of localWindows) {
      if (!timestamps.some((timestamp) => now - timestamp < WINDOW_MS)) {
        localWindows.delete(candidate);
      }
    }
  }
  return true;
}
