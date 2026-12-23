import { Component, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import { Entrance } from "./entrance";

/** Instead of an empty page, should the app itself ever fail. What was written is stored already. */
export class Failure extends Component<{ children: ReactNode }, { hasFailed: boolean }> {
  override state = { hasFailed: false };

  static getDerivedStateFromError() {
    return { hasFailed: true };
  }

  override render() {
    if (!this.state.hasFailed) return this.props.children;
    return (
      <Entrance
        title={t("Something went wrong")}
        description={t("Your work is safe on this device.")}
      >
        <Button onClick={() => location.reload()}>{t("Load again")}</Button>
        <Button
          variant="outline"
          onClick={() => {
            location.hash = "#/today";
            location.reload();
          }}
        >
          {t("Go to Today")}
        </Button>
      </Entrance>
    );
  }
}
