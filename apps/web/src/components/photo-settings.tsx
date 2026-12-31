import { type Account, type Actor, photoUrl } from "@unite/contracts";
import { ImageUpIcon, RotateCcwIcon, Trash2Icon } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useAction } from "@/hooks/use-action";
import { useActors } from "@/hooks/use-sync";
import { accountApi } from "@/lib/account";
import { t } from "@/lib/i18n";
import { toPortrait } from "@/lib/portrait";
import { rememberedActor } from "@/lib/session";
import { ActionButton, Message } from "./form";
import { Person } from "./presence";
import { SettingsCard } from "./settings-card";

interface PhotoSettingsProps {
  account: Account | null;
  onChange: () => Promise<unknown>;
}

/** How others recognise somebody. The picture comes from Google, until they choose another one. */
export function PhotoSettings({ account, onChange }: PhotoSettingsProps) {
  const input = useRef<HTMLInputElement>(null);
  const { run, busy, message } = useAction();
  const me = rememberedActor();
  const actor = useActors().find(({ id }) => id === me?.id) ?? me;
  if (!actor) return null;

  const choose = (file: Blob) =>
    run(async () => {
      await accountApi.setPhoto({ image: await toPortrait(file) });
      await onChange();
    });

  const remove = (from: Actor) =>
    run(async () => {
      // It is nowhere else, so it is kept until the note is gone.
      const before = await fetch(photoUrl(from)).then((response) => response.blob());
      await accountApi.removePhoto();
      await onChange();
      const note = toast.add({
        title: t("Your picture was removed"),
        actionProps: {
          children: t("Undo"),
          onClick: () => {
            void choose(before);
            toast.close(note);
          },
        },
      });
    });

  return (
    <SettingsCard
      title={t("Profile picture")}
      description={t("Everyone sees it. With Google, it comes from there until you choose one.")}
    >
      <div className="flex flex-wrap items-center gap-4">
        <span className="*:size-20! [&_[data-slot=avatar-fallback]]:text-2xl">
          <Person actor={actor} size="lg" />
        </span>
        <div className="flex flex-col gap-2">
          <span className="font-medium">{actor.name}</span>
          <div className="flex flex-wrap gap-2">
            <ActionButton
              variant="outline"
              size="sm"
              busy={busy}
              onClick={() => input.current?.click()}
            >
              <ImageUpIcon data-icon="inline-start" />
              {t("Choose a picture")}
            </ActionButton>
            {account?.hasOwnPhoto && (
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => void remove(actor)}>
                {account.hasProviderPhoto ? (
                  <RotateCcwIcon data-icon="inline-start" />
                ) : (
                  <Trash2Icon data-icon="inline-start" />
                )}
                {account.hasProviderPhoto
                  ? t("Use the one from your account")
                  : t("Remove the picture")}
              </Button>
            )}
          </div>
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        aria-label={t("Choose a picture")}
        onChange={(event) => {
          const [file] = event.target.files ?? [];
          event.target.value = "";
          if (file) void choose(file);
        }}
      />
      <Message message={message} />
    </SettingsCard>
  );
}
