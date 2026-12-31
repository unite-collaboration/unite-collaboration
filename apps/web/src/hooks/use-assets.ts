import type { AssetConfig, Json, LibraryEntry, TemplateManifest } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "@/components/ui/toast";
import { request } from "@/lib/api";
import {
  type Asset,
  type ConfigNode,
  emptyValue,
  inOwnWords,
  type Template,
  titleOfNew,
} from "@/lib/assets";
import { askForPages, drawnPages, watchPages } from "@/lib/drawn";
import { locale, t } from "@/lib/i18n";
import { titleOf } from "@/lib/links";
import { useSaving } from "./use-saving";
import { leaveField, useClient, useEntity, useList } from "./use-sync";

/* What a release says about itself never changes, so it is asked for once. */
const manifests = new Map<string, Promise<TemplateManifest>>();
function manifestOf(hash: string) {
  let known = manifests.get(hash);
  if (!known) {
    known = request<TemplateManifest>("GET", `releases/${hash}`);
    known.catch(() => manifests.delete(hash));
    manifests.set(hash, known);
  }
  return known;
}

/** What a release of a template says about itself: undefined until it is there, and a text if it cannot be had. */
export function useManifest(hash: string | undefined): TemplateManifest | string | undefined {
  const [found, setFound] = useState<{ hash: string; value: TemplateManifest | string }>();
  useEffect(() => {
    if (!hash) return;
    let isGone = false;
    const show = (value: TemplateManifest | string) => !isGone && setFound({ hash, value });
    manifestOf(hash).then(show, (error: Error) => show(error.message));
    return () => {
      isGone = true;
    };
  }, [hash]);
  return found?.hash === hash ? found?.value : undefined;
}

/**
 * Pages the server draws, as pictures. It has to know first what was written here, so they come once everything is saved, and
 * again whenever `version` changes. Until then, the ones before stay.
 */
export function useDrawnPages(path: string, version: string) {
  const isWaiting = useSaving().pendingCount > 0;
  const watch = useCallback((render: () => void) => watchPages(path, render), [path]);
  const drawn = useSyncExternalStore(watch, () => drawnPages(path));
  useEffect(() => {
    if (!isWaiting) askForPages(path, version);
  }, [path, version, isWaiting]);
  return {
    pages: drawn.pages,
    failure: drawn.failure,
    /** Whether what is shown is not what there is to see any more. */
    isOld: isWaiting || drawn.version !== version,
  };
}

/** Changes with everything that is on the pages of an asset, or of an invoice or a proposal itself. */
export function useVersionOf(entity: LocalEntity, about: LocalEntity | undefined) {
  const [settings] = useList("settings");
  const items = useList("line_item").filter(
    ({ data }) => data.proposalId === about?.id || data.invoiceId === about?.id,
  );
  return [entity, about, settings, ...items]
    .map((each) => each && `${each.id}:${each.version}`)
    .join();
}

/** What an asset looks like now, and what is wrong with it. */
export function useDrawnAsset(asset: Asset) {
  const about = useEntity(asset.data.aboutId);
  return useDrawnPages(`assets/${asset.id}/pages`, useVersionOf(asset, about));
}

/** While somebody types, it is saved this often. The pages follow. */
const SAVE_MS = 600;

/**
 * One field of the config, edited live as with `useField`: what is typed shows at once, and is saved a moment later. Once it is
 * saved, the stored value is shown again, so that changes by others appear.
 */
export function useConfigField({ id, data }: Asset, name: string) {
  const client = useClient();
  const [draft, setDraft] = useState<{ value: Json }>();
  const unsaved = useRef<{ value: Json }>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const stored = data.config[name];

  const save = useCallback(async () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    const next = unsaved.current;
    unsaved.current = undefined;
    if (!next || !client.get(id)) return;
    await client.update("asset", id, { config: { [name]: next.value } });
    setDraft((current) => (current === next ? undefined : current));
  }, [client, id, name]);

  // What was typed last must not get lost when the page changes.
  useEffect(() => () => void save(), [save]);

  const focus = () =>
    client.setFocus({ entityId: id, field: `config.${name}`, activity: "editing" });

  return {
    value: draft ? draft.value : stored,
    onChange: (value: Json) => {
      const next = { value };
      setDraft(next);
      unsaved.current = next;
      timer.current ??= setTimeout(() => void save(), SAVE_MS);
      focus();
    },
    onFocus: focus,
    onBlur: () => {
      void save();
      leaveField(client);
    },
  };
}

/** Which releases an asset would be drawn with if it was made today. Undefined if it already is, or cannot be. */
export function useNewerRelease({ data }: Asset) {
  const template = useEntity(data.templateId, "template");
  const design = useEntity(template?.data.designSystemId, "design_system");
  if (!template || !design || data.status === "final" || !data.templateRelease) return undefined;
  const next = { templateRelease: template.data.release, designRelease: design.data.release };
  const isSame =
    next.templateRelease === data.templateRelease && next.designRelease === data.designRelease;
  return isSame ? undefined : next;
}

/** Draws it with the latest releases. What the template does not know any more goes, what is new in it is empty. */
export function useUpdateRelease(asset: Asset) {
  const client = useClient();
  const next = useNewerRelease(asset);
  return (
    next &&
    (async () => {
      const { schema } = await manifestOf(next.templateRelease);
      const { properties = {} } = schema as ConfigNode;
      const { config } = asset.data;
      const gone = Object.keys(config).filter((name) => !(name in properties));
      const added = Object.entries(properties).filter(([name]) => !(name in config));
      await client.update("asset", asset.id, {
        ...next,
        config: Object.fromEntries([
          ...gone.map((name) => [name, null]),
          ...added.map(([name, node]) => [name, emptyValue(node)]),
        ]),
      });
    })
  );
}

/** Resolves once the server has everything that was written here. */
async function allSaved(client: ReturnType<typeof useClient>) {
  const until = Date.now() + 10_000;
  while (client.pendingCount > 0) {
    if (Date.now() > until) throw new Error(t("The server cannot be reached right now."));
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

/** Keeps the PDF as it is now, and opens it again. */
export function useFinish({ id }: Asset) {
  const client = useClient();
  const [isBusy, setIsBusy] = useState(false);
  return {
    isBusy,
    finish: async () => {
      setIsBusy(true);
      try {
        await allSaved(client);
        await request("POST", `assets/${id}/finish`);
      } catch (error) {
        toast.add({ type: "error", title: (error as Error).message });
      } finally {
        setIsBusy(false);
      }
    },
    open: () => client.update("asset", id, { status: "draft" }),
  };
}

/** Everything that comes with unite. Undefined until it is there, or without a connection. */
export function useLibrary(isWanted = true) {
  const [entries, setEntries] = useState<LibraryEntry[]>();
  // Those taken from it say so.
  const count = useList("template").length;
  useEffect(() => {
    if (!isWanted) return;
    let isGone = false;
    request<LibraryEntry[]>("GET", "library").then(
      (all) => !isGone && setEntries(all),
      () => undefined,
    );
    return () => {
      isGone = true;
    };
  }, [isWanted, count]);
  return entries;
}

/** Something an asset can be made with: a template that is here, or one of the library. */
export type Offer = {
  key: string;
  title: string;
  description: string;
  design: string;
  /** Set if it draws the invoice or the proposal itself. */
  prints: string | null;
} & ({ template: Template } | { entry: LibraryEntry });

/** All that fits, those that are here first. Without a record, those that need none are asked for as well. */
export function useOffers(about: LocalEntity | undefined, isWanted: boolean) {
  const templates = useList("template");
  const designs = useList("design_system");
  const library = useLibrary(isWanted);
  const type = about?.type;
  return useMemo(() => {
    const fits = (records: readonly string[]) => !type || records.includes(type);
    const here: Offer[] = templates
      .filter(({ data }) => fits(data.recordTypes))
      .map((template) => ({
        key: template.id,
        title: titleOf(template),
        description: template.data.description,
        design: designs.find(({ id }) => id === template.data.designSystemId)?.data.title ?? "",
        prints: template.data.prints,
        template,
      }));
    const more: Offer[] = (library ?? [])
      .filter(({ records, templateId }) => !templateId && fits(records))
      .map((entry) => ({
        key: entry.key,
        title: inOwnWords(entry.name),
        description: inOwnWords(entry.description),
        design: entry.design,
        prints: entry.prints ?? null,
        entry,
      }));
    const byTitle = (a: Offer, b: Offer) => a.title.localeCompare(b.title, locale);
    return { here: here.toSorted(byTitle), more: more.toSorted(byTitle), isLoading: !library };
  }, [templates, designs, library, type]);
}

/** Puts a template of the library here. Returns its id. */
export const takeFromLibrary = async ({ key }: Pick<LibraryEntry, "key">) =>
  (await request<{ id: string }>("POST", `library/${key}`)).id;

/** Sends the files of a template or a design system as a ZIP. With `entityId`, as a new release of it. */
export async function publish(
  file: File,
  about: { kind: "template" | "design_system"; entityId?: string; designSystemId?: string },
) {
  const response = await fetch(`/api/releases?${new URLSearchParams(about)}`, {
    method: "POST",
    headers: { "content-type": "application/octet-stream" },
    body: file,
  }).catch(() => {
    throw new Error(t("The server cannot be reached right now."));
  });
  const answer = (await response.json().catch(() => ({}))) as {
    id: string;
    isNew: boolean;
    title: string;
    message?: string;
  };
  if (!response.ok) throw new Error(answer.message ?? t("That did not work."));
  return answer;
}

/** Makes an asset, filled in from what it is about. Returns its id. */
export function useMakeAsset() {
  const client = useClient();
  return async (offer: Offer, about: LocalEntity | undefined) => {
    await allSaved(client);
    const templateId = "template" in offer ? offer.template.id : await takeFromLibrary(offer.entry);
    const aboutId = about?.id ?? null;
    const config = await request<AssetConfig>("POST", `templates/${templateId}/start`, { aboutId });
    const title = titleOfNew(offer.title, about);
    return client.create("asset", { title, templateId, aboutId, config });
  };
}
