import type { ReactNode } from "react";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface SettingsCardProps {
  title: string;
  description?: string | undefined;
  action?: ReactNode;
  children: ReactNode;
}

/** One topic of the settings. */
export const SettingsCard = ({ title, description, action, children }: SettingsCardProps) => (
  <Card>
    <CardHeader>
      <CardTitle>
        <h2>{title}</h2>
      </CardTitle>
      {description && <CardDescription>{description}</CardDescription>}
      {action && <CardAction>{action}</CardAction>}
    </CardHeader>
    <CardContent className="flex flex-col items-start gap-6">{children}</CardContent>
  </Card>
);
