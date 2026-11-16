import { Router } from 'express';
import { AppError } from '../middleware/errorHandler';
import { validateBody } from '../middleware/validateBody';
import { createSchema, filterSchema, updateSchema } from '../schemas/vershyna.schema';
import type { CreateVershynaDto, UpdateVershynaDto } from '../schemas/vershyna.schema';
import { updateVershyna, createVershyna, deleteVershyna, findDvotysiachnyky, findAll, findById } from '../storage/vershyna';

function notFound(id: string) {
  return new AppError(404, `Вершину з id ${id} не знайдено`, 'NOT_FOUND');
}

const vershynyRouter = Router();

vershynyRouter.get('/', async (req, res) => {
  const query = filterSchema.parse(req.query);
  const pageResult = await findAll(query);
  res.json(pageResult);
});

vershynyRouter.get('/dvotysiachnyky', async (_req, res) => {
  res.json(await findDvotysiachnyky());
});

vershynyRouter.get('/:id', async (req, res) => {
  const { id } = req.params;
  const vershyna = await findById(id);
  if (!vershyna) throw notFound(id);

  res.json(vershyna);
});

vershynyRouter.post('/', validateBody(createSchema), async (req, res) => {
  const vershyna = await createVershyna(req.body as CreateVershynaDto);
  res.status(201).json(vershyna);
});

vershynyRouter.patch('/:id', validateBody(updateSchema), async (req, res) => {
  const { id } = req.params;
  const updated = await updateVershyna(id, req.body as UpdateVershynaDto);
  if (!updated) throw notFound(id);

  res.json(updated);
});

vershynyRouter.delete('/:id', async (req, res) => {
  const { id } = req.params;
  const deleted = await deleteVershyna(id);
  if (!deleted) throw notFound(id);

  res.status(204).end();
});

export default vershynyRouter;
