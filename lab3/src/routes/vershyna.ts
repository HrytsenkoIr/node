import { Router } from 'express';
import { AppError } from '../middleware/errorHandler';
import { validateBody } from '../middleware/validateBody';
import { createSchema, filterSchema, updateSchema } from '../schemas/vershyna.schema';
import type { CreateVershynaDto, UpdateVershynaDto } from '../schemas/vershyna.schema';
import { updateVershyna, createVershyna, deleteVershyna, findAll, findById } from '../storage/vershyna';

const TWO_THOUSAND_METERS = 2000;

function notFound(id: string) {
  return new AppError(404, `Вершину з id ${id} не знайдено`, 'NOT_FOUND');
}

const vershynyRouter = Router();

vershynyRouter.get('/', (req, res) => {
  const filters = filterSchema.parse(req.query);
  const results = findAll(filters);
  res.json(results);
});

vershynyRouter.get('/dvotysiachnyky', (_req, res) => {
  const peaks = findAll({ minVysota: TWO_THOUSAND_METERS }).sort((a, b) => b.vysota - a.vysota);
  res.json(peaks);
});

vershynyRouter.get('/:id', (req, res) => {
  const { id } = req.params;
  const vershyna = findById(id);
  if (!vershyna) throw notFound(id);

  res.json(vershyna);
});

vershynyRouter.post('/', validateBody(createSchema), (req, res) => {
  const vershyna = createVershyna(req.body as CreateVershynaDto);
  res.status(201).json(vershyna);
});

vershynyRouter.patch('/:id', validateBody(updateSchema), (req, res) => {
  const { id } = req.params;
  const updated = updateVershyna(id, req.body as UpdateVershynaDto);
  if (!updated) throw notFound(id);

  res.json(updated);
});

vershynyRouter.delete('/:id', (req, res) => {
  const { id } = req.params;
  if (!deleteVershyna(id)) throw notFound(id);

  res.status(204).end();
});

export default vershynyRouter;
