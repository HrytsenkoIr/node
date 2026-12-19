import mongoose from 'mongoose';
import request from 'supertest';
import app from '../src/app';
import { VershynaModel } from '../src/models/vershyna.model';
import { CreateVershynaDto } from '../src/schemas/vershyna.schema';
import { STARTUP_TIMEOUT_MS, clearCollection, setupTestDB, teardownTestDB } from './setup';

const BASE_URL = '/api/vershyny';

const hoverla: CreateVershynaDto = {
  nazva: 'Говерла',
  opys: 'Найвища точка України',
  vysota: 2061,
  masyv: 'chornohora',
  skladnist: 'serednia',
};
const syvulia: CreateVershynaDto = { nazva: 'Сивуля', vysota: 1836, masyv: 'gorgany', skladnist: 'skladna' };
const pip: CreateVershynaDto = { nazva: 'Піп Іван Чорногірський', vysota: 2028, masyv: 'chornohora', skladnist: 'skladna' };
const stii: CreateVershynaDto = { nazva: 'Стій', vysota: 1681, masyv: 'borzhava', skladnist: 'lehka' };
const bliznytsia: CreateVershynaDto = { nazva: 'Близниця', vysota: 1881, masyv: 'svydovets', skladnist: 'serednia' };

type ShortVershyna = { nazva: string };
const nazvy = (spysok: ShortVershyna[]): string[] => spysok.map((v) => v.nazva);
const randomObjectId = (): string => new mongoose.Types.ObjectId().toString();

async function seedVershyny(...vershyny: CreateVershynaDto[]): Promise<string[]> {
  const ids: string[] = [];
  for (const vershyna of vershyny) {
    const res = await request(app).post(BASE_URL).set('Cookie', cookie).send(vershyna).expect(201);
    ids.push(res.body.id as string);
  }
  return ids;
}

let cookie: string;

beforeAll(async () => {
  await setupTestDB();
  const credentials = { email: 'owner@example.com', password: 'mountains123' };
  await request(app).post('/auth/register').send(credentials).expect(201);
  const login = await request(app).post('/auth/login').send(credentials).expect(204);
  cookie = login.headers['set-cookie'][0].split(';')[0];
}, STARTUP_TIMEOUT_MS);
afterEach(clearCollection);
afterAll(teardownTestDB);

describe('POST /api/vershyny', () => {
  it('створює вершину і повертає 201 з серверними полями', async () => {
    const res = await request(app).post(BASE_URL).set('Cookie', cookie).send(hoverla).expect(201);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body).toMatchObject({ ...hoverla, chyDvotysiachnyk: true });
    expect(res.body.id).toMatch(/^[0-9a-f]{24}$/);
    expect(res.body).not.toHaveProperty('_id');
    expect(res.body.createdAt).toBe(res.body.updatedAt);
    await expect(VershynaModel.countDocuments()).resolves.toBe(1);
  });

  it('підставляє складність за замовчуванням', async () => {
    const { skladnist: _skladnist, ...withoutSkladnist } = hoverla;
    const res = await request(app).post(BASE_URL).set('Cookie', cookie).send(withoutSkladnist).expect(201);
    expect(res.body.skladnist).toBe('serednia');
  });

  it('повертає 400 з переліком полів від Zod', async () => {
    const res = await request(app).post(BASE_URL).set('Cookie', cookie).send({ nazva: '', vysota: 50, masyv: 'pamir' }).expect(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
    expect(Object.keys(res.body.fields)).toEqual(expect.arrayContaining(['nazva', 'vysota', 'masyv']));
  });

  it('повертає 400 коли тіло відсутнє', async () => {
    const res = await request(app).post(BASE_URL).set('Cookie', cookie).expect(400);
    expect(res.body.messages).toHaveLength(1);
  });

  it('повертає 400 від Mongoose, коли Zod пропустив, а схема БД — ні', async () => {
    const res = await request(app).post(BASE_URL).set('Cookie', cookie).send({ ...hoverla, nazva: 'говерла' }).expect(400);
    expect(res.body.error).toBe('DB_VALIDATION_ERROR');
    expect(res.body.fields.nazva).toMatch(/великої літери/);
    await expect(VershynaModel.countDocuments()).resolves.toBe(0);
  });

  it('повертає 409 для дубліката назви', async () => {
    await seedVershyny(hoverla);
    const res = await request(app).post(BASE_URL).set('Cookie', cookie).send(hoverla).expect(409);
    expect(res.body).toEqual({ error: 'DUPLICATE_KEY', fields: { nazva: 'Говерла' } });
  });

  it('повертає 400 для зламаного JSON', async () => {
    const res = await request(app)
      .post(BASE_URL).set('Cookie', cookie)
      .set('Content-Type', 'application/json')
      .send('{"nazva": "Говерла",')
      .expect(400);
    expect(res.body.error).toBe('INVALID_JSON');
  });

  it('повертає 413 для завеликого JSON', async () => {
    await request(app)
      .post(BASE_URL).set('Cookie', cookie)
      .send({ ...hoverla, opys: 'x'.repeat(128 * 1024) })
      .expect(413);
  });
});

describe('GET /api/vershyny', () => {
  it('повертає обʼєкт з data та pagination для порожньої колекції', async () => {
    const res = await request(app).get(BASE_URL).expect(200);
    expect(res.body).toEqual({ data: [], pagination: { page: 1, limit: 10, total: 0, pages: 0 } });
  });

  it('за замовчуванням сортує за назвою', async () => {
    await seedVershyny(hoverla, syvulia, stii);
    const res = await request(app).get(BASE_URL).expect(200);
    expect(nazvy(res.body.data)).toEqual(['Говерла', 'Сивуля', 'Стій']);
  });

});

describe('GET /api/vershyny — фільтрація', () => {
  beforeEach(async () => {
    await seedVershyny(hoverla, syvulia, pip, stii);
  });

  it('фільтрує за одним масивом', async () => {
    const res = await request(app).get(BASE_URL).query({ masyv: 'chornohora' }).expect(200);
    expect(nazvy(res.body.data)).toEqual(['Говерла', 'Піп Іван Чорногірський']);
    expect(res.body.pagination.total).toBe(2);
  });

  it('фільтрує за переліком масивів через кому', async () => {
    const res = await request(app).get(BASE_URL).query({ masyv: 'gorgany,borzhava' }).expect(200);
    expect(nazvy(res.body.data)).toEqual(['Сивуля', 'Стій']);
  });

  it('фільтрує за мінімальною висотою', async () => {
    const res = await request(app).get(BASE_URL).query({ minVysota: 2030 }).expect(200);
    expect(nazvy(res.body.data)).toEqual(['Говерла']);
  });

  it('фільтрує за максимальною висотою', async () => {
    const res = await request(app).get(BASE_URL).query({ maxVysota: 1836 }).expect(200);
    expect(nazvy(res.body.data)).toEqual(['Сивуля', 'Стій']);
  });

  it('шукає за частиною назви без урахування регістру', async () => {
    const res = await request(app).get(BASE_URL).query({ poshuk: 'ГОВЕР' }).expect(200);
    expect(nazvy(res.body.data)).toEqual(['Говерла']);
  });

  it('екранує спецсимволи регулярних виразів у пошуку', async () => {
    const res = await request(app).get(BASE_URL).query({ poshuk: 'Піп (' }).expect(200);
    expect(res.body.data).toEqual([]);
  });

  it('комбінує всі фільтри', async () => {
    const res = await request(app)
      .get(BASE_URL)
      .query({ masyv: 'chornohora', minVysota: 2000, maxVysota: 2050, poshuk: 'іван' })
      .expect(200);
    expect(nazvy(res.body.data)).toEqual(['Піп Іван Чорногірський']);
  });

  it('повертає 400 для невідомого масиву в переліку', async () => {
    const res = await request(app).get(BASE_URL).query({ masyv: 'gorgany,alpy' }).expect(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
    expect(Object.keys(res.body.fields)[0]).toMatch(/^masyv/);
  });

  it('повертає 400 для нечислової висоти', async () => {
    const res = await request(app).get(BASE_URL).query({ minVysota: 'vysoko' }).expect(400);
    expect(res.body.fields).toHaveProperty('minVysota');
  });
});

describe('GET /api/vershyny — сортування', () => {
  beforeEach(async () => {
    await seedVershyny(hoverla, syvulia, pip, stii);
  });

  it('сортує за висотою за зростанням', async () => {
    const res = await request(app).get(BASE_URL).query({ sort: 'vysota' }).expect(200);
    expect(nazvy(res.body.data)).toEqual(['Стій', 'Сивуля', 'Піп Іван Чорногірський', 'Говерла']);
  });

  it('сортує за висотою за спаданням через мінус', async () => {
    const res = await request(app).get(BASE_URL).query({ sort: '-vysota' }).expect(200);
    expect(nazvy(res.body.data)).toEqual(['Говерла', 'Піп Іван Чорногірський', 'Сивуля', 'Стій']);
  });

  it('сортує за назвою', async () => {
    const res = await request(app).get(BASE_URL).query({ sort: 'nazva' }).expect(200);
    expect(nazvy(res.body.data)).toEqual(['Говерла', 'Піп Іван Чорногірський', 'Сивуля', 'Стій']);
  });

  it('сортує від найстаріших за createdAt', async () => {
    const res = await request(app).get(BASE_URL).query({ sort: 'createdAt' }).expect(200);
    expect(nazvy(res.body.data)).toEqual(['Говерла', 'Сивуля', 'Піп Іван Чорногірський', 'Стій']);
  });

  it('повертає 400 для невідомого поля сортування', async () => {
    const res = await request(app).get(BASE_URL).query({ sort: 'opys' }).expect(400);
    expect(res.body.fields).toHaveProperty('sort');
  });
});

describe('GET /api/vershyny — пагінація', () => {
  beforeEach(async () => {
    await seedVershyny(hoverla, syvulia, pip, stii, bliznytsia);
  });

  it('віддає потрібну сторінку з метаданими', async () => {
    const res = await request(app).get(BASE_URL).query({ sort: '-vysota', page: 2, limit: 2 }).expect(200);
    expect(nazvy(res.body.data)).toEqual(['Близниця', 'Сивуля']);
    expect(res.body.pagination).toEqual({ page: 2, limit: 2, total: 5, pages: 3 });
  });

  it('віддає неповну останню сторінку', async () => {
    const res = await request(app).get(BASE_URL).query({ sort: '-vysota', page: 3, limit: 2 }).expect(200);
    expect(nazvy(res.body.data)).toEqual(['Стій']);
  });

  it('повертає порожню сторінку за межами діапазону', async () => {
    const res = await request(app).get(BASE_URL).query({ page: 10, limit: 2 }).expect(200);
    expect(res.body.data).toEqual([]);
    expect(res.body.pagination.total).toBe(5);
  });

  it('сторінки не перетинаються при однакових значеннях поля сортування', async () => {
    await clearCollection();
    const sameHeight = Array.from({ length: 6 }, (_, i) => ({ ...stii, nazva: `Вершина ${i}` }));
    await seedVershyny(...sameHeight);
    const page1 = await request(app).get(BASE_URL).query({ sort: 'vysota', page: 1, limit: 3 });
    const page2 = await request(app).get(BASE_URL).query({ sort: 'vysota', page: 2, limit: 3 });
    const allNames = [...nazvy(page1.body.data), ...nazvy(page2.body.data)];
    expect(new Set(allNames).size).toBe(6);
  });

  it('повертає 400 для limit понад 100 та page менше 1', async () => {
    await request(app).get(BASE_URL).query({ limit: 101 }).expect(400);
    await request(app).get(BASE_URL).query({ page: 0 }).expect(400);
  });
});

describe('GET /api/vershyny/dvotysiachnyky', () => {
  it('повертає лише вершини від 2000 м, від найвищої', async () => {
    await seedVershyny(pip, syvulia, hoverla, stii);
    const res = await request(app).get(`${BASE_URL}/dvotysiachnyky`).expect(200);
    expect(nazvy(res.body)).toEqual(['Говерла', 'Піп Іван Чорногірський']);
    expect(res.body.every((v: { chyDvotysiachnyk: boolean }) => v.chyDvotysiachnyk)).toBe(true);
  });

  it('повертає порожній масив, якщо двотисячників немає', async () => {
    await seedVershyny(stii);
    const res = await request(app).get(`${BASE_URL}/dvotysiachnyky`).expect(200);
    expect(res.body).toEqual([]);
  });
});

describe('GET /api/vershyny/:id', () => {
  it('повертає вершину за id', async () => {
    const [id] = await seedVershyny(hoverla);
    const res = await request(app).get(`${BASE_URL}/${id}`).expect(200);
    expect(res.body).toMatchObject({ ...hoverla, id });
  });

  it('повертає 404 для валідного, але неіснуючого ObjectId', async () => {
    const res = await request(app).get(`${BASE_URL}/${randomObjectId()}`).expect(404);
    expect(res.body.error).toBe('NOT_FOUND');
  });

  it('повертає 400 INVALID_ID для невалідного формату id', async () => {
    const res = await request(app).get(`${BASE_URL}/abc`).expect(400);
    expect(res.body.error).toBe('INVALID_ID');
  });
});

describe('PATCH /api/vershyny/:id', () => {
  it('частково оновлює вершину та змінює updatedAt', async () => {
    const [id] = await seedVershyny(hoverla);
    const max = await request(app).get(`${BASE_URL}/${id}`);
    await new Promise((r) => setTimeout(r, 10));
    const res = await request(app).patch(`${BASE_URL}/${id}`).set('Cookie', cookie).send({ vysota: 1999 }).expect(200);
    expect(res.body).toMatchObject({ ...hoverla, vysota: 1999, chyDvotysiachnyk: false, id });
    expect(res.body.createdAt).toBe(max.body.createdAt);
    expect(new Date(res.body.updatedAt).getTime()).toBeGreaterThan(new Date(max.body.updatedAt).getTime());
  });

  it('повертає 400 для порожнього оновлення', async () => {
    const [id] = await seedVershyny(hoverla);
    const res = await request(app).patch(`${BASE_URL}/${id}`).set('Cookie', cookie).send({}).expect(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
  });

  it('запускає валідатори схеми Mongoose при оновленні', async () => {
    const [id] = await seedVershyny(hoverla);
    const res = await request(app).patch(`${BASE_URL}/${id}`).set('Cookie', cookie).send({ nazva: 'мала літера' }).expect(400);
    expect(res.body.error).toBe('DB_VALIDATION_ERROR');
  });

  it('повертає 409, якщо нова назва вже зайнята', async () => {
    const [, idSyvuli] = await seedVershyny(hoverla, syvulia);
    const res = await request(app).patch(`${BASE_URL}/${idSyvuli}`).set('Cookie', cookie).send({ nazva: 'Говерла' }).expect(409);
    expect(res.body.error).toBe('DUPLICATE_KEY');
  });

  it('повертає 404 для неіснуючого ObjectId', async () => {
    await request(app).patch(`${BASE_URL}/${randomObjectId()}`).set('Cookie', cookie).send({ vysota: 2000 }).expect(404);
  });

  it('повертає 400 для невалідного формату id', async () => {
    const res = await request(app).patch(`${BASE_URL}/123`).set('Cookie', cookie).send({ vysota: 2000 }).expect(400);
    expect(res.body).toMatchObject({ error: 'INVALID_ID' });
  });
});

describe('DELETE /api/vershyny/:id', () => {
  it('видаляє вершину і повертає 204 без тіла', async () => {
    const [id] = await seedVershyny(hoverla);
    const res = await request(app).delete(`${BASE_URL}/${id}`).set('Cookie', cookie).expect(204);
    expect(res.body).toEqual({});
    await expect(VershynaModel.findById(id)).resolves.toBeNull();
  });

  it('повертає 404 при повторному видаленні', async () => {
    const [id] = await seedVershyny(hoverla);
    await request(app).delete(`${BASE_URL}/${id}`).set('Cookie', cookie).expect(204);
    await request(app).delete(`${BASE_URL}/${id}`).set('Cookie', cookie).expect(404);
  });

  it('повертає 400 для невалідного формату id', async () => {
    const res = await request(app).delete(`${BASE_URL}/zla-adresa`).set('Cookie', cookie).expect(400);
    expect(res.body.error).toBe('INVALID_ID');
  });
});

describe('Загальні сценарії', () => {
  it('повертає 404 для невідомого маршруту', async () => {
    const res = await request(app).get('/api/nevidomo').expect(404);
    expect(res.body.error).toBe('ROUTE_NOT_FOUND');
  });

  it('повертає 500 для несподіваної помилки бази', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const dbCrash = jest.spyOn(VershynaModel, 'findById').mockRejectedValueOnce(new Error('диск згорів'));
    const res = await request(app).get(`${BASE_URL}/${randomObjectId()}`).expect(500);
    expect(res.body).toEqual({ error: 'INTERNAL_ERROR', message: 'Щось пішло не так на сервері' });
    expect(errorSpy).toHaveBeenCalled();
    dbCrash.mockRestore();
    errorSpy.mockRestore();
  });
});
