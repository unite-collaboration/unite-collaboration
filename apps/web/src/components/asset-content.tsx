import type { AssetConfig } from "@unite/contracts";
import { CopyPlusIcon, DownloadIcon, LockIcon, RefreshCwIcon, Undo2Icon } from "lucide-react";
import { useId } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { useAction } from "@/hooks/use-action";
import { useDrawnAsset, useManifest, useUpdateRelease } from "@/hooks/use-assets";
import { useClient, useEntity } from "@/hooks/use-sync";
import { offerUndo } from "@/hooks/use-undo";
import { request } from "@/lib/api";
import {
  askWhetherFinal,
  canBeFinal,
  duplicateAsset,
  finalize,
  markAsDraft,
} from "@/lib/asset-deeds";
import {
  type Asset,
  type ConfigNode,
  layoutsOf,
  type Path,
  partsOf,
  pdfOfAsset,
} from "@/lib/assets";
import { fieldOf } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { hrefOf, titleOf } from "@/lib/links";
import { pointAt } from "@/lib/pointed";
import { setQuery } from "@/lib/route";
import { AssetPages, Problems } from "./asset-pages";
import { ConfigForm } from "./config-form";
import { LinkButton } from "./link-button";
import { QuietInput } from "./quiet-input";
import { RecordBadge } from "./record-badge";

/** The list of which each item is a page, such as the slides of a deck. */
function listOfPages(schema: ConfigNode, config: AssetConfig, count: number) {
  const found = partsOf(schema).find(([name, node]) => {
    const value = config[name];
    return (
      node.kind === "list" &&
      layoutsOf(node.items ?? {}).length > 0 &&
      Array.isArray(value) &&
      value.length === count
    );
  });
  return found?.[0];
}

const useSchema = ({ data }: Asset) => {
  const manifest = useManifest(data.templateRelease);
  return typeof manifest === "object" ? (manifest.schema as ConfigNode) : undefined;
};

/** What an asset looks like, page by page. What is on it is beside it, see `AssetForm`. */
export function AssetContent({ asset }: { asset: Asset }) {
  const { id, data } = asset;
  const schema = useSchema(asset);
  const { pages, failure, isOld } = useDrawnAsset(asset);
  const update = useUpdateRelease(asset);
  const { run, busy, message } = useAction();
  const isDraft = data.status === "draft";
  const goTo = (path: Path) => {
    setQuery({ panel: "" });
    pointAt(id, path);
  };
  const list = schema && isDraft && listOfPages(schema, data.config, pages?.pages.length ?? 0);
  const problems = pages?.problems ?? [];
  return (
    <div className="flex flex-col gap-4">
      {update && (
        <Alert>
          <RefreshCwIcon />
          <AlertTitle>{t("There is a new version of the template")}</AlertTitle>
          <AlertDescription>
            <p>{t("Until you update, this stays the way it is.")}</p>
            <Button
              size="sm"
              variant="outline"
              className="mt-2 text-foreground"
              disabled={busy}
              onClick={() => void run(update)}
            >
              {t("Update")}
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {message?.failed && (
        <p role="alert" className="text-destructive text-sm">
          {message.text}
        </p>
      )}
      {isDraft && (
        <Problems problems={problems} schema={schema} config={data.config} onChoose={goTo} />
      )}
      {failure && (
        <p role="alert" className="text-muted-foreground text-sm">
          {failure}
        </p>
      )}
      {!(failure && !pages) && !(pages && !pages.pages.length) && (
        <AssetPages
          pages={pages?.pages}
          isOld={isOld}
          title={titleOf(asset)}
          onChoose={list ? (index) => goTo([list, index]) : undefined}
        />
      )}
    </div>
  );
}

/** In the header: to save the PDF, and to keep it. */
export function AssetActions({ asset }: { asset: Asset }) {
  const client = useClient();
  const { run, busy } = useAction();
  // Whether it can be final also depends on what it is about.
  useEntity(asset.data.aboutId);
  const { pages, isOld } = useDrawnAsset(asset);
  const isFinal = asset.data.status === "final";
  const isReady = !!pages?.pages.length && !pages.problems?.length;
  return (
    <>
      {isReady && canBeFinal(client, asset) && (
        <Button
          size="sm"
          variant="outline"
          // On a phone there is room for one of them, and the other one is in the menu.
          className="max-sm:hidden"
          disabled={busy || isOld}
          onClick={() => void run(() => finalize(client, asset))}
          title={t("Keeps the PDF exactly as it is")}
        >
          {busy ? <Spinner data-icon="inline-start" /> : <LockIcon data-icon="inline-start" />}
          {t("Finalize")}
        </Button>
      )}
      {isFinal && asset.data.templateId && (
        <Button
          size="sm"
          variant="outline"
          className="max-sm:hidden"
          onClick={() => void duplicateAsset(client, asset)}
        >
          <CopyPlusIcon data-icon="inline-start" />
          {t("Duplicate")}
        </Button>
      )}
      {isReady && (
        <LinkButton
          size="sm"
          href={pdfOfAsset(asset.id)}
          target="_blank"
          rel="noreferrer"
          aria-label={t("Download PDF")}
          onClick={() => askWhetherFinal(client, asset)}
        >
          <DownloadIcon data-icon="inline-start" />
          PDF
        </LinkButton>
      )}
    </>
  );
}

/** Beside the pages: what the asset is about, and everything that can be said on it. */
export function AssetForm({ asset }: { asset: Asset }) {
  const { data } = asset;
  const finalId = useId();
  const manifest = useManifest(data.templateRelease);
  const schema = useSchema(asset);
  const { pages } = useDrawnAsset(asset);
  const client = useClient();
  const finalOn = fieldOf("asset", "finalOn");
  const template = useEntity(data.templateId, "template");
  const design = useEntity(template?.data.designSystemId, "design_system");
  return (
    <div className="flex flex-col gap-6">
      <div className="@container flex flex-col gap-1">
        {typeof manifest === "object" && manifest.records.length > 0 && <About asset={asset} />}
        {data.finalOn && finalOn && (
          <Field orientation="horizontal" className="*:data-[slot=field-label]:flex-none">
            <FieldLabel htmlFor={finalId} className="w-34 font-normal text-muted-foreground">
              {finalOn.label}
            </FieldLabel>
            <div className="min-w-0 flex-1">
              <QuietInput id={finalId} entity={asset} field={{ ...finalOn, required: true }} />
            </div>
          </Field>
        )}
        {template && (
          <div className="flex min-h-9 items-center gap-3 text-sm">
            <span className="w-34 shrink-0 text-muted-foreground">{t("Template")}</span>
            <a
              href={hrefOf(template)}
              data-record={template.id}
              title={design && titleOf(design)}
              className="flex min-w-0 rounded-full px-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <RecordBadge entity={template} className="hover:bg-muted" />
            </a>
          </div>
        )}
      </div>
      {data.status === "final" ? (
        <div className="flex flex-col items-start gap-3 text-muted-foreground text-sm">
          <p>{t("The PDF stays exactly as it is.")}</p>
          <div className="flex flex-wrap gap-2">
            {/* A typo is no reason for a second one. */}
            <Button size="sm" variant="outline" onClick={() => markAsDraft(client, asset)}>
              <Undo2Icon data-icon="inline-start" />
              {t("Back to draft")}
            </Button>
            {data.templateId && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => void duplicateAsset(client, asset)}
              >
                <CopyPlusIcon data-icon="inline-start" />
                {t("Duplicate")}
              </Button>
            )}
          </div>
        </div>
      ) : schema ? (
        <ConfigForm
          schema={schema}
          asset={asset}
          problems={pages?.problems ?? []}
          pictures={pages?.pages ?? []}
        />
      ) : typeof manifest === "string" ? (
        <p className="text-muted-foreground text-sm">{manifest}</p>
      ) : (
        <Skeleton className="h-60 w-full" />
      )}
    </div>
  );
}

/** Which record it is made from. What stands there can be brought in once more. */
function About({ asset }: { asset: Asset }) {
  const { id, data } = asset;
  const inputId = useId();
  const client = useClient();
  const template = useEntity(data.templateId, "template");
  const about = useEntity(data.aboutId);
  const manifest = useManifest(data.templateRelease);
  const { run, busy, message } = useAction();
  const field = fieldOf("asset", "aboutId");
  if (field?.kind !== "link" || typeof manifest !== "object") return null;
  const isDraft = data.status === "draft";
  if (!isDraft)
    return about ? (
      <div className="flex min-h-9 items-center gap-3 text-sm">
        <span className="w-34 shrink-0 text-muted-foreground">{field.label}</span>
        <a href={hrefOf(about)} data-record={about.id} className="flex min-w-0 px-2">
          <RecordBadge entity={about} className="hover:bg-muted" />
        </a>
      </div>
    ) : null;
  const fillIn = async () => {
    const { config } = data;
    const next = await request<AssetConfig>("POST", `templates/${data.templateId}/start`, {
      aboutId: data.aboutId,
    });
    await client.update("asset", id, { config: next });
    offerUndo(t("Filled in again"), () => void client.update("asset", id, { config }));
  };
  // What draws the record itself has little more to say, and nothing to begin with.
  const canFillIn = about && template && !template.data.prints;
  return (
    <div className="flex flex-col gap-1">
      <Field orientation="horizontal" className="*:data-[slot=field-label]:flex-none">
        <FieldLabel htmlFor={inputId} className="w-34 font-normal text-muted-foreground">
          {field.label}
        </FieldLabel>
        <div className="min-w-0 flex-1">
          <QuietInput
            id={inputId}
            entity={asset}
            field={{ ...field, to: manifest.records, required: manifest.needsRecord && !!about }}
          />
        </div>
      </Field>
      {canFillIn && (
        <Button
          size="sm"
          variant="ghost"
          className="-ml-2 self-start text-muted-foreground"
          disabled={busy}
          onClick={() => void run(fillIn)}
        >
          <RefreshCwIcon data-icon="inline-start" />
          {t("Fill in from it again")}
        </Button>
      )}
      {message?.failed && (
        <p role="alert" className="text-destructive text-sm">
          {message.text}
        </p>
      )}
    </div>
  );
}
