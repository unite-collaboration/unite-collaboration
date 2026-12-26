import type { CustomerEvent, CustomerMail } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { ArrowDownLeftIcon, ArrowUpRightIcon, CalendarIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useCorrespondence } from "@/hooks/use-correspondence";
import { useActors, useList } from "@/hooks/use-sync";
import { dayOf, useToday } from "@/hooks/use-today";
import { describeDay, timeOf } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { Ago } from "./ago";
import { NamedPerson } from "./presence";
import { Section } from "./section";
import { TableFrame } from "./table-frame";
import { TopicPart } from "./topic";

/** Emails and appointments with a customer, from the Google accounts of those who share theirs. */
export function CorrespondenceWith({ entity }: { entity: LocalEntity<"company" | "contact"> }) {
  const found = useCorrespondence(entity);
  if (!found?.mails.length && !found?.events.length) return null;
  const { mails, events, isShared, isComplete } = found;
  const next = events.filter(({ isOver }) => !isOver);
  const over = events.filter(({ isOver }) => isOver);
  return (
    <Section
      title={t("Emails and appointments")}
      note={
        <a
          href="/settings/account"
          className="inline-flex items-center text-xs hover:text-foreground hover:underline pointer-coarse:min-h-11"
        >
          {isShared ? t("Yours are shared") : t("Only you see yours")}
        </a>
      }
    >
      <TableFrame>
        {[
          { title: t("Next appointments"), events: next },
          { title: t("Past appointments"), events: over },
        ].map(({ title, events }) => (
          <Part key={title} title={title} isEmpty={!events.length}>
            {events.map((event) => (
              <EventRow key={event.id} event={event} />
            ))}
          </Part>
        ))}
        <Part title={t("Emails")} isEmpty={!mails.length}>
          {mails.map((mail) => (
            <MailRow key={mail.id} mail={mail} showsWho={entity.type === "company"} />
          ))}
        </Part>
      </TableFrame>
      {!isComplete && (
        <p className="text-muted-foreground text-xs">
          {t("Google did not answer for everybody, so something may be missing.")}
        </p>
      )}
    </Section>
  );
}

function Part({
  title,
  isEmpty,
  children,
}: {
  title: string;
  isEmpty: boolean;
  children: ReactNode;
}) {
  if (isEmpty) return null;
  return (
    <TopicPart title={title}>
      <ul className="flex flex-col divide-y">{children}</ul>
    </TopicPart>
  );
}

function MailRow({ mail, showsWho }: { mail: CustomerMail; showsWho: boolean }) {
  const contact = useList("contact").find(
    ({ data }) => data.email.trim().toLowerCase() === mail.address,
  );
  const Direction = mail.isFromCustomer ? ArrowDownLeftIcon : ArrowUpRightIcon;
  return (
    <Row
      href={mail.href}
      icon={
        <>
          <Direction aria-hidden="true" className="size-4" />
          <span className="sr-only">{mail.isFromCustomer ? t("Received") : t("Sent")}</span>
        </>
      }
      title={mail.subject || t("Without a subject")}
      when={<Ago at={mail.at} />}
      actorIds={[mail.actorId]}
    >
      {showsWho && <span className="text-foreground">{contact?.data.name ?? mail.address} </span>}
      {mail.preview}
    </Row>
  );
}

function EventRow({ event }: { event: CustomerEvent }) {
  const today = useToday();
  const { title, startsAt, isAllDay, actorIds, href } = event;
  const day = describeDay(isAllDay ? startsAt : dayOf(startsAt), today);
  return (
    <Row
      href={href}
      icon={<CalendarIcon aria-hidden="true" className="size-4" />}
      title={title || t("Without a title")}
      when={isAllDay ? day : `${day}, ${timeOf(startsAt)}`}
      actorIds={actorIds}
    />
  );
}

interface RowProps {
  /** Only for whoever can open it at Google. */
  href: string | null;
  icon: ReactNode;
  title: string;
  when: ReactNode;
  actorIds: string[];
  children?: ReactNode;
}

const looks = "flex min-h-11 min-w-0 flex-1 gap-2 px-4 py-2.5";

function Row({ href, icon, title, when, actorIds, children }: RowProps) {
  const actors = useActors();
  const people = actorIds.flatMap((id) => actors.find((actor) => actor.id === id) ?? []);
  const content = (
    <>
      <span className="flex h-5 shrink-0 items-center text-muted-foreground">{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex flex-wrap items-baseline gap-x-3">
          <span className="wrap-anywhere mr-auto min-w-0 font-medium">{title}</span>
          <span className="shrink-0 text-muted-foreground text-xs">{when}</span>
        </span>
        <span className="wrap-anywhere line-clamp-2 text-muted-foreground text-xs empty:hidden">
          {children}
        </span>
      </span>
    </>
  );
  return (
    <li className="flex items-center gap-2 pr-4 transition-colors has-[a:hover]:bg-muted/50">
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          className={`${looks} rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset`}
        >
          {content}
        </a>
      ) : (
        <div className={looks}>{content}</div>
      )}
      {/* Whose mailbox or calendar it is from. */}
      <span className="flex shrink-0 gap-1">
        {people.map((actor) => (
          <NamedPerson key={actor.id} actor={actor} />
        ))}
      </span>
    </li>
  );
}
