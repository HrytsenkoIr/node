import { randomUUID } from 'node:crypto';
import { VershynaFilters, UpdateVershynaDto, CreateVershynaDto, Vershyna } from '../schemas/vershyna.schema';

const storage = new Map<string, Vershyna>();

function matchesFilters(vershyna: Vershyna, filters: VershynaFilters): boolean {
  const needle = filters.poshuk?.toLowerCase();
  return (
    (filters.masyv === undefined || vershyna.masyv === filters.masyv) &&
    (filters.minVysota === undefined || vershyna.vysota >= filters.minVysota) &&
    (filters.maxVysota === undefined || vershyna.vysota <= filters.maxVysota) &&
    (needle === undefined || vershyna.nazva.toLowerCase().includes(needle))
  );
}

export function findAll(filters: VershynaFilters = {}): Vershyna[] {
  return [...storage.values()].filter(vershyna => matchesFilters(vershyna, filters));
}

export function findById(id: string): Vershyna | undefined {
  return storage.get(id);
}

export function createVershyna(data: CreateVershynaDto): Vershyna {
  const now = new Date();
  const created: Vershyna = { ...data, id: randomUUID(), createdAt: now, updatedAt: now };
  storage.set(created.id, created);
  return created;
}

export function updateVershyna(id: string, changes: UpdateVershynaDto): Vershyna | undefined {
  const existing = storage.get(id);
  if (!existing) {
    return undefined;
  }
  const updated: Vershyna = { ...existing, ...changes, id: existing.id, createdAt: existing.createdAt, updatedAt: new Date() };
  storage.set(id, updated);
  return updated;
}

export function deleteVershyna(id: string): boolean {
  return storage.delete(id);
}

export function resetStorage(): void {
  storage.clear();
}
