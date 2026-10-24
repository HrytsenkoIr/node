import request from 'supertest';
import app from '../src/app';
import { CreateVershynaDto } from '../src/schemas/vershyna.schema';
import { resetStorage, findAll } from '../src/storage/vershyna';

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

async function seedVershyny(...vershyny: CreateVershynaDto[]): Promise<string[]> {
  const ids: string[] = [];
  for (const vershyna of vershyny) {
    const res = await request(app).post(BASE_URL).send(vershyna).expect(201);
    ids.push(res.body.id as string);
  }
  return ids;
}

beforeEach(() => {
  resetStorage();
});

describe('POST /api/vershyny', () => {
  it('створює вершину і повертає 201 з серверними полями', async () => {
    const res = await request(app).post(BASE_URL).send(hoverla).expect(201);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body).toMatchObject(hoverla);
    expect(res.body.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.body.createdAt).toBe(res.body.updatedAt);
  });

  it('підставляє складність за замовчуванням', async () => {
    const { skladnist: _skladnist, ...withoutSkladnist } = hoverla;
    const res = await request(app).post(BASE_URL).send(withoutSkladnist).expect(201);
    expect(res.body.skladnist).toBe('serednia');
  });

  it('обрізає пробіли в назві', async () => {
    const res = await request(app)
      .post(BASE_URL)
      .send({ ...hoverla, nazva: '   Говерла  ' })
      .expect(201);
    expect(res.body.nazva).toBe('Говерла');
  });

  it('повертає 400 з переліком полів для невалідних даних', async () => {
    const res = await request(app)
      .post(BASE_URL)
      .send({ nazva: '', vysota: 50, masyv: 'pamir' })
      .expect(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
    expect(Object.keys(res.body.fields)).toEqual(expect.arrayContaining(['nazva', 'vysota', 'masyv']));
  });

  it('повертає 400 для дробової висоти', async () => {
    const res = await request(app)
      .post(BASE_URL)
      .send({ ...hoverla, vysota: 2061.5 })
      .expect(400);
    expect(res.body.fields).toHaveProperty('vysota');
  });

  it('повертає 400 коли тіло відсутнє', async () => {
    const res = await request(app).post(BASE_URL).expect(400);
    expect(res.body.messages).toHaveLength(1);
  });

  it('повертає 400 для зламаного JSON', async () => {
    const res = await request(app)
      .post(BASE_URL)
      .set('Content-Type', 'application/json')
      .send('{"nazva": "Говерла",')
      .expect(400);
    expect(res.body.error).toBe('INVALID_JSON');
  });

  it('повертає 413 для завеликого JSON', async () => {
    await request(app)
      .post(BASE_URL)
      .send({ ...hoverla, opys: 'x'.repeat(128 * 1024) })
      .expect(413);
  });

  it('повертає 400 для опису довшого за 500 символів', async () => {
    const res = await request(app)
      .post(BASE_URL)
      .send({ ...hoverla, opys: 'x'.repeat(501) })
      .expect(400);
    expect(res.body.fields).toHaveProperty('opys');
  });
});

describe('GET /api/vershyny', () => {
  it('повертає порожній масив', async () => {
    const res = await request(app).get(BASE_URL).expect(200);
    expect(res.body).toEqual([]);
  });

  it('повертає всі вершини в порядку додавання', async () => {
    await seedVershyny(hoverla, syvulia, stii);
    const res = await request(app).get(BASE_URL).expect(200);
    expect(res.body.map((v: { nazva: string }) => v.nazva)).toEqual(['Говерла', 'Сивуля', 'Стій']);
  });

});

describe('GET /api/vershyny — фільтрація', () => {
  beforeEach(async () => {
    await seedVershyny(hoverla, syvulia, pip, stii);
  });

  it('фільтрує за масивом', async () => {
    const res = await request(app).get(BASE_URL).query({ masyv: 'chornohora' }).expect(200);
    expect(res.body.map((v: { nazva: string }) => v.nazva)).toEqual(['Говерла', 'Піп Іван Чорногірський']);
  });

  it('фільтрує за мінімальною висотою', async () => {
    const res = await request(app).get(BASE_URL).query({ minVysota: 2030 }).expect(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].nazva).toBe('Говерла');
  });

  it('фільтрує за максимальною висотою', async () => {
    const res = await request(app).get(BASE_URL).query({ maxVysota: 1836 }).expect(200);
    expect(res.body.map((v: { nazva: string }) => v.nazva)).toEqual(['Сивуля', 'Стій']);
  });

  it('шукає за частиною назви без урахування регістру', async () => {
    const res = await request(app).get(BASE_URL).query({ poshuk: 'ГОВЕР' }).expect(200);
    expect(res.body).toHaveLength(1);
  });

  it('комбінує кілька фільтрів', async () => {
    const res = await request(app)
      .get(BASE_URL)
      .query({ masyv: 'chornohora', minVysota: 2000, maxVysota: 2050, poshuk: 'іван' })
      .expect(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].nazva).toBe('Піп Іван Чорногірський');
  });

  it('повертає порожній список, коли нічого не підходить', async () => {
    const res = await request(app).get(BASE_URL).query({ masyv: 'gorgany', minVysota: 2000 }).expect(200);
    expect(res.body).toEqual([]);
  });

  it('повертає 400 для невідомого масиву', async () => {
    const res = await request(app).get(BASE_URL).query({ masyv: 'alpy' }).expect(400);
    expect(res.body.fields).toHaveProperty('masyv');
  });

  it('повертає 400 для нечислової висоти', async () => {
    const res = await request(app).get(BASE_URL).query({ minVysota: 'vysoko' }).expect(400);
    expect(res.body.fields).toHaveProperty('minVysota');
  });
});

describe('GET /api/vershyny/dvotysiachnyky', () => {
  it('повертає лише вершини від 2000 м, від найвищої', async () => {
    await seedVershyny(pip, syvulia, hoverla, stii);
    const res = await request(app).get(`${BASE_URL}/dvotysiachnyky`).expect(200);
    expect(res.body.map((v: { nazva: string }) => v.nazva)).toEqual(['Говерла', 'Піп Іван Чорногірський']);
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

  it('повертає 404 для неіснуючого id', async () => {
    const res = await request(app).get(`${BASE_URL}/nema-takoi`).expect(404);
    expect(res.body.error).toBe('NOT_FOUND');
  });
});

describe('PATCH /api/vershyny/:id', () => {
  it('частково оновлює вершину та змінює updatedAt', async () => {
    const [id] = await seedVershyny(hoverla);
    const max = await request(app).get(`${BASE_URL}/${id}`);
    await new Promise((r) => setTimeout(r, 5));
    const res = await request(app).patch(`${BASE_URL}/${id}`).send({ skladnist: 'skladna' }).expect(200);
    expect(res.body).toMatchObject({ ...hoverla, skladnist: 'skladna', id });
    expect(res.body.createdAt).toBe(max.body.createdAt);
    expect(new Date(res.body.updatedAt).getTime()).toBeGreaterThan(new Date(max.body.updatedAt).getTime());
  });

  it('повертає 400 для порожнього оновлення', async () => {
    const [id] = await seedVershyny(hoverla);
    const res = await request(app).patch(`${BASE_URL}/${id}`).send({}).expect(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
  });

  it('не дозволяє змінити id через тіло запиту', async () => {
    const [id] = await seedVershyny(hoverla);
    const res = await request(app).patch(`${BASE_URL}/${id}`).send({ id: 'chuzhyi' }).expect(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
  });

  it('повертає 400 для невалідного значення', async () => {
    const [id] = await seedVershyny(hoverla);
    const res = await request(app).patch(`${BASE_URL}/${id}`).send({ vysota: -5 }).expect(400);
    expect(res.body.fields).toHaveProperty('vysota');
  });

  it('повертає 404 для неіснуючого id', async () => {
    await request(app).patch(`${BASE_URL}/nema-takoi`).send({ vysota: 2000 }).expect(404);
  });
});

describe('DELETE /api/vershyny/:id', () => {
  it('видаляє вершину і повертає 204 без тіла', async () => {
    const [id] = await seedVershyny(hoverla);
    const res = await request(app).delete(`${BASE_URL}/${id}`).expect(204);
    expect(res.body).toEqual({});
    await request(app).get(`${BASE_URL}/${id}`).expect(404);
  });

  it('повертає 404 при повторному видаленні', async () => {
    const [id] = await seedVershyny(hoverla);
    await request(app).delete(`${BASE_URL}/${id}`).expect(204);
    await request(app).delete(`${BASE_URL}/${id}`).expect(404);
  });
});

describe('Загальні сценарії', () => {
  it('повертає 404 для невідомого маршруту', async () => {
    const res = await request(app).get('/api/nevidomo').expect(404);
    expect(res.body.error).toBe('ROUTE_NOT_FOUND');
  });

  it('повертає 500 для несподіваної помилки', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const brokenStringify = jest.spyOn(JSON, 'stringify').mockImplementationOnce(() => {
      throw new Error('бум');
    });
    const res = await request(app).get(BASE_URL).expect(500);
    brokenStringify.mockRestore();
    expect(res.body.error).toBe('INTERNAL_ERROR');
    errorSpy.mockRestore();
  });
});

describe('Сховище вершин', () => {
  it('без фільтрів повертає всі додані вершини', async () => {
    await seedVershyny(hoverla, syvulia);
    expect(findAll().map(peak => peak.nazva)).toEqual(['Говерла', 'Сивуля']);
  });
});
