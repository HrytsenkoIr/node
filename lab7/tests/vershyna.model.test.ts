import mongoose from 'mongoose';
import { startsWithUppercase, VershynaModel } from '../src/models/vershyna.model';
import { STARTUP_TIMEOUT_MS, clearCollection, setupTestDB, teardownTestDB } from './setup';

const hoverla = { ownerId: new mongoose.Types.ObjectId(), nazva: 'Говерла', vysota: 2061, masyv: 'chornohora' as const };

beforeAll(setupTestDB, STARTUP_TIMEOUT_MS);
afterEach(clearCollection);
afterAll(teardownTestDB);

async function validationPomylka(doc: InstanceType<typeof VershynaModel>): Promise<mongoose.Error.ValidationError | undefined> {
  return doc.validate().then(
    () => undefined,
    (err: mongoose.Error.ValidationError) => err,
  );
}

async function fieldPomylka(doc: InstanceType<typeof VershynaModel>, field: string): Promise<string | undefined> {
  return (await validationPomylka(doc))?.errors[field]?.message;
}

describe('VershynaModel — unit-тести моделі', () => {
  it('підставляє складність за замовчуванням', async () => {
    const doc = await VershynaModel.create(hoverla);
    expect(doc.skladnist).toBe('serednia');
  });

  it('автоматично виставляє createdAt та updatedAt', async () => {
    const doc = await VershynaModel.create(hoverla);
    expect(doc.createdAt).toBeInstanceOf(Date);
    expect(doc.updatedAt).toBeInstanceOf(Date);
    expect(doc.updatedAt.getTime()).toBe(doc.createdAt.getTime());
  });

  it('оновлює updatedAt при збереженні змін', async () => {
    const doc = await VershynaModel.create(hoverla);
    const firstUpdatedAt = doc.updatedAt.getTime();
    await new Promise((r) => setTimeout(r, 10));
    doc.skladnist = 'skladna';
    await doc.save();
    expect(doc.updatedAt.getTime()).toBeGreaterThan(firstUpdatedAt);
    expect(doc.createdAt.getTime()).toBe(firstUpdatedAt);
  });

  it('обрізає пробіли в назві', async () => {
    const doc = await VershynaModel.create({ ...hoverla, nazva: '  Говерла  ' });
    expect(doc.nazva).toBe('Говерла');
  });

  it('вимагає назву, висоту та масив', async () => {
    const doc = new VershynaModel({});
    const error = await validationPomylka(doc);
    expect(Object.keys(error?.errors ?? {})).toEqual(expect.arrayContaining(['nazva', 'vysota', 'masyv']));
    expect(error?.errors['nazva']?.message).toBe('Назва вершини обовʼязкова');
  });

  it('обмежує довжину назви й опису', async () => {
    const doc = new VershynaModel({ ...hoverla, nazva: `Г${'а'.repeat(100)}` });
    expect(await fieldPomylka(doc, 'nazva')).toBe('Максимум 100 символів');
    const zDovgymOpysom = new VershynaModel({ ...hoverla, opys: 'о'.repeat(501) });
    expect(await fieldPomylka(zDovgymOpysom, 'opys')).toBe('Максимум 500 символів');
  });

  it('кастомний валідатор відхиляє назву з малої літери', async () => {
    const doc = new VershynaModel({ ...hoverla, nazva: 'говерла' });
    expect(await fieldPomylka(doc, 'nazva')).toBe('Назва «говерла» має починатися з великої літери');
  });

  it('предикат startsWithUppercase розрізняє регістр', async () => {
    expect(startsWithUppercase('Петрос')).toBe(true);
    expect(startsWithUppercase('Hoverla')).toBe(true);
    expect(startsWithUppercase('петрос')).toBe(false);
    expect(startsWithUppercase('1 вершина')).toBe(false);
  });

  it('відхиляє дробову висоту', async () => {
    const doc = new VershynaModel({ ...hoverla, vysota: 2061.5 });
    expect(await fieldPomylka(doc, 'vysota')).toBe('Висота має бути цілим числом метрів');
  });

  it('перевіряє межі висоти', async () => {
    expect(await fieldPomylka(new VershynaModel({ ...hoverla, vysota: 99 }), 'vysota')).toBe(
      'Висота не може бути меншою за 100 м',
    );
    expect(await fieldPomylka(new VershynaModel({ ...hoverla, vysota: 9000 }), 'vysota')).toBe(
      'Висота не може перевищувати 8849 м',
    );
  });

  it('перевіряє перелік масивів та складностей', async () => {
    const doc = new VershynaModel({ ...hoverla, masyv: 'alpy', skladnist: 'ekstrym' });
    expect(await fieldPomylka(doc, 'masyv')).toBe('Невідомий масив «alpy»');
    expect(await fieldPomylka(doc, 'skladnist')).toBe('Невідома складність «ekstrym»');
  });

  it('віртуальне поле chyDvotysiachnyk обчислюється з висоти', async () => {
    expect(new VershynaModel(hoverla).chyDvotysiachnyk).toBe(true);
    expect(new VershynaModel({ ...hoverla, vysota: 2000 }).chyDvotysiachnyk).toBe(true);
    expect(new VershynaModel({ ...hoverla, vysota: 1999 }).chyDvotysiachnyk).toBe(false);
  });

  it('включає віртуальні поля в JSON і ховає _id та __v', async () => {
    const doc = await VershynaModel.create(hoverla);
    const json = doc.toJSON() as unknown as Record<string, unknown>;
    expect(json).toMatchObject({ id: doc.id, chyDvotysiachnyk: true });
    expect(json).not.toHaveProperty('_id');
    expect(json).not.toHaveProperty('__v');
  });

  it('не дозволяє дві вершини з однаковою назвою', async () => {
    await VershynaModel.create(hoverla);
    await expect(VershynaModel.create(hoverla)).rejects.toMatchObject({ code: 11000 });
  });

  it('зберігає документи в колекції vershyny', async () => {
    expect(VershynaModel.collection.collectionName).toBe('vershyny');
    expect(mongoose.connection.readyState).toBe(1);
  });
});
