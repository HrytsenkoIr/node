import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Request, Response } from 'express';
import mongoose from 'mongoose';

interface PackageInfo {
  name: string;
  version: string;
}

const packageInfo = JSON.parse(
  readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8'),
) as PackageInfo;

export function healthCheck(_req: Request, res: Response): void {
  const state = mongoose.connection.readyState;
  const info = {
    db: mongoose.ConnectionStates[state],
    version: packageInfo.version,
    uptime: Math.round(process.uptime()),
  };
  if (state === mongoose.ConnectionStates.connected) {
    res.status(200).json({ status: 'ok', ...info });
    return;
  }
  res.status(503).json({ status: 'unavailable', ...info });
}
