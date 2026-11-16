import request from 'supertest';
import app from '../src/app';
import { STARTUP_TIMEOUT_MS, clearCollection, setupTestDB, teardownTestDB } from './setup';

const appVersion = (require('../package.json') as { version: string }).version;

describe('GET /health без підключення до MongoDB', () => {
  it('повертає 503 без бази даних', async () => {
    const res = await request(app).get('/health').expect(503);
    expect(res.body).toMatchObject({ status: 'unavailable', db: 'disconnected', version: appVersion });
  });
});

describe('GET /health з підключеною MongoDB', () => {
  beforeAll(setupTestDB, STARTUP_TIMEOUT_MS);
  afterEach(clearCollection);
  afterAll(teardownTestDB);

  it('повертає 200 зі станом БД та версією застосунку', async () => {
    const res = await request(app).get('/health').expect(200);
    expect(res.body).toMatchObject({ status: 'ok', db: 'connected', version: appVersion });
    expect(res.body.uptime).toEqual(expect.any(Number));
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
