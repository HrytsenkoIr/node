import cors from 'cors';
import express from 'express';
import { routeNotFound, errorHandler } from './middleware/errorHandler';
import vershynyRouter from './routes/vershyna';

const app = express();

app.use(cors());
app.use(express.json());

app.use('/api/vershyny', vershynyRouter);

app.use(routeNotFound);
app.use(errorHandler);

export default app;
