import { type EntityData, type EntityType, entityDefinitions, entityTypes } from "./entities.js";

interface Shape {
  shape: Record<string, { safeParse(value: unknown): { success: boolean; data?: unknown } }>;
}

/**
 * Makes data written by an older version of unite fit this one, for example to restore it. What was not
 * known back then, or is no longer possible, stays as it is now.
 */
export function modernize<T extends EntityData>(type: EntityType, old: object, current: T): T {
  const { shape } = entityDefinitions[type].update as unknown as Shape;
  const values = new Map(Object.entries(old));
  const result: Record<string, unknown> = { ...current };
  for (const [field, schema] of Object.entries(shape)) {
    const parsed = values.has(field) ? schema.safeParse(values.get(field)) : undefined;
    if (parsed?.success) result[field] = parsed.data;
  }
  return result as T;
}

/**
 * Which fields this version knows. If that changes, devices load everything anew: what the server added
 * to existing entities in an update is in no change feed.
 */
export const dataShape = entityTypes
  .map((type) => {
    const { create, defaults } = entityDefinitions[type];
    const { shape } = create as unknown as Shape;
    return `${type}(${[...new Set([...Object.keys(shape), ...Object.keys(defaults)])]})`;
  })
  .join();
