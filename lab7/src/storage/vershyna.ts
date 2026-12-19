import { QueryFilter, SortOrder } from 'mongoose';
import { VershynaDoc, IVershyna, TWO_THOUSAND_METERS, VershynaModel } from '../models/vershyna.model';
import { UpdateVershynaDto, CreateVershynaDto, ListQuery } from '../schemas/vershyna.schema';

export interface VershynaPage {
  data: VershynaDoc[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildFilter(query: ListQuery): QueryFilter<IVershyna> {
  const filter: QueryFilter<IVershyna> = {};
  if (query.masyv) {
    filter.masyv = { $in: query.masyv };
  }
  if (query.minVysota !== undefined || query.maxVysota !== undefined) {
    filter.vysota = {
      ...(query.minVysota !== undefined && { $gte: query.minVysota }),
      ...(query.maxVysota !== undefined && { $lte: query.maxVysota }),
    };
  }
  if (query.poshuk) {
    filter.nazva = { $regex: escapeRegex(query.poshuk), $options: 'i' };
  }
  return filter;
}

function buildSort(sort: string): Record<string, SortOrder> {
  const direction: SortOrder = sort.startsWith('-') ? -1 : 1;
  const field = sort.replace(/^-/, '');
  return field === 'nazva' ? { nazva: direction } : { [field]: direction, nazva: 1 };
}

export async function findAll(query: ListQuery): Promise<VershynaPage> {
  const filter = buildFilter(query);
  const [data, total] = await Promise.all([
    VershynaModel.find(filter)
      .sort(buildSort(query.sort))
      .skip((query.page - 1) * query.limit)
      .limit(query.limit),
    VershynaModel.countDocuments(filter),
  ]);
  return {
    data,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      pages: Math.ceil(total / query.limit),
    },
  };
}

export async function findDvotysiachnyky(): Promise<VershynaDoc[]> {
  return VershynaModel.find({ vysota: { $gte: TWO_THOUSAND_METERS } })
    .sort({ vysota: -1, nazva: 1 });
}

export async function findById(id: string): Promise<VershynaDoc | null> {
  return VershynaModel.findById(id);
}

export async function createVershyna(data: CreateVershynaDto, ownerId: string): Promise<VershynaDoc> {
  return VershynaModel.create({ ...data, ownerId });
}

export async function updateVershyna(id: string, ownerId: string, changes: UpdateVershynaDto, replace = false): Promise<VershynaDoc | null> {
  const update = replace && changes.opys === undefined ? { $set: changes, $unset: { opys: 1 } } : changes;
  return VershynaModel.findOneAndUpdate({ _id: id, ownerId }, update, { returnDocument: 'after', runValidators: true });
}

export async function deleteVershyna(id: string, ownerId: string): Promise<VershynaDoc | null> {
  return VershynaModel.findOneAndDelete({ _id: id, ownerId });
}
