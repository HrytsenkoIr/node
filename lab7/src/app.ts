import cookieParser from 'cookie-parser';
import auth from './routes/auth';
import cors from 'cors';
import express from 'express';
import { routeNotFound, errorHandler } from './middleware/errorHandler';
import vershynyRouter from './routes/vershyna';
import { healthCheck } from './routes/health';

const app = express();

app.get('/health', healthCheck);

app.use(cors());
app.use(express.json());
app.use(cookieParser());

app.use('/auth', auth);

app.use('/api/vershyny', vershynyRouter);

app.use(routeNotFound);
app.use(errorHandler);

export default app;
