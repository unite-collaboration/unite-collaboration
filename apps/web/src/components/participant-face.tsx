import { ContactIcon, UserIcon } from "lucide-react";
import { useActors } from "@/hooks/use-sync";
import { Person } from "./presence";

interface ParticipantFaceProps {
  who: { actorId: string | null; contactId: string | null };
  size?: "sm" | "default";
}

/** The face of a member, or what kind of person it is. The name stands next to it. */
export function ParticipantFace({ who, size = "sm" }: ParticipantFaceProps) {
  const actor = useActors().find(({ id }) => id === who.actorId);
  if (actor) return <Person actor={actor} size={size} />;
  const Icon = who.contactId ? ContactIcon : UserIcon;
  return <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />;
}
