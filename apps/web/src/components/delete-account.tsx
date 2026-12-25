import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useAction } from "@/hooks/use-action";
import { useClient } from "@/hooks/use-sync";
import { accountApi } from "@/lib/account";
import { t } from "@/lib/i18n";
import { Message } from "./form";
import { SettingsCard } from "./settings-card";

/** Leaving for good, without having to ask anybody. */
export function DeleteAccount() {
  const client = useClient();
  const action = useAction();
  return (
    <SettingsCard
      title={t("Delete account")}
      description={t(
        "Deletes your address, your picture, what you allowed at Google and the access of all your devices and of your Claude. What you wrote belongs to the workspace and stays there, with your name.",
      )}
    >
      <AlertDialog>
        <AlertDialogTrigger render={<Button variant="destructive" />}>
          {t("Delete account…")}
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Delete your account for good?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                "Nobody can bring it back. If you sign in again later, you start as somebody new.",
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Message message={action.message} />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={action.busy}>{t("Cancel")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={action.busy}
              onClick={() =>
                void action.run(async () => {
                  await accountApi.remove();
                  await client.removeCopy();
                })
              }
            >
              {action.busy && <Spinner data-icon="inline-start" />}
              {t("Delete account")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SettingsCard>
  );
}
