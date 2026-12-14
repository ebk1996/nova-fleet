import Redis from "ioredis";

const redis = new Redis(
  process.env.VALKEY_URL || "redis://127.0.0.1:6379",
  {
    lazyConnect: true,
    connectTimeout: 3000,
    maxRetriesPerRequest: 1,
    retryStrategy: (times) => Math.min(times * 500, 5000)
  }
);

redis.on("error", (err) => {
  console.error("Valkey connection:", err.message);
});

export async function connectCache() {
  if (redis.status === "wait") {
    await redis.connect();
  }
  return redis;
}

export async function cacheGet<T = unknown>(key: string): Promise<T | null> {
  try {
    const client = await connectCache();
    const value = await client.get(key);
    return value === null ? null : JSON.parse(value) as T;
  } catch {
    return null;
  }
}

export async function cacheSet(
  key: string,
  value: unknown,
  ttlSeconds = 60
): Promise<boolean> {
  try {
    const client = await connectCache();
    await client.set(key, JSON.stringify(value), "EX", ttlSeconds);
    return true;
  } catch {
    return false;
  }
}

export async function cacheDelete(key: string): Promise<void> {
  try {
    const client = await connectCache();
    await client.del(key);
  } catch {
    // Cache failure must not destroy persistent application data.
  }
}

export async function cacheStatus(): Promise<string> {
  try {
    const client = await connectCache();
    await client.ping();
    return "connected";
  } catch {
    return "unavailable";
  }
}
