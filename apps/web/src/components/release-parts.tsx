import type { DesignManifest, PdfPages } from "@unite/contracts";
import { DownloadIcon, PlusIcon } from "lucide-react";
import { type ReactNode, useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { useAction } from "@/hooks/use-action";
import { publish, takeFromLibrary, useMakeAsset, useManifest } from "@/hooks/use-assets";
import { useLoaded } from "@/hooks/use-loaded";
import { useList } from "@/hooks/use-sync";
import { request } from "@/lib/api";
import { type DesignSystem, sourceOf, type Template } from "@/lib/assets";
import { fieldOf } from "@/lib/fields";
import { language, t } from "@/lib/i18n";
import { hrefOf, titleOf, typeNames } from "@/lib/links";
import { places } from "@/lib/navigation";
import { navigate } from "@/lib/route";
import { TemplateCard } from "./asset-card";
import { AssetPages } from "./asset-pages";
import { DropZone } from "./file-drop";
import { LinkButton } from "./link-button";
import { Nothing } from "./nothing";
import { Panel, PanelContent, PanelDescription, PanelHeader, PanelTitle } from "./panel";
import { RecordBadge } from "./record-badge";
import { LongField } from "./record-fields";
import { Section } from "./section";
import { TemplatePicker } from "./template-picker";
import { Views } from "./toolbar";

type Released = Template | DesignSystem;
const GUIDE =
  "https://github.com/unite-collaboration/unite-collaboration/blob/main/apps/docs/src/content/docs/agents/templates.md";
const ZIP = ".zip,application/zip,application/x-zip-compressed";

/** What it looks like with its example: always the same, because the example is a part of it. */
function Example({ entity }: { entity: Released }) {
  const { release } = entity.data;
  const { run, message } = useAction();
  const load = useCallback(
    () => request<PdfPages>("GET", `releases/${release}/pages?language=${language}`),
    [release],
  );
  const [shown] = useLoaded(load, { run });
  if (message?.failed) return <p className="text-muted-foreground text-sm">{message.text}</p>;
  return <AssetPages pages={shown?.pages} title={titleOf(entity)} />;
}

export function TemplateContent({ template }: { template: Template }) {
  return (
    <>
      <LongField entity={template} name="description" placeholder={t("What it is for")} />
      <Section title={t("Example")}>
        <Example entity={template} />
      </Section>
    </>
  );
}

export function DesignContent({ design }: { design: DesignSystem }) {
  const templates = useList("template").filter(({ data }) => data.designSystemId === design.id);
  const manifest = useManifest(design.data.release) as DesignManifest | string | undefined;
  const known = typeof manifest === "object" ? manifest : undefined;
  return (
    <>
      <LongField entity={design} name="description" placeholder={t("What it is for")} />
      {known && known.rules.length > 0 && (
        <Section title={t("Rules")}>
          <ul className="flex list-disc flex-col gap-1.5 pl-5">
            {known.rules.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </Section>
      )}
      <Section title={t("Everything in it")}>
        <Example entity={design} />
      </Section>
      {known && (
        <Section title={t("Components")}>
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[max-content_1fr]">
            {Object.entries(known.components).map(([name, use]) => (
              <div key={name} className="contents">
                <dt className="font-medium">{name}</dt>
                <dd className="text-muted-foreground max-sm:mb-1">{use}</dd>
              </div>
            ))}
          </dl>
        </Section>
      )}
      <Section title={places.templates.title}>
        {templates.length > 0 ? (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-4">
            {templates.map((template) => (
              <li key={template.id} className="min-w-0">
                <TemplateCard entity={template} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">{t("No templates yet")}</p>
        )}
      </Section>
    </>
  );
}

/** At the top right of a template: the first thing to do with it. */
export function UseTemplate({ template }: { template: Template }) {
  const make = useMakeAsset();
  const { run, busy, message } = useAction();
  const { data } = template;
  if (data.prints) return null;
  const start = async () => {
    const offer = {
      key: template.id,
      title: titleOf(template),
      description: "",
      design: "",
      prints: null,
      template,
    };
    navigate(hrefOf({ type: "asset", id: await make(offer, undefined) }));
  };
  return (
    <Button size="sm" disabled={busy} title={message?.text} onClick={() => void run(start)}>
      {busy ? <Spinner data-icon="inline-start" /> : <PlusIcon data-icon="inline-start" />}
      {t("Use")}
    </Button>
  );
}

/** Beside a template or a design system: what it belongs to, and its files. */
export function ReleaseDetails({ entity }: { entity: Released }) {
  const { type, id, data } = entity;
  const design = useList("design_system").find(
    (each) => "designSystemId" in data && each.id === data.designSystemId,
  );
  const { run, busy, message } = useAction();
  const upload = ([file]: File[]) =>
    file &&
    run(async () => {
      const { isNew } = await publish(file, { kind: type, entityId: id });
      return isNew ? t("The new version is there") : t("Nothing has changed in it");
    });
  const records = "recordTypes" in data ? data.recordTypes : [];
  return (
    <div className="flex flex-col gap-6 text-sm">
      {type === "template" && (
        <dl className="flex flex-col gap-1">
          {design && (
            <Fact name={typeNames.design_system}>
              <a href={hrefOf(design)} data-record={design.id} className="flex min-w-0">
                <RecordBadge entity={design} className="hover:bg-muted" />
              </a>
            </Fact>
          )}
          <Fact name={fieldOf("template", "recordTypes")?.label ?? ""}>
            {records.length
              ? records.map((each) => typeNames[each]).join(", ")
              : t("Nothing in particular")}
          </Fact>
        </dl>
      )}
      <div className="flex flex-col gap-3">
        <h3 className="font-medium">{t("Files")}</h3>
        <LinkButton
          href={sourceOf(data.release)}
          variant="outline"
          size="sm"
          className="self-start"
          download
        >
          <DownloadIcon data-icon="inline-start" />
          {t("Download ZIP")}
        </LinkButton>
        <DropZone
          isSingle
          accept={ZIP}
          types="ZIP"
          label={t("New version")}
          onFiles={(files) => void upload(files)}
          className="py-4"
        />
        {busy && <Checking />}
        {message && <Said {...message} />}
        <p className="text-muted-foreground text-xs">
          {type === "template"
            ? t("Existing assets stay as they are until somebody updates them.")
            : t("All templates are tried with it first.")}
        </p>
      </div>
    </div>
  );
}

const Fact = ({ name, children }: { name: string; children: ReactNode }) => (
  <div className="flex min-h-9 items-center gap-3">
    <dt className="w-34 shrink-0 text-muted-foreground">{name}</dt>
    <dd className="min-w-0">{children}</dd>
  </div>
);

const Checking = () => (
  <p role="status" className="flex items-center gap-2 text-muted-foreground text-sm">
    <Spinner />
    {t("Checking the files and drawing the example")}
  </p>
);

/** What is wrong with the files can take several lines, and whoever has written them needs all of it. */
const Said = ({ text, failed }: { text: string; failed: boolean }) =>
  failed ? (
    <FieldError className="wrap-anywhere max-h-60 overflow-y-auto whitespace-pre-wrap">
      {text}
    </FieldError>
  ) : (
    <p role="status" className="text-sm">
      {text}
    </p>
  );

interface AddTemplateProps {
  kind: "template" | "design_system";
}

/** A template from the library or from files, and a design system from files. */
export function AddTemplate({ kind }: AddTemplateProps) {
  const [isOpen, setIsOpen] = useState(false);
  const label = kind === "template" ? t("New template") : t("New design system");
  return (
    <>
      <Button size="sm" aria-label={label} onClick={() => setIsOpen(true)}>
        <PlusIcon data-icon="inline-start" />
        <span className="max-sm:hidden">{label}</span>
        <span className="sm:hidden">{t("New")}</span>
      </Button>
      <Panel open={isOpen} onOpenChange={setIsOpen}>
        <PanelContent
          className={kind === "template" ? "data-[side=right]:sm:max-w-2xl" : ""}
          isTall={kind === "template"}
        >
          <PanelHeader>
            <PanelTitle>{label}</PanelTitle>
            <PanelDescription>
              {t("Files with React components. How they are made is in the docs.")}{" "}
              <a
                href={GUIDE}
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-4"
              >
                {t("Read more")}
              </a>
            </PanelDescription>
          </PanelHeader>
          {isOpen && <Adding kind={kind} onDone={() => setIsOpen(false)} />}
        </PanelContent>
      </Panel>
    </>
  );
}

function Adding({ kind, onDone }: AddTemplateProps & { onDone: () => void }) {
  const [part, setPart] = useState("library");
  const { run, busy, message } = useAction();
  if (kind === "design_system") return <Upload kind={kind} onDone={onDone} />;
  return (
    <>
      <div className="px-6 pb-3">
        <Views
          views={[
            { id: "library", title: t("Library") },
            { id: "files", title: t("Own files") },
          ]}
          current={part}
          onChange={setPart}
        />
      </div>
      {message?.failed && <FieldError className="px-6 pb-3">{message.text}</FieldError>}
      {part === "files" ? (
        <Upload kind={kind} onDone={onDone} />
      ) : (
        <TemplatePicker
          about={undefined}
          onlyLibrary
          isBusy={busy}
          onChoose={(offer) =>
            run(async () => {
              if (!("entry" in offer)) return;
              const id = await takeFromLibrary(offer.entry);
              onDone();
              navigate(hrefOf({ type: "template", id }));
            })
          }
        />
      )}
    </>
  );
}

function Upload({ kind, onDone }: AddTemplateProps & { onDone: () => void }) {
  const designs = useList("design_system").toSorted((a, b) => titleOf(a).localeCompare(titleOf(b)));
  const [chosen, setChosen] = useState("");
  const designSystemId = chosen || designs[0]?.id || "";
  const { run, busy, message } = useAction();
  const upload = ([file]: File[]) =>
    file &&
    run(async () => {
      const { id } = await publish(file, {
        kind,
        ...(kind === "template" && { designSystemId }),
      });
      onDone();
      navigate(hrefOf({ type: kind, id }));
    });
  if (kind === "template" && !designs.length)
    return <Nothing icon={places.designs.icon} title={t("Add a design system first")} />;
  return (
    <div className="flex flex-col gap-4 px-6 pb-6">
      {kind === "template" && (
        <Views
          views={designs.map((each) => ({ id: each.id, title: titleOf(each) }))}
          current={designSystemId}
          onChange={setChosen}
        />
      )}
      <DropZone
        isSingle
        accept={ZIP}
        types="ZIP"
        label={t("Drop the ZIP here")}
        onFiles={(files) => void upload(files)}
      />
      {busy && <Checking />}
      {message && <Said {...message} />}
    </div>
  );
}
