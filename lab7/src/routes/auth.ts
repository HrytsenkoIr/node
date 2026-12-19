import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { validateBody } from '../middleware/validateBody';
import { User } from '../models/user.model';
import { Session } from '../models/session.model';
import { clearTokens, issueTokens, readToken } from '../tokens';

const auth = Router();
const email = z.string().trim().toLowerCase().pipe(z.email());
const password = z.string().refine(value => !bcrypt.truncates(value), 'Пароль перевищує 72 байти');
const registration = z.object({ email, password: z.string().min(8).pipe(password) });
const login = z.object({ email, password });

auth.post('/register', validateBody(registration), async (req, res) => {
  const user = await User.create(req.body);
  res.status(201).json({ id: user.id, email: user.email, createdAt: user.createdAt });
});

auth.post('/login', validateBody(login), async (req, res) => {
  const user = await User.findOne({ email: req.body.email }).select('+password');
  if (!user || !(await bcrypt.compare(req.body.password, user.password))) {
    res.status(401).end();
    return;
  }
  await issueTokens(res, user.id);
});

auth.post('/refresh', async (req, res) => {
  const token = readToken(req.cookies.refresh_token, 'refresh');
  if (!token) {
    res.status(401).end();
    return;
  }

  const session = await Session.findOneAndDelete({ refreshId: token.tokenId, userId: token.userId });
  if (!session) {
    res.status(401).end();
    return;
  }
  await issueTokens(res, token.userId);
});

auth.post('/logout', async (req, res) => {
  const token = readToken(req.cookies.refresh_token, 'refresh');
  if (token) await Session.deleteOne({ refreshId: token.tokenId });
  clearTokens(res);
});

export default auth;
