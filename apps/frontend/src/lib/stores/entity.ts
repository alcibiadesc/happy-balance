import { get, writable } from 'svelte/store';
import { authFetch } from '$lib/utils/authFetch';

const STORAGE_KEY = 'happy-balance-entity';

function initialEntity(): string {
  if (typeof localStorage === 'undefined') return '';
  return localStorage.getItem(STORAGE_KEY) ?? '';
}

export const selectedEntity = writable<string>(initialEntity());
export const availableEntities = writable<string[]>([]);

selectedEntity.subscribe((entity) => {
  if (typeof localStorage === 'undefined') return;
  if (entity) localStorage.setItem(STORAGE_KEY, entity);
  else localStorage.removeItem(STORAGE_KEY);
});

export function entityHeaders(): Record<string, string> {
  const entity = get(selectedEntity);
  return entity ? { 'X-Entity': encodeURIComponent(entity) } : {};
}

export async function loadEntities(): Promise<void> {
  const response = await authFetch('/accounts/entities');
  if (!response.ok) return;
  const body = await response.json();
  const entities: string[] = Array.isArray(body?.data) ? body.data : [];
  availableEntities.set(entities);
  const current = get(selectedEntity);
  if (current && !entities.includes(current)) selectedEntity.set('');
}
