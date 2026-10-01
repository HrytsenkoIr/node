export interface UserProfile {
  id: string;
  name: string;
  email: string;
}

const RETRY_PAUSE_MS = 100;

export function delay(ms: number): Promise<void> {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}

function randomDelay(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

async function loadProfile(id: string): Promise<UserProfile> {
  await delay(randomDelay(50, 150));
  return {
    id,
    name: `User ${id}`,
    email: `user${id}@example.com`,
  };
}

export async function fetchUserProfiles(userIds: string[]): Promise<UserProfile[]> {
  return Promise.all(userIds.map(loadProfile));
}

export async function retryOperation(
  operation: () => Promise<unknown>,
  maxRetries: number = 3,
): Promise<unknown> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    console.log(`Спроба ${attempt}...`);
    try {
      return await operation();
    } catch (error: unknown) {
      lastError = error;
      if (attempt < maxRetries) {
        await delay(RETRY_PAUSE_MS);
      }
    }
  }
  throw lastError;
}

export async function processInBatches(
  items: number[],
  batchSize: number,
  processor: (batch: number[]) => Promise<number[]>,
): Promise<number[]> {
  if (!Number.isInteger(batchSize) || batchSize < 1) {
    throw new RangeError('Розмір партії має бути додатним цілим числом');
  }

  const results: number[] = [];
  const batchCount: number = Math.ceil(items.length / batchSize);
  for (let idx = 0; idx < batchCount; idx++) {
    console.log(`Обробка партії ${idx + 1}/${batchCount}...`);
    const batch: number[] = items.slice(idx * batchSize, (idx + 1) * batchSize);
    try {
      const processed = await processor(batch);
      results.push(...processed);
    } catch (error: unknown) {
      console.error(`Партія ${idx + 1} впала:`, error);
      throw error;
    }
  }
  return results;
}

export async function raceWithTimeout(
  promise: Promise<unknown>,
  timeoutMs: number,
): Promise<unknown> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      const err = new Error(`Operation timed out after ${timeoutMs}ms`);
      reject(err);
    }, timeoutMs);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
