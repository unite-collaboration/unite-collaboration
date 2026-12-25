import type { Gap } from "@unite/contracts";
import { openOf, settingsDefaults, usualTaxCase } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import {
  CheckIcon,
  CircleAlertIcon,
  CircleCheckIcon,
  CircleXIcon,
  ClockIcon,
  DownloadIcon,
  FileTextIcon,
  MailIcon,
  SendIcon,
} from "lucide-react";
import { useEffect, useId, useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { type InvoiceParts, useInvoice } from "@/hooks/use-invoice";
import { useMoney } from "@/hooks/use-settings";
import { useClient, useList } from "@/hooks/use-sync";
import { today, useToday } from "@/hooks/use-today";
import { dateOfDay, fieldOf, nameOfOption } from "@/lib/fields";
import { type Invoice, markAsPaid, pdfOf } from "@/lib/finances";
import { t } from "@/lib/i18n";
import { hrefOf, titleOf } from "@/lib/links";
import { FieldInput } from "./field-input";
import { LinkButton } from "./link-button";
import { Note } from "./note";

/** What is to be done next with an invoice: from what is missing until the money is there. */
export function InvoiceStep({ invoice }: { invoice: Invoice }) {
  const parts = useInvoice(invoice);
  const { data } = invoice;
  if (data.status === "draft") return <Draft invoice={invoice} parts={parts} />;
  // Only the server gives numbers, so that none is there twice.
  if (!data.number)
    return (
      <Note icon={ClockIcon} tone="amber">
        {t("It gets its number as soon as this device is connected.")}
      </Note>
    );
  if (data.kind === "cancellation") return <Cancellation invoice={invoice} />;
  if (data.status === "cancelled") return <Cancelled invoice={invoice} />;
  if (data.status === "paid")
    return (
      <Note icon={CircleCheckIcon} tone="green" action={<PdfLink invoice={invoice} />}>
        {t("Paid. Nothing is left to do.")}
      </Note>
    );
  return data.sentOn ? <Sent invoice={invoice} /> : <ToSend invoice={invoice} parts={parts} />;
}

/** The invoice as a file. Until it is issued, it says that it is a draft. */
export function PdfLink({ invoice, isMain = false }: { invoice: Invoice; isMain?: boolean }) {
  const isDraft = !invoice.data.number;
  return (
    <LinkButton
      size="sm"
      variant={isMain ? "default" : "outline"}
      href={pdfOf(invoice.id, isMain)}
      target="_blank"
      rel="noreferrer"
    >
      {isMain ? (
        <DownloadIcon data-icon="inline-start" />
      ) : (
        <FileTextIcon data-icon="inline-start" />
      )}
      {isDraft ? t("Preview") : isMain ? t("Download PDF") : t("Show PDF")}
    </LinkButton>
  );
}

interface StepProps {
  invoice: Invoice;
  parts: InvoiceParts;
}

const keyOf = ({ at, field }: Pick<Gap, "at" | "field">) => `${at}.${field}`;

function Draft({ invoice, parts }: StepProps) {
  const client = useClient();
  const { gaps, waiting } = parts;
  /** What was missing stays in sight while somebody fills it in. */
  const [asked, setAsked] = useState<Gap[]>([]);
  useEffect(() => {
    setAsked((before) => {
      const known = new Set(before.map(keyOf));
      const added = gaps.filter((gap) => !known.has(keyOf(gap)));
      return added.length ? [...before, ...added] : before;
    });
  }, [gaps]);
  const open = new Set(gaps.map(keyOf));
  const isReady = !gaps.length && !waiting.length;
  const fields = asked.flatMap((gap) => {
    const target = targetOf(gap, invoice, parts);
    const field = target && fieldOf(target.type, gap.field);
    return target && field ? [{ gap, target, field }] : [];
  });
  const usual = usualTaxCase(parts.settings?.data ?? settingsDefaults, parts.buyer);
  const isUnusual = parts.buyer !== undefined && usual !== invoice.data.taxCase;
  const words = gaps.filter((gap) => gap.at === "items").map(({ field }) => itemGaps[field] ?? "");
  return (
    <section
      aria-label={t("Before it can go out")}
      className="flex flex-col gap-4 rounded-2xl border bg-muted/40 px-4 py-3 text-sm"
    >
      <div className="flex flex-wrap items-center gap-3">
        {isReady ? (
          <CircleCheckIcon aria-hidden="true" className="size-4 shrink-0 text-tone-green" />
        ) : (
          <CircleAlertIcon aria-hidden="true" className="size-4 shrink-0 text-tone-amber" />
        )}
        <p className="min-w-60 flex-1">
          {isReady
            ? t("Everything the law wants is there. Issue it, and it gets its number.")
            : t("A draft. Before you can issue it, this is still missing:")}
        </p>
        <div className="flex flex-wrap gap-2">
          <PdfLink invoice={invoice} />
          <IssueButton invoice={invoice} parts={parts} disabled={!isReady} />
        </div>
      </div>
      {fields.length > 0 && (
        <FieldGroup className="gap-2">
          {fields.map(({ gap, target, field }) => (
            <Missing
              key={keyOf(gap)}
              entity={target}
              field={field}
              isThere={!open.has(keyOf(gap))}
            />
          ))}
        </FieldGroup>
      )}
      {isUnusual && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="min-w-60 flex-1 text-muted-foreground">
            {t("For this customer, VAT is usually: {name}. Leave it if you know better.", {
              name: nameOfOption(usual),
            })}
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void client.update("invoice", invoice.id, { taxCase: usual })}
          >
            {t("Change it")}
          </Button>
        </div>
      )}
      {(words.length > 0 || waiting.length > 0) && (
        <ul className="list-disc pl-5 text-muted-foreground">
          {words.map((word) => (
            <li key={word}>{word}</li>
          ))}
          {waiting.map((advance) => (
            <li key={advance.id}>
              {t("The advance invoice for it is still a draft:")}{" "}
              <a href={hrefOf(advance)} className="text-foreground underline">
                {titleOf(advance)}
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Where something is said that belongs on the invoice. */
function targetOf(
  { at }: Gap,
  invoice: Invoice,
  { settings, company, contact }: InvoiceParts,
): LocalEntity | undefined {
  if (at === "settings") return settings as LocalEntity | undefined;
  if (at === "buyer") return ((company ?? contact) as LocalEntity | undefined) ?? invoice;
  return at === "invoice" ? (invoice as LocalEntity) : undefined;
}

const itemGaps: Record<string, string> = {
  items: t("At least one item, with its price"),
  taxRate: t("A tax rate for every item, or another choice for VAT on the right"),
  unitPrice: t("Prices: they are zero or below"),
  advances: t("More was charged in advance than this adds up to"),
};

interface MissingProps {
  entity: LocalEntity;
  field: NonNullable<ReturnType<typeof fieldOf>>;
  isThere: boolean;
}

function Missing({ entity, field, isThere }: MissingProps) {
  const id = useId();
  const whose =
    entity.type === "invoice" ? "" : entity.type === "settings" ? t("Yours") : titleOf(entity);
  return (
    <Field
      orientation="horizontal"
      className="@max-[24rem]/field-group:flex-col @max-[24rem]/field-group:items-stretch @max-[24rem]/field-group:gap-1 *:data-[slot=field-label]:flex-none"
    >
      <FieldLabel htmlFor={id} className="w-52 flex-wrap gap-x-1.5 font-normal">
        {field.label}
        {whose && <span className="truncate text-muted-foreground text-xs">{whose}</span>}
      </FieldLabel>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <FieldInput id={id} entity={entity} field={field} className="bg-background" />
        <CheckIcon
          aria-label={isThere ? t("There") : undefined}
          aria-hidden={!isThere}
          className={isThere ? "size-4 shrink-0 text-tone-green" : "invisible size-4 shrink-0"}
        />
      </div>
    </Field>
  );
}

function IssueButton({ invoice, parts, disabled }: StepProps & { disabled: boolean }) {
  const client = useClient();
  const money = useMoney();
  const [isAsking, setIsAsking] = useState(false);
  const { company, contact, total } = parts;
  return (
    <>
      <Button size="sm" disabled={disabled} onClick={() => setIsAsking(true)}>
        {t("Issue invoice")}
      </Button>
      <AlertDialog open={isAsking} onOpenChange={setIsAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Issue this invoice?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                "{amount} for {name}. It gets the next number and today’s date, and cannot be changed or deleted after that, only cancelled.",
                { amount: money(total.payable), name: titleOf(company ?? contact) },
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Not yet")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setIsAsking(false);
                void client.update("invoice", invoice.id, { status: "issued" });
              }}
            >
              {t("Issue invoice")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function ToSend({ invoice }: StepProps) {
  const client = useClient();
  const { number, issued } = invoice.data;
  const isGerman = invoice.data.language === "de";
  const subject = `${isGerman ? "Rechnung" : "Invoice"} ${number}`;
  return (
    <Note
      icon={SendIcon}
      tone="amber"
      action={
        <div className="flex flex-wrap gap-2">
          {issued?.buyer.email && (
            <LinkButton size="sm" variant="outline" href={mailTo(issued.buyer.email, subject)}>
              <MailIcon data-icon="inline-start" />
              {t("Write email")}
            </LinkButton>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={() => void client.update("invoice", invoice.id, { sentOn: today() })}
          >
            <CheckIcon data-icon="inline-start" />
            {t("Mark as sent")}
          </Button>
          <PdfLink invoice={invoice} isMain />
        </div>
      }
    >
      {t("Issued. Download it and send it to your customer. The e-invoice is inside the PDF.")}
    </Note>
  );
}

const mailTo = (address: string, subject: string, body = "") =>
  `mailto:${encodeURIComponent(address)}?subject=${encodeURIComponent(subject)}${
    body && `&body=${encodeURIComponent(body)}`
  }`;

function Sent({ invoice }: { invoice: Invoice }) {
  const client = useClient();
  const money = useMoney();
  const { data } = invoice;
  const isLate = data.dueOn !== null && data.dueOn < useToday();
  const open = openOf(data);
  const day = dateOfDay(data.dueOn ?? today());
  const address = data.issued?.buyer.email;
  return (
    <Note
      icon={isLate ? CircleAlertIcon : ClockIcon}
      tone={isLate ? "red" : "blue"}
      action={
        <div className="flex flex-wrap gap-2">
          {isLate && address && (
            <LinkButton
              size="sm"
              variant="outline"
              href={reminderFor(invoice, address, money(open))}
            >
              <MailIcon data-icon="inline-start" />
              {t("Write reminder")}
            </LinkButton>
          )}
          <PdfLink invoice={invoice} />
          <Button size="sm" onClick={() => void markAsPaid(client, invoice as LocalEntity)}>
            <CheckIcon data-icon="inline-start" />
            {t("Mark as paid")}
          </Button>
        </div>
      }
    >
      {isLate
        ? t("{amount} should have been here on {day}.", { amount: money(open), day })
        : t("Sent. {amount} should be here by {day}.", { amount: money(open), day })}
    </Note>
  );
}

/** In the language of the invoice, not in that of whoever writes it. */
function reminderFor({ data }: Invoice, address: string, amount: string) {
  const { number, dueOn, issuedOn } = data;
  const day = (value: string | null) =>
    value
      ? new Date(`${value}T00:00:00`).toLocaleDateString(data.language === "de" ? "de-AT" : "en-GB")
      : "";
  return data.language === "de"
    ? mailTo(
        address,
        `Zahlungserinnerung zur Rechnung ${number}`,
        `Guten Tag,\n\nzur Rechnung ${number} vom ${day(issuedOn)} ist noch kein Zahlungseingang da. Fällig waren ${amount} am ${day(dueOn)}.\n\nBitte überweisen Sie den Betrag in den nächsten Tagen. Hat sich das mit Ihrer Zahlung überschnitten, ist die Sache erledigt.\n\nFreundliche Grüße`,
      )
    : mailTo(
        address,
        `Reminder: invoice ${number}`,
        `Hello,\n\nwe have not received a payment for invoice ${number} of ${day(issuedOn)} yet. ${amount} was due on ${day(dueOn)}.\n\nPlease transfer the amount within the next few days. If you have paid in the meantime, please ignore this message.\n\nKind regards`,
      );
}

function Cancelled({ invoice }: { invoice: Invoice }) {
  const other = useList("invoice").find(({ data }) => data.cancelsId === invoice.id);
  return (
    <Note
      icon={CircleXIcon}
      tone="red"
      action={
        <div className="flex flex-wrap gap-2">
          <PdfLink invoice={invoice} />
          {other && (
            <LinkButton size="sm" variant="outline" href={hrefOf(other)}>
              {t("Go to the cancellation")}
            </LinkButton>
          )}
        </div>
      }
    >
      {t("Cancelled. Send your customer the cancellation, too.")}
    </Note>
  );
}

function Cancellation({ invoice }: { invoice: Invoice }) {
  const { cancelsId, issued } = invoice.data;
  return (
    <Note
      icon={CircleXIcon}
      tone="gray"
      action={
        <div className="flex flex-wrap gap-2">
          {cancelsId && (
            <LinkButton
              size="sm"
              variant="outline"
              href={hrefOf({ type: "invoice", id: cancelsId })}
            >
              {t("Go to the invoice")}
            </LinkButton>
          )}
          <PdfLink invoice={invoice} isMain />
        </div>
      }
    >
      {t("Takes back the invoice {number}.", { number: issued?.cancels?.number ?? "" })}
    </Note>
  );
}
