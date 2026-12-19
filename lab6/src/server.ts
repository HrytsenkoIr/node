import 'dotenv/config';
import mongoose from 'mongoose';
import app from './app';
import { connectDB } from './config/database';

const port = Number(process.env.PORT ?? 3000);
const HOST = '0.0.0.0';

async function startServer(): Promise<void> {
  try {
    await connectDB();
    console.log('MongoDB підключено');
  } catch {
    console.error('Cannot connect to MongoDB');
    process.exit(1);
  }
  const server = app.listen(port, HOST, () => {
    console.log(`Комора вершин слухає ${HOST}:${port}`);
  });

  function shutdown() {
    server.close(async () => {
      await mongoose.disconnect();
    });
  }

  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

void startServer();
