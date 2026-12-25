import type { LocalEntity } from "@unite/sync";
import { useState } from "react";
import { type MeetingPart, meetingParts, partFor } from "@/lib/meetings";
import { isPageOf, setQuery, useAddress } from "@/lib/route";
import { now } from "./use-today";

const isPart = (part: string | null): part is MeetingPart =>
  meetingParts.includes(part as MeetingPart);

/**
 * Which part of a meeting is open. On its page, that is in the address, so that a link can lead to a moment
 * of the transcript. Without that, it depends on how far the meeting is.
 */
export function useMeetingPart({ id, data }: LocalEntity<"meeting">) {
  const { query } = useAddress();
  const isPage = isPageOf(id);
  const params = new URLSearchParams(isPage ? query : "");
  const asked = params.get("part");
  const time = params.get("at");
  const [beside, setBeside] = useState<{ part?: MeetingPart; at?: number }>({});
  const [count, setCount] = useState(0);
  // Nothing moves away from somebody who still writes the agenda when the meeting starts.
  const [opened] = useState(now);
  const part =
    (isPage ? (isPart(asked) ? asked : undefined) : beside.part) ?? partFor(data, opened);
  const at = isPage ? (time === null ? undefined : Number(time)) : beside.at;

  function open(next: MeetingPart, seconds?: number) {
    setCount((current) => current + 1);
    if (!isPage) return setBeside({ part: next, ...(seconds !== undefined && { at: seconds }) });
    setQuery({ part: next, at: seconds === undefined ? "" : String(seconds) });
  }

  return {
    part,
    at: Number.isFinite(at) ? at : undefined,
    /** Changes with every wish, also for the same place. */
    asked: count,
    open,
  };
}
