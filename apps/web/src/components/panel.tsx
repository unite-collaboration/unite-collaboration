import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer";
import { XIcon } from "lucide-react";
import { type ComponentProps, createContext, type ReactNode, useContext, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useIsPhone } from "@/hooks/use-mobile";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const IsDrawer = createContext(false);

interface PanelProps {
  open: boolean;
  /** `isDecided` is whether somebody has pressed a button for it, and not only touched something else. */
  onOpenChange: (open: boolean, isDecided: boolean) => void;
  children: ReactNode;
}

/**
 * What comes over the page to do one thing: from the right, and on a phone from below, where a finger can pull it away again. The
 * parts are those of `Sheet` and `Drawer`.
 */
export function Panel({ open, onOpenChange, children }: PanelProps) {
  const isPhone = useIsPhone();
  // Whoever turns the phone goes on with what is open.
  const [isDrawer, setIsDrawer] = useState(isPhone);
  if (!open && isDrawer !== isPhone) setIsDrawer(isPhone);
  const change = (next: boolean, { reason }: { reason: string }) =>
    onOpenChange(next, reason === "close-press");
  return (
    <IsDrawer value={isDrawer}>
      {isDrawer ? (
        <Drawer open={open} onOpenChange={change} showSwipeHandle>
          <DrawerPrimitive.VirtualKeyboardProvider>
            {children}
          </DrawerPrimitive.VirtualKeyboardProvider>
        </Drawer>
      ) : (
        <Sheet open={open} onOpenChange={change}>
          {children}
        </Sheet>
      )}
    </IsDrawer>
  );
}

interface PanelContentProps extends Pick<ComponentProps<typeof SheetContent>, "initialFocus"> {
  /** How wide it is at the side. */
  className?: string;
  /** Not where there is a button to cancel. */
  hasClose?: boolean;
  /** Uses all of the height on a phone, for what has a lot in it. */
  isTall?: boolean;
  children: ReactNode;
}

export function PanelContent(props: PanelContentProps) {
  const { className, hasClose = true, isTall = false, initialFocus, children } = props;
  const isDrawer = useContext(IsDrawer);
  const close = hasClose && (
    <PanelClose
      render={<Button variant="ghost" size="icon-sm" className="absolute top-4 right-4" />}
      aria-label={t("Close")}
    >
      <XIcon />
    </PanelClose>
  );
  const focus = initialFocus !== undefined && { initialFocus };
  if (isDrawer)
    return (
      <DrawerContent
        {...focus}
        className={cn(
          "pb-[var(--drawer-keyboard-inset,0px)] data-[swipe-axis=y]:[--drawer-content-max-height:calc(100dvh-var(--top)-1.5rem)]",
          isTall && "[--drawer-content-height:100dvh]",
        )}
      >
        {children}
        {close}
      </DrawerContent>
    );
  return (
    <SheetContent
      {...focus}
      showCloseButton={false}
      className={cn("gap-0 data-[side=right]:w-full", className)}
    >
      {children}
      {close}
    </SheetContent>
  );
}

export const PanelHeader = ({ className, ...props }: ComponentProps<"div">) =>
  useContext(IsDrawer) ? (
    <DrawerHeader className={cn("px-6 text-left!", className)} {...props} />
  ) : (
    <SheetHeader className={className} {...props} />
  );

export const PanelTitle = (props: { className?: string; children: ReactNode }) =>
  useContext(IsDrawer) ? <DrawerTitle {...props} /> : <SheetTitle {...props} />;

export const PanelDescription = (props: { className?: string; children: ReactNode }) =>
  useContext(IsDrawer) ? <DrawerDescription {...props} /> : <SheetDescription {...props} />;

export const PanelFooter = ({ className, ...props }: ComponentProps<"div">) =>
  useContext(IsDrawer) ? (
    <DrawerFooter
      className={cn("px-6 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]", className)}
      {...props}
    />
  ) : (
    <SheetFooter className={className} {...props} />
  );

export const PanelClose = (props: ComponentProps<typeof SheetClose>) =>
  useContext(IsDrawer) ? <DrawerClose {...props} /> : <SheetClose {...props} />;
