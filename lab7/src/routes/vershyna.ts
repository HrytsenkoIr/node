import { requireAuth } from '../middleware/requireAuth';
import { Router, type RequestHandler } from 'express';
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


vershynyRouter.post('/', requireAuth, validateBody(createSchema), async (req, res) => {
  const vershyna = await createVershyna(req.body as CreateVershynaDto, req.userId!);
  res.status(201).json(vershyna);
});

const requireOwner: RequestHandler<{ id: string }> = async (req, _res, next) => {
  const peak = await findById(req.params.id);
  if (!peak) throw notFound(req.params.id);
  if (!peak.ownerId?.equals(req.userId!)) {
    throw new AppError(403, 'Змінювати вершину може лише власник', 'FORBIDDEN');
  }
  next();
};

const update: RequestHandler<{ id: string }> = async (req, res) => {
  const { id } = req.params;
  const changes = req.body as UpdateVershynaDto;
  const updated = await updateVershyna(id, req.userId!, changes, req.method === 'PUT');
  if (!updated) throw notFound(id);
  res.json(updated);
};

vershynyRouter.put('/:id', requireAuth, requireOwner, validateBody(createSchema), update);
vershynyRouter.patch('/:id', requireAuth, requireOwner, validateBody(updateSchema), update);

vershynyRouter.delete('/:id', requireAuth, requireOwner, async (req, res) => {
  const { id } = req.params;
  const deleted = await deleteVershyna(id, req.userId!);
  if (!deleted) throw notFound(id);
  res.status(204).end();
});

export default vershynyRouter;
