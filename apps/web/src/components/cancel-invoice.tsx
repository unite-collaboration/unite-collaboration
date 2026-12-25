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
import { useClient } from "@/hooks/use-sync";
import type { Invoice } from "@/lib/finances";
import { t } from "@/lib/i18n";

/** Asks first: an invoice that is taken back stays that way. */
export function CancelInvoice({ invoice, onClose }: { invoice: Invoice; onClose: () => void }) {
  const client = useClient();
  return (
    <AlertDialog open onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t("Cancel the invoice {number}?", { number: invoice.data.number ?? "" })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t(
              "It stays, and another invoice takes it back. Send that one to your customer, too. This cannot be undone.",
            )}
            {invoice.data.payments.length > 0 &&
              ` ${t("What was paid for it no longer counts: enter it at the new invoice, or pay it back.")}`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("Keep it")}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={() => {
              onClose();
              void client.update("invoice", invoice.id, { status: "cancelled" });
            }}
          >
            {t("Cancel invoice")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
