import { delay, fetchUserProfiles, processInBatches, raceWithTimeout, retryOperation } from './asyncNabir';

async function main(): Promise<void> {
  console.log('Тест 1: Паралельне завантаження');
  console.time('fetchUserProfiles');
  const profiles = await fetchUserProfiles(['1', '2', '3', '4', '5']);
  console.timeEnd('fetchUserProfiles');
  console.log(`Завантажено ${profiles.length} профілів`);
  console.log(profiles);

  console.log('\nТест 2: Retry механізм');
  let counter = 0;
  const result = await retryOperation(async () => {
    counter++;
    if (counter < 2) throw new Error('Помилка');
    return 'Успіх!';
  }, 3);
  console.log(result);

  console.log('\nТест 3: Batch обробка');
  const numbers: number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const doubled = await processInBatches(numbers, 3, async (batch: number[]) => {
    await delay(50);
    return batch.map((n) => n * 2);
  });
  console.log('Оброблено:', doubled);

  console.log('\nТест 4: Timeout');
  const fastResult = await raceWithTimeout(delay(50).then(() => 'Готово'), 100);
  console.log(fastResult);
  try {
    await raceWithTimeout(delay(200), 100);
  } catch (err) {
    if (err instanceof Error) {
      console.error('Timeout:', err.message);
    }
  }
}

main().catch(console.error);
