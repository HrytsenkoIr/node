import { delay, fetchUserProfiles, processInBatches, raceWithTimeout, retryOperation, UserProfile } from '../src/asyncNabir';

let silentLog: jest.SpyInstance;
let errorSpy: jest.SpyInstance;

beforeEach(() => {
  silentLog = jest.spyOn(console, 'log').mockImplementation(() => {});
  errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('delay()', () => {
  it('завершується лише після заданих мілісекунд', async () => {
    jest.useFakeTimers();
    const done = jest.fn();
    const promise = delay(100).then(done);
    await jest.advanceTimersByTimeAsync(99);
    expect(done).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1);
    await promise;
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('резолвиться значенням undefined', async () => {
    jest.useFakeTimers();
    const promise = delay(0);
    await jest.advanceTimersByTimeAsync(0);
    await expect(promise).resolves.toBeUndefined();
  });
});

describe('fetchUserProfiles()', () => {
  it('повертає порожній масив для порожнього списку', async () => {
    await expect(fetchUserProfiles([])).resolves.toEqual([]);
  });

  it('зберігає порядок попри різний час відповіді', async () => {
    jest.spyOn(Math, 'random').mockReturnValueOnce(0.9).mockReturnValueOnce(0).mockReturnValueOnce(0.5);
    const profiles = await fetchUserProfiles(['3', '1', '2']);
    expect(profiles).toHaveLength(3);
    expect(profiles.map((p) => p.id)).toEqual(['3', '1', '2']);
  });

  it('формує імʼя та email у потрібному форматі', async () => {
    const [profile] = await fetchUserProfiles(['42']);
    expect(profile).toEqual<UserProfile>({ id: '42', name: 'User 42', email: 'user42@example.com' });
    expect(profile?.email).toContain('@example.com');
  });

  it('завантажує профілі паралельно, а не послідовно', async () => {
    jest.useFakeTimers();
    const profiles = fetchUserProfiles(['1', '2', '3', '4', '5']);
    await jest.advanceTimersByTimeAsync(150);
    await expect(profiles).resolves.toHaveLength(5);
  });
});

describe('retryOperation()', () => {
  it('повертає результат з першої спроби без повторів', async () => {
    const operation = jest.fn<Promise<number>, []>().mockResolvedValue(5);
    const result: number = await retryOperation(operation, 3);
    expect(result).toBe(5);
    expect(operation).toHaveBeenCalledTimes(1);
    expect(silentLog).toHaveBeenCalledWith('Спроба 1...');
  });

  it('досягає успіху після кількох невдач', async () => {
    jest.useFakeTimers();
    const operation = jest
      .fn<Promise<string>, []>()
      .mockRejectedValueOnce(new Error('Тимчасова помилка'))
      .mockRejectedValueOnce(new Error('Тимчасова помилка'))
      .mockResolvedValue('Успіх!');
    const promise = retryOperation(operation, 3);
    await jest.runAllTimersAsync();
    await expect(promise).resolves.toBe('Успіх!');
    expect(operation).toHaveBeenCalledTimes(3);
  });

  it('кидає останню помилку, коли спроби вичерпано', async () => {
    jest.useFakeTimers();
    const operation = jest.fn<Promise<never>, []>()
      .mockRejectedValueOnce(new Error('Перша помилка'))
      .mockRejectedValueOnce(new Error('Остання помилка'));
    const promise = retryOperation(operation, 2);
    const check = expect(promise).rejects.toThrow('Остання помилка');
    await jest.runAllTimersAsync();
    await check;
    expect(operation).toHaveBeenCalledTimes(2);
  });

  it('за замовчуванням робить 3 спроби', async () => {
    jest.useFakeTimers();
    const operation = jest.fn<Promise<never>, []>().mockRejectedValue(new Error('збій'));
    const promise = retryOperation(operation);
    const check = expect(promise).rejects.toThrow('збій');
    await jest.runAllTimersAsync();
    await check;
    expect(operation).toHaveBeenCalledTimes(3);
    expect(silentLog).toHaveBeenLastCalledWith('Спроба 3...');
  });

  it('чекає 100 мс між спробами', async () => {
    jest.useFakeTimers();
    const operation = jest
      .fn<Promise<string>, []>()
      .mockRejectedValueOnce(new Error('раз'))
      .mockResolvedValue('два');
    const promise = retryOperation(operation, 2);
    await jest.advanceTimersByTimeAsync(99);
    expect(operation).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1);
    await expect(promise).resolves.toBe('два');
    expect(operation).toHaveBeenCalledTimes(2);
  });
});

describe('processInBatches()', () => {
  it('коректно обробляє неповну останню партію', async () => {
    const numbers = [1, 2, 3, 4, 5];
    const processor = jest.fn(async (batch: number[]) => batch.map((n) => n * 2));
    const result = await processInBatches(numbers, 2, processor);
    expect(processor).toHaveBeenLastCalledWith([5]);
    expect(processor).toHaveBeenCalledTimes(3);
    expect(result).toEqual([2, 4, 6, 8, 10]);
  });

  it('подвоює всі числа, включно з першою партією', async () => {
    const processor = jest.fn(async (batch: number[]) => batch.map((n) => n * 2));
    const result: number[] = await processInBatches([1, 2, 3, 4, 5, 6, 7, 8], 3, processor);
    expect(result).toEqual([2, 4, 6, 8, 10, 12, 14, 16]);
    expect(processor).toHaveBeenCalledWith([1, 2, 3]);
  });

  it('обробляє партії послідовно та логує прогрес', async () => {
    const order: string[] = [];
    const processor = async (batch: number[]): Promise<number[]> => {
      order.push(`start-${batch[0]}`);
      await delay(5);
      order.push(`end-${batch[0]}`);
      return batch;
    };
    await processInBatches([1, 2, 3, 4, 5, 6], 2, processor);
    expect(order).toEqual(['start-1', 'end-1', 'start-3', 'end-3', 'start-5', 'end-5']);
    expect(silentLog).toHaveBeenCalledWith('Обробка партії 3/3...');
  });

  it('виводить тип результату з типу елементів, коли R не вказано', async () => {
    const result = await processInBatches(['a', 'b', 'c'], 1, async (b) => b.map((s) => s.toUpperCase()));
    const typeCheck: string[] = result;
    expect(typeCheck).toEqual(['A', 'B', 'C']);
  });

  it('повертає порожній масив для порожнього входу', async () => {
    const processor = jest.fn(async (b: number[]) => b);
    await expect(processInBatches([], 3, processor)).resolves.toEqual([]);
    expect(processor).not.toHaveBeenCalled();
  });

  it('перетворює числа на рядки в кожній партії', async () => {
    const labels: string[] = await processInBatches([1, 2, 3], 2, async batch => batch.map(String));
    expect(labels).toEqual(['1', '2', '3']);
  });

  it.each([0, -1, 1.5])('відхиляє розмір партії %s', async size => {
    await expect(processInBatches([1], size, async batch => batch)).rejects.toThrow(RangeError);
  });

  it('прокидає помилку процесора назовні', async () => {
    const processor = jest.fn<Promise<number[]>, [number[]]>().mockRejectedValue(new Error('партія зламалась'));
    await expect(processInBatches([1, 2, 3, 4], 2, processor)).rejects.toThrow('партія зламалась');
    expect(errorSpy).toHaveBeenCalled();
  });
});

describe('raceWithTimeout()', () => {
  it('повертає результат швидкого Promise', async () => {
    jest.useFakeTimers();
    const fastPromise = delay(50).then(() => 'Готово');
    const promise = raceWithTimeout(fastPromise, 100);
    await jest.advanceTimersByTimeAsync(65);
    await expect(promise).resolves.toBe('Готово');
  });

  it('кидає помилку таймауту для повільного Promise', async () => {
    jest.useFakeTimers();
    const slowPromise = delay(200).then(() => 'запізно');
    const promise = raceWithTimeout(slowPromise, 100);
    const check = expect(promise).rejects.toThrow('Operation timed out after 100ms');
    await jest.advanceTimersByTimeAsync(100);
    await check;
  });

  it('прибирає таймер після успіху', async () => {
    jest.useFakeTimers();
    await raceWithTimeout(Promise.resolve(42), 100);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('прокидає власну помилку вхідного Promise', async () => {
    await expect(raceWithTimeout(Promise.reject(new Error('власна')), 1000)).rejects.toThrow('власна');
  });
});
