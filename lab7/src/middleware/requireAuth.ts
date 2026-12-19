import type { RequestHandler } from 'express';
import { readToken } from '../tokens';

declare global {
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

export const requireAuth: RequestHandler = (req, res, next) => {
  const access = readToken(req.cookies.access_token, 'access');
  if (!access) {
    res.status(401).end();
    return;
  }
  req.userId = access.userId;
  next();
};
