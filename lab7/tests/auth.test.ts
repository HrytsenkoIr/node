import request from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import app from '../src/app';
import { User } from '../src/models/user.model';
import { STARTUP_TIMEOUT_MS, setupTestDB, teardownTestDB } from './setup';

const base = '/api/vershyny';
const credentials = { email: 'hiker@example.com', password: 'hiking2026' };
const peak = { nazva: 'Петрос', vysota: 2020, masyv: 'chornohora' };

beforeAll(setupTestDB, STARTUP_TIMEOUT_MS);
afterAll(teardownTestDB);

async function signIn(email: string) {
  const data = { ...credentials, email };
  const user = await request(app).post('/auth/register').send(data).expect(201);
  const login = await request(app).post('/auth/login').send(data).expect(204);
  const cookies = login.get('Set-Cookie')!;
  return { id: user.body.id, cookies, access: cookies[0].split(';')[0], refresh: cookies[1].split(';')[0] };
}

describe('Реєстрація', () => {
  it('хешує пароль лише після його зміни й не повертає хеш', async () => {
    const res = await request(app).post('/auth/register').send(credentials).expect(201);
    expect(Object.keys(res.body).sort()).toEqual(['createdAt', 'email', 'id']);
    const user = await User.findById(res.body.id).select('+password').orFail();
    const hash = user.password;
    expect(await bcrypt.compare(credentials.password, hash)).toBe(true);
    await user.save();
    expect(user.password).toBe(hash);
    user.password = 'different-password';
    await user.save();
    expect(await bcrypt.compare('different-password', user.password)).toBe(true);
  });

  it('не реєструє ту саму адресу двічі', async () => {
    const data = { ...credentials, email: 'repeat@example.com' };
    await request(app).post('/auth/register').send(data).expect(201);
    const res = await request(app).post('/auth/register').send({ ...data, email: ' REPEAT@example.com ' }).expect(409);
    expect(res.body.message).toMatch(/зареєстровано/);
  });

  it.each([{ email: 'oops' }, { password: 'short' }, { password: 'я'.repeat(37) }])(
    'відхиляє некоректні дані %j', async changes => {
      await request(app).post('/auth/register').send({ ...credentials, ...changes }).expect(400);
    },
  );
});

describe('Вхід і сесії', () => {
  it('однаково відповідає на невідому адресу і хибний пароль', async () => {
    const email = 'login@example.com';
    await request(app).post('/auth/register').send({ ...credentials, email }).expect(201);
    for (const address of [email, 'unknown@example.com']) {
      const res = await request(app).post('/auth/login').send({ email: address, password: 'wrong' }).expect(401);
      expect(res.text).toBe('');
      expect(res.get('Set-Cookie')).toBeUndefined();
    }
  });

  it('видає захищені cookies та замінює обидва токени при оновленні', async () => {
    const data = { ...credentials, email: 'tokens@example.com' };
    await request(app).post('/auth/register').send(data).expect(201);
    const login = await request(app).post('/auth/login').send(data).expect(204);
    const old = login.get('Set-Cookie')!.map(c => c.split(';')[0]);
    const refresh = () => request(app).post('/auth/refresh').set('Cookie', old[1]);
    const next = await refresh().expect(204);
    for (const res of [login, next]) {
      expect(res.text).toBe('');
      expect(res.get('Cache-Control')).toBe('no-store');
      const cookies = res.get('Set-Cookie')!;
      expect(cookies).toHaveLength(2);
      expect(cookies[0]).toMatch(/^access_token=/);
      expect(cookies[1]).toMatch(/^refresh_token=/);
      for (const cookie of cookies) {
        expect(cookie).toContain('HttpOnly');
        expect(cookie).toContain('Secure');
        expect(cookie).toContain('SameSite=Strict');
      }
    }
    const updated = next.get('Set-Cookie')!.map(c => c.split(';')[0]);
    expect(updated[0]).not.toBe(old[0]);
    expect(updated[1]).not.toBe(old[1]);
    await refresh().expect(401);
    await request(app).post('/auth/refresh').set('Cookie', updated[1]).expect(204);
  });

  it('не приймає один тип токена замість іншого', async () => {
    const { access, refresh } = await signIn('swap@example.com');
    await request(app).post('/auth/refresh').expect(401);
    await request(app).post('/auth/refresh').set('Cookie', access.replace('access_', 'refresh_')).expect(401);
    await request(app).post(base).set('Cookie', refresh.replace('refresh_', 'access_')).send(peak).expect(401);
  });

  it('очищає cookies і скасовує оновлення після виходу', async () => {
    const { refresh } = await signIn('logout@example.com');
    const res = await request(app).post('/auth/logout').set('Cookie', refresh).expect(204);
    expect(res.get('Set-Cookie')!.map(c => c.split(';')[0])).toEqual(['access_token=', 'refresh_token=']);
    await request(app).post('/auth/refresh').set('Cookie', refresh).expect(401);
    await request(app).post('/auth/logout').expect(204);
  });
});

describe('Доступ до вершин', () => {
  it('залишає читання публічним, але вимагає вхід для всіх змін', async () => {
    await request(app).get(base).expect(200);
    await request(app).post(base).send(peak).expect(401);
    await request(app).put(base + '/123').expect(401);
    await request(app).patch(base + '/123').expect(401);
    await request(app).delete(base + '/123').expect(401);
  });

  it('відхиляє підроблений, неповний і прострочений токени', async () => {
    const secret = process.env.JWT_SECRET!;
    const payload = { sub: 'abc', aud: 'access', jti: 'example' };
    for (const token of ['bad', jwt.sign(payload, secret), jwt.sign(payload, secret, { expiresIn: -5 })]) {
      await request(app).post(base).set('Cookie', 'access_token=' + token).send(peak).expect(401);
    }
  });

  it('бере власника з токена і дозволяє лише йому замінити чи видалити запис', async () => {
    const owner = await signIn('owner@example.com');
    const other = await signIn('guest@example.com');
    const created = await request(app).post(base).set('Cookie', owner.access)
      .send({ ...peak, opys: 'Опис', ownerId: other.id }).expect(201);
    expect(created.body.ownerId).toBe(owner.id);
    const url = base + '/' + created.body.id;
    await request(app).put(url).set('Cookie', other.access).send(peak).expect(403);
    await request(app).patch(url).set('Cookie', other.access).send({ vysota: 1000 }).expect(403);
    await request(app).delete(url).set('Cookie', other.access).expect(403);
    await request(app).put(url).set('Cookie', owner.access).send({ vysota: 1000 }).expect(400);
    const changed = await request(app).put(url).set('Cookie', owner.access)
      .send({ ...peak, vysota: 2021, ownerId: other.id }).expect(200);
    expect(changed.body).toMatchObject({ ownerId: owner.id, vysota: 2021 });
    expect(changed.body).not.toHaveProperty('opys');
    await request(app).delete(url).set('Cookie', owner.access).expect(204);
    await request(app).get(url).expect(404);
  });
});

