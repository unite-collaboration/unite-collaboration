import { LayersIcon } from "lucide-react";
import { type ReactNode, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface EntranceProps {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}

/** The frame of everything people see before they are in, after the block `login-01` of shadcn. */
export function Entrance({ title, description, children }: EntranceProps) {
  useEffect(() => {
    document.title = "unite";
  }, []);
  return (
    <main className="flex min-h-svh w-full items-center justify-center bg-muted/50 p-6 md:p-10">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <div className="flex items-center gap-2 self-center font-medium">
          <span className="flex size-6 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <LayersIcon className="size-4" />
          </span>
          unite
        </div>
        <Card>
          <CardHeader>
            <CardTitle>
              <h1>{title}</h1>
            </CardTitle>
            {description && <CardDescription>{description}</CardDescription>}
          </CardHeader>
          <CardContent className="flex flex-col gap-6">{children}</CardContent>
        </Card>
      </div>
    </main>
  );
}
