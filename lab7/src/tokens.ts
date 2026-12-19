import { randomUUID } from 'node:crypto';
import type { Response } from 'express';
import jwt from 'jsonwebtoken';
import { Session } from './models/session.model';

const secret = process.env.JWT_SECRET;
if (!secret) throw new Error('Не задано JWT_SECRET');

const accessSeconds = 15 * 60;
const refreshSeconds = 30 * 24 * 60 * 60;
const cookieOptions = { httpOnly: true, secure: true, sameSite: 'strict', path: '/' } as const;

export function readToken(token: string, kind: 'access' | 'refresh') {
  try {
    const payload = jwt.verify(token, secret!, { algorithms: ['HS256'], audience: kind });
    if (typeof payload === 'object' && payload.sub && payload.jti && payload.exp) {
      return { userId: payload.sub, tokenId: payload.jti };
    }
  } catch {
    return null;
  }
  return null;
}

export async function issueTokens(res: Response, userId: string) {
  const refreshId = randomUUID();
  const access = jwt.sign({}, secret!, {
    subject: userId, audience: 'access', jwtid: randomUUID(), expiresIn: accessSeconds,
  });
  const refresh = jwt.sign({}, secret!, {
    subject: userId, audience: 'refresh', jwtid: refreshId, expiresIn: refreshSeconds,
  });
  await Session.create({ userId, refreshId, expiresAt: new Date(Date.now() + refreshSeconds * 1000) });
  res.set('Cache-Control', 'no-store');
  res.cookie('access_token', access, { ...cookieOptions, maxAge: accessSeconds * 1000 });
  res.cookie('refresh_token', refresh, { ...cookieOptions, maxAge: refreshSeconds * 1000 });
  res.status(204).end();
}

export function clearTokens(res: Response) {
  res.clearCookie('access_token', cookieOptions);
  res.clearCookie('refresh_token', cookieOptions);
  res.status(204).end();
}
