import { withCollaboration } from "@blocknote/core/yjs";
import { useCreateBlockNote } from "@blocknote/react";
import { BlockNoteView } from "@blocknote/shadcn";
import "@blocknote/shadcn/style.css";
import { BODY_FRAGMENT, fileUrl } from "@unite/contracts";
import type { Body } from "@unite/sync";
import { useEffect, useState } from "react";
import { connectAwareness } from "./awareness";
import { showableUrl } from "./files";
import { colorOf } from "./presence";
import { rememberedActor } from "./session";
import { useSync } from "./use-sync";

export default function Editor({ body, entityId }: { body: Body; entityId: string }) {
  const client = useSync();
  const [connection, setConnection] = useState<ReturnType<typeof connectAwareness>>();

  useEffect(() => {
    const opened = connectAwareness(client, body.doc, entityId);
    setConnection(opened);
    return () => {
      setConnection(undefined);
      opened.disconnect();
    };
  }, [client, body, entityId]);

  return connection && <Surface body={body} entityId={entityId} awareness={connection.awareness} />;
}

interface SurfaceProps {
  body: Body;
  entityId: string;
  awareness: ReturnType<typeof connectAwareness>["awareness"];
}

function Surface({ body, awareness, entityId }: SurfaceProps) {
  const client = useSync();
  const { actors } = client;
  const actor = rememberedActor();
  const editor = useCreateBlockNote(
    withCollaboration({
      uploadFile: async (file) => fileUrl(await client.addFile(file, entityId)),
      resolveFileUrl: (url) => showableUrl(client, url),
      collaboration: {
        fragment: body.doc.getXmlFragment(BODY_FRAGMENT),
        user: { name: actor?.name ?? "", color: colorOf(actors, actor?.id ?? "") },
        provider: { awareness },
      },
    }),
    [body, awareness],
  );
  return <BlockNoteView editor={editor} theme="light" aria-label="Text" />;
}
