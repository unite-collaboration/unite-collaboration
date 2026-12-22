import type { Entity, SearchHit } from "@unite/contracts";

const sections = { project: "tasks", task: "tasks", document: "documents", file: "files" } as const;

/** The page of an entity. Comments have none: they are on the page of what they are about. */
export const hrefOf = ({ type, id }: Pick<Entity, "type" | "id">) =>
  type === "comment" ? "#/tasks" : `#/${sections[type]}/${id}`;

export function titleOf(entity: Pick<Entity, "data"> | undefined): string {
  if (!entity) return "";
  const { data } = entity;
  if ("title" in data) return data.title;
  return "name" in data ? data.name : "";
}

export const typeNames: Record<SearchHit["type"], string> = {
  project: "Project",
  task: "Task",
  document: "Document",
  file: "File",
  comment: "Comment",
};
