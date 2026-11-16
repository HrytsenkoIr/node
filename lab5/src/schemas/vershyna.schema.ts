import { z } from 'zod';

export const MASYVY = ['chornohora', 'gorgany', 'svydovets', 'marmarosy', 'borzhava', 'chyvchyny', 'inshyi'] as const;
export const DIFFICULTIES = ['lehka', 'serednia', 'skladna'] as const;
export const SORT_FIELDS = ['nazva', 'vysota', 'createdAt'] as const;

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

const sortOptions = SORT_FIELDS.flatMap((field) => [field, `-${field}`] as const);

export const filterSchema = z.object({
  masyv: z
    .string()
    .transform((raw) => raw.split(',').map((part) => part.trim()))
    .pipe(z.array(z.enum(MASYVY)).min(1))
    .optional(),
  minVysota: z.coerce.number().int().min(0).optional(),
  maxVysota: z.coerce.number().int().min(0).optional(),
  poshuk: z.string().trim().min(1).max(100).optional(),
  sort: z.enum(sortOptions).default('nazva'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

export type CreateVershynaDto = z.infer<typeof createSchema>;
export type UpdateVershynaDto = z.infer<typeof updateSchema>;
export type ListQuery = z.infer<typeof filterSchema>;
