import { randomBytes } from 'node:crypto';

process.env.JWT_SECRET = randomBytes(32).toString('hex');
process.env.MONGOMS_VERSION = '8.0.12';
