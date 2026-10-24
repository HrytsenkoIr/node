import { z } from 'zod';

export const MASYVY = ['chornohora', 'gorgany', 'svydovets', 'marmarosy', 'borzhava', 'chyvchyny', 'inshyi'] as const;
export const DIFFICULTIES = ['lehka', 'serednia', 'skladna'] as const;

const vershynaFields = {
  nazva: z.string().trim().min(1).max(100),
  opys: z.string().max(500).optional(),
  vysota: z.number().int().min(100).max(8849),
  masyv: z.enum(MASYVY),
  skladnist: z.enum(DIFFICULTIES),
};

export const createSchema = z.object({
  ...vershynaFields,
  skladnist: vershynaFields.skladnist.default('serednia'),
});

export const updateSchema = z.object(vershynaFields).partial().refine(
  changes => Object.keys(changes).length > 0,
  'Вкажіть хоча б одне поле для оновлення',
);

export const filterSchema = z.object({
  masyv: z.enum(MASYVY).optional(),
  minVysota: z.coerce.number().int().min(0).optional(),
  maxVysota: z.coerce.number().int().min(0).optional(),
  poshuk: z.string().trim().min(1).max(100).optional(),
});

export type CreateVershynaDto = z.infer<typeof createSchema>;
export type UpdateVershynaDto = z.infer<typeof updateSchema>;
export type VershynaFilters = z.infer<typeof filterSchema>;

export type Vershyna = CreateVershynaDto & {
  id: string;
  createdAt: Date;
  updatedAt: Date;
};
