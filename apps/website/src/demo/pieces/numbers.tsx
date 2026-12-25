import { useMoney } from "@/hooks/use-settings";
import { useList } from "@/hooks/use-sync";
import { Stage } from "../stage";

/** A number from the workspace as a headline. It follows what somebody changes next to it. */
function Headline({ value, note }: { value: string; note: string }) {
  return (
    <p className="flex flex-col gap-2">
      <span className="font-display font-semibold text-5xl tabular-nums tracking-tight sm:text-7xl">
        {value}
      </span>
      <span className="text-muted-foreground">{note}</span>
    </p>
  );
}

function Worth() {
  const money = useMoney();
  const open = useList("opportunity").filter(({ data }) => !["won", "lost"].includes(data.stage));
  const sum = open.reduce((total, { data }) => total + (data.amount ?? 0), 0);
  return <Headline value={money(sum, 0)} note={`in ${open.length} open deals`} />;
}

export const WorthPiece = () => (
  <Stage>
    <Worth />
  </Stage>
);
