import mongoose from 'mongoose';

mongoose.connection.on('error', () => {
  console.error('MongoDB connection error');
});

mongoose.connection.on('disconnected', () => {
  console.warn('MongoDB disconnected');
});

export async function connectDB(): Promise<void> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('Змінна середовища MONGODB_URI не задана');
  }
  await mongoose.connect(uri, { dbName: process.env.LAB6_DB_NAME });
}
