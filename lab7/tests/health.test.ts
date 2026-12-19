import { hostname } from 'node:os';
import request from 'supertest';
import app from '../src/app';
import { STARTUP_TIMEOUT_MS, clearCollection, setupTestDB, teardownTestDB } from './setup';

const packageInfo = require('../package.json') as { name: string; version: string };

describe('GET /health без підключення до MongoDB', () => {
  it('повертає 503 без бази даних', async () => {
    const res = await request(app).get('/health').expect(503);
    expect(res.body).toMatchObject({
      status: 'unavailable',
      db: 'disconnected',
      name: packageInfo.name,
      version: packageInfo.version,
    });
  });
});

describe('GET /health з підключеною MongoDB', () => {
  const originalInstance = process.env.INSTANCE_ID;

  beforeAll(setupTestDB, STARTUP_TIMEOUT_MS);
  afterEach(clearCollection);
  afterAll(teardownTestDB);
  afterEach(() => {
    if (originalInstance === undefined) {
      delete process.env.INSTANCE_ID;
    } else {
      process.env.INSTANCE_ID = originalInstance;
    }
  });

  it('повертає 200 з назвою, версією та інстансом', async () => {
    delete process.env.INSTANCE_ID;
    const res = await request(app).get('/health').expect(200);
    expect(res.body).toMatchObject({
      status: 'ok',
      db: 'connected',
      name: packageInfo.name,
      version: packageInfo.version,
      instance: hostname(),
    });
  });

  it('бере ідентифікатор інстансу Clever Cloud з INSTANCE_ID', async () => {
    process.env.INSTANCE_ID = 'inst-varshava-01';
    const res = await request(app).get('/health').expect(200);
    expect(res.body.instance).toBe('inst-varshava-01');
  });

  it('працює до всіх інших middleware, без CORS і парсера тіла', async () => {
    const res = await request(app)
      .get('/health')
      .set('Origin', 'http://example.ua')
      .set('Content-Type', 'application/json')
      .send('{зламаний json')
      .expect(200);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});
