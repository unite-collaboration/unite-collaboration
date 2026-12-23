import { type ReactNode, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LivingLogo } from "./living-logo";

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
    <main className="flex min-h-svh w-full items-center justify-center bg-background p-6 md:p-10">
      <div className="flex w-full max-w-sm flex-col gap-8">
        <LivingLogo className="size-32 self-center" />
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
