import { use } from "react";
import { Toaster } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SyncProvider } from "@/hooks/use-sync";
import { followKeyboard } from "@/lib/keyboard";
import { followLinks, setAddressBar } from "@/lib/route";
import { Shell } from "@/shell";
import { pageOf, workspace } from "./client";

/** `?at=/tasks`, or `?show=meeting` for one of the records the website speaks about, with `&part=transcript`. */
function now() {
  const { at, show, ...rest } = Object.fromEntries(new URLSearchParams(location.search));
  if (at) return at;
  const page = pageOf(show ?? null);
  if (!page) return "/today";
  return Object.keys(rest).length ? `${page}?${new URLSearchParams(rest)}` : page;
}

setAddressBar({
  read: now,
  write: (href, isStep) => {
    const isSamePage = href.split("?")[0] === now().split("?")[0];
    const address = `${location.pathname}?${new URLSearchParams({ at: href })}`;
    if (!isStep) history.replaceState(history.state, "", address);
    else history.pushState({ isStep, step: Date.now() }, "", address);
    if (isStep && !isSamePage) scrollTo(0, 0);
  },
});
followLinks(true);
followKeyboard();

/** All of the app, as it is, with a server that is only in the memory of this page. */
export default function Whole() {
  const { client } = use(workspace);
  return (
    <TooltipProvider>
      <SyncProvider client={client}>
        <Shell />
      </SyncProvider>
      <Toaster />
    </TooltipProvider>
  );
}
