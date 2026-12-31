import type { EntityType } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { SearchXIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { LinkButton } from "@/components/link-button";
import { Nothing } from "@/components/nothing";
import { type Crumb, Page } from "@/components/page";
import { QuickComment } from "@/components/quick-comment";
import { RecordActions, RecordContent } from "@/components/record-content";
import { RecordMenu } from "@/components/record-menu";
import { RecordPanel } from "@/components/record-panel";
import { type Draft, NOWHERE } from "@/hooks/use-comments";
import { useEntity, useList, useViewing } from "@/hooks/use-sync";
import { t } from "@/lib/i18n";
import { hrefOf, sectionOf, titleOf } from "@/lib/links";
import { type PlaceName, places } from "@/lib/navigation";
import { rememberOpened } from "@/lib/opened";
import { documentsAround } from "@/lib/outline";
import { useAddress } from "@/lib/route";

/**
 * The page of any record. What it is about is on the left, and what every record has is on the right.
 */
export function RecordPage({ id, type }: { id: string; type: EntityType }) {
  const entity = useEntity(id, type);
  const list = useListCrumb(type);
  if (entity) return <Existing entity={entity} list={list} />;
  return (
    <Page title={t("Not found")} parents={[list]}>
      <Nothing
        icon={SearchXIcon}
        title={t("Nothing is here")}
        action={
          <LinkButton variant="outline" href={list.href}>
            {t("Back to {title}", { title: list.title })}
          </LinkButton>
        }
      >
        {t("It was deleted, or it has not arrived on this device yet.")}
      </Nothing>
    </Page>
  );
}

/** The way back to the list, the way somebody left it. */
function useListCrumb(type: EntityType): Crumb {
  const params = new URLSearchParams(useAddress().query);
  params.delete("panel");
  const section = (sectionOf(type) ?? "today") as PlaceName;
  return {
    title: places[section].title,
    href: `/${section}${params.size ? `?${params}` : ""}`,
  };
}

function Existing({ entity, list }: { entity: LocalEntity; list: Crumb }) {
  const [draft, setDraft] = useState<Draft>();
  const isAtComments = new URLSearchParams(useAddress().query).get("panel") === "comments";
  const parents = [list, ...useWhole(entity)];
  useViewing(entity);
  const { id, type } = entity;
  useEffect(() => {
    if (type === "document") rememberOpened(id);
  }, [id, type]);
  return (
    <Page
      title={titleOf(entity)}
      parents={parents}
      entity={entity}
      actions={
        <>
          <RecordActions entity={entity} />
          <RecordMenu entity={entity} />
        </>
      }
      panel={<RecordPanel entity={entity} draft={draft} onDraftDone={() => setDraft(undefined)} />}
      foot={
        !isAtComments &&
        entity.type !== "template" &&
        entity.type !== "design_system" && (
          <QuickComment targetId={entity.id} onSent={() => setDraft({ ...NOWHERE })} />
        )
      }
    >
      <div className="flex min-w-0 flex-1 flex-col gap-8 pb-8 md:pr-8 md:pl-12">
        <RecordContent entity={entity} draft={draft} onComment={setDraft} />
      </div>
    </Page>
  );
}

/** What a record is inside of, from the outside in: the documents around a document, or the main task. */
function useWhole({ id, type, data }: LocalEntity): Crumb[] {
  const documents = useList("document");
  const main = useEntity(type === "task" && "parentId" in data ? data.parentId : null, "task");
  if (main) return [{ title: titleOf(main), href: hrefOf(main) }];
  if (type !== "document") return [];
  return documentsAround(documents, id).map((item) => ({
    title: item.data.title,
    href: hrefOf(item),
  }));
}
