import { describeTime } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { AudioLinesIcon } from "lucide-react";
import { useClient, useList } from "@/hooks/use-sync";
import { useHasTranscript } from "@/hooks/use-transcript";
import { t } from "@/lib/i18n";
import { hrefOfTime } from "@/lib/links";
import { ideasFrom } from "@/lib/statements";
import { AddRecord } from "./add-record";
import { LinkButton } from "./link-button";
import { RecordRows } from "./record-rows";
import { Section } from "./section";
import { TableFrame } from "./table-frame";

/** Where somebody said something, and which ideas it led to. */
export function FeedbackContent({ feedback }: { feedback: LocalEntity<"feedback"> }) {
  const { id, data } = feedback;
  const client = useClient();
  const hasTranscript = useHasTranscript(data.meetingId ?? "");
  useList("reference");
  useList("idea");
  const ideas = ideasFrom(client, id);
  return (
    <>
      {data.meetingId && hasTranscript && (
        <div className="flex flex-wrap items-center gap-2">
          <LinkButton variant="outline" size="sm" href={hrefOfTime(data.meetingId, data.at)}>
            <AudioLinesIcon data-icon="inline-start" />
            {data.at === null
              ? t("Open the transcript")
              : t("Read on in the transcript at {time}", { time: describeTime(data.at) })}
          </LinkButton>
          {data.alsoAt.length > 0 && (
            <>
              <span className="text-muted-foreground text-sm">{t("and at")}</span>
              {data.alsoAt.map((at) => (
                <LinkButton
                  key={at}
                  variant="outline"
                  size="sm"
                  className="tabular-nums"
                  href={hrefOfTime(data.meetingId ?? "", at)}
                >
                  {describeTime(at)}
                </LinkButton>
              ))}
            </>
          )}
        </div>
      )}
      <Section title={t("Ideas")} action={<AddRecord type="idea" sourceId={id} />}>
        {ideas.length > 0 ? (
          <TableFrame>
            <RecordRows entities={ideas as LocalEntity[]} fields={["status"]} />
          </TableFrame>
        ) : (
          <p className="text-muted-foreground">
            {t("It can be about several ideas, or about none yet.")}
          </p>
        )}
      </Section>
    </>
  );
}
