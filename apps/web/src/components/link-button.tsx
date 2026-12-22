import type { VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type LinkButtonProps = ComponentProps<"a"> & VariantProps<typeof buttonVariants>;

/** Looks like a button and leads somewhere. `Button` would be read out as a button, not as a link. */
export const LinkButton = ({ variant, size, className, ...props }: LinkButtonProps) => (
  <a className={cn(buttonVariants({ variant, size }), className)} {...props} />
);
