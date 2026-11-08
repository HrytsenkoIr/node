import 'dotenv/config';
import mongoose from 'mongoose';
import app from './app';
import { connectDB } from './config/database';

const port = Number(process.env.PORT ?? 3000);

async function startServer(): Promise<void> {
  try {
    await connectDB();
    console.log('MongoDB підключено');
  } catch {
    console.error('Cannot connect to MongoDB');
    process.exit(1);
  }
  app.listen(port, () => {
    console.log(`Комора вершин слухає http://localhost:${port}/api/vershyny`);
  });
}

function shutdown(signal: NodeJS.Signals): void {
  console.log(`Отримано ${signal}, закриваю зʼєднання з MongoDB...`);
  mongoose.connection.close().then(
    () => process.exit(0),
    () => process.exit(1),
  );
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

void startServer();
