import { User } from '../src/models/user.model';
import os from 'node:os';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { VershynaModel } from '../src/models/vershyna.model';

export const STARTUP_TIMEOUT_MS = 60_000;

let memoryServer: MongoMemoryServer | undefined;

export async function setupTestDB(): Promise<void> {
  memoryServer = await MongoMemoryServer.create();
  await mongoose.connect(memoryServer.getUri(), { runtimeAdapters: { os } });
  await Promise.all([VershynaModel.init(), User.init()]);
}

export async function teardownTestDB(): Promise<void> {
  await mongoose.disconnect();
  await memoryServer?.stop();
  memoryServer = undefined;
}

export async function clearCollection(): Promise<void> {
  await VershynaModel.deleteMany({});
}
