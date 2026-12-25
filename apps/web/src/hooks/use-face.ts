import { type Actor, photoUrl } from "@unite/contracts";
import { useEffect, useState } from "react";
import { colorOf, initialsOf } from "@/lib/faces";
import { useActors } from "./use-sync";

/** Three times as large as it is shown, for the screen of a phone. */
const SIZE = 96;

async function draw(actor: Actor, color: string): Promise<string> {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const pen = canvas.getContext("2d");
  if (!pen) return "";
  pen.beginPath();
  pen.arc(SIZE / 2, SIZE / 2, SIZE / 2, 0, 2 * Math.PI);
  pen.clip();
  const photo = new Image();
  if (actor.photo) photo.src = photoUrl(actor) ?? "";
  // Offline it may be missing.
  const isThere =
    actor.photo &&
    (await photo.decode().then(
      () => true,
      () => false,
    ));
  if (isThere) {
    const side = Math.min(photo.naturalWidth, photo.naturalHeight);
    const [left, top] = [(photo.naturalWidth - side) / 2, (photo.naturalHeight - side) / 2];
    pen.drawImage(photo, left, top, side, side, 0, 0, SIZE, SIZE);
  } else {
    pen.fillStyle = color;
    pen.fillRect(0, 0, SIZE, SIZE);
    pen.fillStyle = "white";
    pen.font = `500 ${SIZE * 0.42}px ${getComputedStyle(document.body).fontFamily}`;
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillText(initialsOf(actor.name), SIZE / 2, SIZE / 2);
  }
  return canvas.toDataURL("image/png").split(",")[1] ?? "";
}

/** Somebody's face as a picture, for the tabs of the app: the system draws those, and cannot see what is in the page. */
export function useFace(actor: Actor | null, isWanted: boolean) {
  const actors = useActors();
  const color = actor ? colorOf(actors, actor.id) : "";
  const [face, setFace] = useState<string>();
  // Another object with the same person in it is no other face.
  const key = JSON.stringify([actor?.id, actor?.name, actor?.photo, color]);

  useEffect(() => {
    if (!actor || !isWanted) return;
    let isCurrent = true;
    void draw(actor, color).then((picture) => isCurrent && setFace(picture || undefined));
    return () => {
      isCurrent = false;
    };
  }, [key, isWanted]);
  return face;
}
