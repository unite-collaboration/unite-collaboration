import { createHash } from "node:crypto";
import { strToU8, zipSync } from "fflate";
import sharp from "sharp";
import { afterAll, afterEach, beforeAll, describe, expect, it, onTestFinished, vi } from "vitest";
import { Helper, HelperStoppedError } from "../src/background/helper.js";
import { FilesService } from "../src/files/files.service.js";
import { StorageService } from "../src/files/storage.service.js";
import { Device, type Member, startWorkspace } from "./workspace.js";

let workspace: Awaited<ReturnType<typeof startWorkspace>>;
let anna: Member;
let laptop: Device;
let phone: Device;

beforeAll(async () => {
  workspace = await startWorkspace();
  anna = await workspace.addMember("human", "Anna");
  laptop = await Device.start(workspace.url, anna);
  phone = await Device.start(workspace.url, await workspace.addMember("human", "Ben"));
});

afterAll(async () => {
  laptop.crash();
  phone.crash();
  await workspace.stop();
});

afterEach(() => vi.restoreAllMocks());

const slow = { timeout: 15_000, interval: 50 };
const contentOn = (device: Device, id: string) => device.client.get(id)?.content;
const request = (path: string, init: RequestInit = {}) =>
  fetch(`${workspace.url}/api/${path}`, {
    ...init,
    headers: { authorization: `Bearer ${anna.token}`, ...init.headers },
  });
const hashOf = (content: Uint8Array | string) => createHash("sha256").update(content).digest("hex");
const upload = (hash: string, body: string | Uint8Array<ArrayBuffer>) =>
  request(`blobs/${hash}`, {
    method: "PUT",
    body,
    headers: { "content-type": "application/octet-stream" },
  });

async function drawText(...lines: string[]) {
  const text = lines.map((line, i) => `<text x="60" y="${100 + i * 90}">${line}</text>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="500"><rect width="100%" height="100%" fill="white"/><g font-family="sans-serif" font-size="44">${text}</g></svg>`;
  return new Uint8Array(await sharp(Buffer.from(svg)).png().toBuffer());
}

/** The smallest PDF that has a page with text. */
function writePdf(text: string) {
  const stream = `BT /F1 24 Tf 40 100 Td (${text}) Tj ET`;
  return `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 500 200]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj
4 0 obj<</Length ${stream.length}>>stream
${stream}
endstream endobj
5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj
trailer<</Root 1 0 R>>`;
}

async function addAndRead(name: string, content: BlobPart, type = "") {
  const id = await laptop.client.addFile(new File([content], name, { type }));
  await vi.waitFor(() => expect(contentOn(phone, id)?.state).toMatch(/done|failed/), slow);
  return { id, ...contentOn(phone, id) };
}

it("brings a file from one device to another and reads what is in it", async () => {
  const picture = await drawText("Rechnung 4711", "Gerüst für die Außenfassade");
  const { id, state, text, preview } = await addAndRead("scan.png", picture, "image/png");
  expect({ state, preview }).toEqual({ state: "done", preview: true });
  expect(text).toContain("Rechnung 4711");
  expect(text).toContain("Gerüst für die Außenfassade");

  const received = await phone.client.readFile(id);
  expect(hashOf(new Uint8Array(await (received as Blob).arrayBuffer()))).toBe(hashOf(picture));
  expect((await phone.client.readFile(id, "preview"))?.type).toBe("image/webp");
  phone.goOffline();
  expect((await phone.client.readFile(id))?.size).toBe(picture.length);
  phone.goOnline();
  expect(
    await workspace.sql.query("select from entity_version where entity_id = $1", [id]),
  ).toHaveProperty("rowCount", 1);
});

it("reads PDF, Word, Excel, OpenDocument and text files", async () => {
  const office = (files: Record<string, string>) =>
    zipSync(Object.fromEntries(Object.entries(files).map(([n, xml]) => [n, strToU8(xml)])));
  const word = office({
    "word/document.xml":
      '<w:document xmlns:w="x"><w:body><w:p w:id="1"><w:pPr/><w:r><w:t xml:space="preserve">Angebot </w:t></w:r><w:r><w:t>Müller &amp; Söhne</w:t></w:r></w:p><w:p/><w:p><w:r><w:t>Zweiter Absatz</w:t></w:r></w:p></w:body></w:document>',
  });
  const excel = office({
    "xl/sharedStrings.xml":
      "<sst><si><t>Miete</t></si><si><r><t>Bü</t></r><r><t>ro</t></r></si></sst>",
    "xl/worksheets/sheet1.xml":
      '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" s="1"/><c r="C1"><v>1200.5</v></c></row><row r="2"><c r="A2" t="s"><v>1</v></c><c r="B2" t="inlineStr"><is><t>direkt</t></is></c></row></sheetData></worksheet>',
  });
  const open = office({
    "content.xml":
      "<office:document-content><text:h>Titel</text:h><text:p>Ein<text:tab/>Text <text:span>fett</text:span></text:p></office:document-content>",
  });
  const results = await Promise.all([
    addAndRead("offer.pdf", writePdf("Dachsanierung 2027"), "application/pdf"),
    addAndRead("offer.docx", word as BlobPart),
    addAndRead("plan.xlsx", excel as BlobPart),
    addAndRead("notes.odt", open as BlobPart),
    addAndRead("notes.txt", "Grüße\r\naus Wien"),
    addAndRead("old.csv", new Uint8Array([0x4b, 0xf6, 0x6c, 0x6e])),
  ]);
  expect(results.map(({ state, text }) => ({ state, text }))).toEqual(
    [
      "Dachsanierung 2027",
      "Angebot Müller & Söhne\n\nZweiter Absatz",
      "Miete | 1200.5\nBüro | direkt",
      "Titel\nEin Text fett",
      "Grüße\r\naus Wien",
      "Köln",
    ].map((text) => ({ state: "done", text })),
  );
  expect(results[0]?.preview).toBe(true);
});

it("keeps files usable that cannot be read", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const broken = [
    await addAndRead("broken.pdf", "%PDF-1.7 and then nothing", "application/pdf"),
    await addAndRead("broken.zip", new Uint8Array([0x50, 0x4b, 3, 4, 9, 9, 9])),
    await addAndRead("broken.png", new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0])),
    await addAndRead("empty", ""),
  ];
  for (const { id } of broken) expect((await request(`files/${id}/content`)).status).toBe(200);
  // The next file is still read.
  expect(await addAndRead("fine.txt", "All good")).toMatchObject({
    state: "done",
    text: "All good",
  });
});

it("adds files offline, survives a crash, and uploads them later", async () => {
  laptop.goOffline();
  const id = await laptop.client.addFile(new File(["Written on a plane"], "plane.txt"));
  expect(contentOn(laptop, id)?.state).toBe("missing");
  laptop.crash();
  await laptop.start();
  expect(await (await laptop.client.readFile(id))?.text()).toBe("Written on a plane");
  laptop.goOnline();
  await vi.waitFor(() => expect(contentOn(phone, id)?.text).toBe("Written on a plane"), slow);
});

it("sends a file again if the answer was lost, without any harm", async () => {
  const id = await laptop.client.addFile(new File(["Twice"], "twice.txt"));
  await vi.waitFor(() => expect(laptop.client.pendingCount).toBe(0));
  await vi.waitFor(() => expect(contentOn(laptop, id)?.state).toBe("done"), slow);
  const content = "Lost on the way back";
  laptop.uploads = 0;
  laptop.loseAnswerTo("PUT");
  const lost = await laptop.client.addFile(new File([content], "lost.txt"));
  await vi.waitFor(() => expect(laptop.isOffline).toBe(true), slow);
  laptop.goOnline();
  await vi.waitFor(() => expect(contentOn(laptop, lost)?.text).toBe(content), slow);
  await vi.waitFor(() => expect(laptop.uploads).toBeGreaterThanOrEqual(2), slow);
});

it("waits for the bucket while it is away", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const storage = workspace.app.get(StorageService);
  const put = vi.spyOn(storage, "put").mockRejectedValue(new Error("S3 is down"));
  const id = await laptop.client.addFile(new File(["Patience"], "patience.txt"));
  await vi.waitFor(() => expect(laptop.client.uploadProblem).toContain("file storage"), slow);
  // Everything else goes on.
  const task = await laptop.client.create("task", { title: "Not affected" });
  await vi.waitFor(() => expect(phone.client.get(task)).toBeDefined(), slow);
  expect(contentOn(phone, id)?.state).toBe("missing");
  put.mockRestore();
  laptop.client.requestSync();
  await vi.waitFor(() => expect(contentOn(phone, id)?.text).toBe("Patience"), slow);
  await vi.waitFor(() => expect(laptop.client.uploadProblem).toBeUndefined(), slow);
});

it("brings back content the server has lost", async () => {
  const { id } = await addAndRead("backup.txt", "Newer than the backup");
  await workspace.sql.query("delete from blob where hash = $1", [hashOf("Newer than the backup")]);
  await workspace.sql.query("delete from feed_state");
  await workspace.sql.query("insert into feed_state values (gen_random_uuid())");
  laptop.client.requestSync();
  await vi.waitFor(async () => {
    const { rows } = await workspace.sql.query("select state from blob where hash = $1", [
      hashOf("Newer than the backup"),
    ]);
    expect(rows).toEqual([{ state: "done" }]);
  }, slow);
  await vi.waitFor(() => expect(contentOn(laptop, id)?.state).toBe("done"), slow);
});

it("lets others open a file while it is still being read", async () => {
  const storage = workspace.app.get(StorageService);
  const get = storage.get.bind(storage);
  let finish = () => {};
  const held = new Promise<void>((done) => {
    finish = done;
  });
  // Also after a failure: the server cannot stop as long as it waits.
  onTestFinished(() => finish());
  vi.spyOn(storage, "get").mockImplementationOnce(async (...args) => {
    await held;
    return get(...args);
  });
  const id = await laptop.client.addFile(new File(["Take your time"], "slow-to-read.txt"));
  await vi.waitFor(() => expect(contentOn(phone, id)?.state).toBe("waiting"), slow);
  expect(await (await phone.client.readFile(id))?.text()).toBe("Take your time");
  finish();
  await vi.waitFor(() => expect(contentOn(phone, id)?.state).toBe("done"), slow);
}, 20_000);

it("uploads what was added during an upload right after it", async () => {
  const storage = workspace.app.get(StorageService);
  const put = storage.put.bind(storage);
  let finish = () => {};
  const held = new Promise<void>((done) => {
    finish = done;
  });
  // Also after a failure: the server cannot stop as long as it waits.
  onTestFinished(() => finish());
  vi.spyOn(storage, "put").mockImplementationOnce(async (...args) => {
    await held;
    await put(...args);
  });
  const first = await laptop.client.addFile(new File(["A slow one"], "slow.txt"));
  await vi.waitFor(() => expect(storage.put).toHaveBeenCalled(), slow);
  const second = await laptop.client.addFile(new File(["Added meanwhile"], "next.txt"));
  await vi.waitFor(() => expect(phone.client.get(second)).toBeDefined(), slow);
  finish();
  await vi.waitFor(() => {
    for (const id of [first, second]) expect(contentOn(phone, id)?.state).toBe("done");
  }, slow);
}, 20_000);

it("gets every file through on a bad connection", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const seed = Number(process.env.CHAOS_SEEDS?.split(",")[0] ?? 7);
  let state = seed;
  const random = (limit: number) => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return Math.floor((state / 2_147_483_648) * limit);
  };
  const devices = [laptop, phone];
  const storage = workspace.app.get(StorageService);
  const put = storage.put.bind(storage);
  vi.spyOn(storage, "put").mockImplementation(async (...args) => {
    if (random(3) === 0) throw new Error("S3 hiccup");
    await put(...args);
  });
  const expected = new Map<string, string>();
  for (let step = 0; step < 60; step++) {
    const device = devices[random(2)] as Device;
    const action = random(6);
    if (action <= 1) {
      // Now and then the same content under another name.
      const content = `Chaos ${seed} ${random(12)}`;
      expected.set(await device.client.addFile(new File([content], `${step}.txt`)), content);
    } else if (action === 2) device.goOffline();
    else if (action === 3) device.goOnline();
    else if (action === 4) device.loseAnswerTo(random(2) ? "PUT" : "POST");
    else {
      device.crash();
      await device.start();
    }
    await new Promise((done) => setTimeout(done, random(30)));
  }
  await vi.waitFor(
    () => {
      // Both first: one may wait for what only the other has.
      for (const device of devices) device.goOnline();
      for (const device of devices) {
        for (const [id, content] of expected) {
          expect(contentOn(device, id)).toMatchObject({ state: "done", text: content });
        }
      }
    },
    { timeout: 30_000, interval: 300 },
  );
}, 60_000);

it("accepts only what the hash promises, and only from members", async () => {
  expect((await upload(hashOf("one thing"), "another thing")).status).toBe(400);
  expect((await upload("../../etc/passwd", "x")).status).toBe(404);
  expect((await upload("x".repeat(64), "x")).status).toBe(400);
  const { status } = await fetch(`${workspace.url}/api/blobs/${hashOf("x")}`, {
    method: "PUT",
    body: "x",
  });
  expect(status).toBe(401);
  const { rows } = await workspace.sql.query("select from blob where hash = $1", [
    hashOf("one thing"),
  ]);
  expect(rows).toHaveLength(0);
});

it("never lets a file act as part of the app", async () => {
  const page = "<script>alert(1)</script>";
  const html = await addAndRead('"evil"\r\nx: 1 ü.html', page, "text/html");
  const response = await request(`files/${html.id}/content`);
  expect(response.headers.get("content-type")).toBe("application/octet-stream");
  expect(response.headers.get("content-disposition")).toMatch(
    /^attachment; filename\*=UTF-8''%22evil%22/,
  );
  expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9">${page}</svg>`;
  const drawing = await addAndRead("a.svg", svg, "image/svg+xml");
  const shown = await request(`files/${drawing.id}/content`);
  expect(shown.headers.get("content-security-policy")).toContain("sandbox");
  // What is still on this device only has to be just as harmless.
  laptop.goOffline();
  const local = await laptop.client.addFile(new File([page], "x.html", { type: "text/html" }));
  expect((await laptop.client.readFile(local))?.type).not.toBe("text/html");
  laptop.goOnline();
});

it("sends parts of a file, so that videos can be skipped through", async () => {
  const { id } = await addAndRead("range.txt", "0123456789");
  const response = await request(`files/${id}/content`, { headers: { range: "bytes=3-5" } });
  expect(response.status).toBe(206);
  expect(await response.text()).toBe("345");
  expect((await request(`files/${id}/content`, { headers: { range: "bytes=99-" } })).status).toBe(
    416,
  );
});

it("survives a helper that crashes or hangs", async () => {
  const helper = new Helper(new URL("./crashing-helper.js", import.meta.url));
  const call = (message: string, timeout = 5_000) => helper.call(message, { timeout });
  const answers = await Promise.allSettled([
    call("hello"),
    call("crash"),
    call("hang", 300),
    call("fail"),
    call("environment"),
  ]);
  helper.stop();
  expect(
    answers.map((answer) => ("value" in answer ? answer.value : answer.reason.message)),
  ).toEqual(["hello", "Crashed", "Took too long", "No", false]);
});

it("ends at once when the server stops, whatever is still to be done", async () => {
  const helper = new Helper(new URL("./crashing-helper.js", import.meta.url));
  const call = (message: string) => helper.call(message, { timeout: 60_000 });
  const running = [call("hang"), call("waiting")];
  helper.stop();
  // Somebody was still fetching the file when the server was told to stop.
  const answers = await Promise.allSettled([...running, call("late")]);
  expect(answers.map((answer) => "reason" in answer && answer.reason)).toEqual(
    Array(3).fill(expect.any(HelperStoppedError)),
  );
});

it("does not hold it against a file when the server stops while reading it", async () => {
  const app = await startWorkspace();
  const member = await app.addMember("human", "Anna");
  const device = await Device.start(app.url, member);
  const storage = app.app.get(StorageService);
  let fetched = () => {};
  const isFetching = new Promise<void>((resolve) => {
    fetched = resolve;
  });
  let goOn = () => {};
  const get = storage.get.bind(storage);
  vi.spyOn(storage, "get").mockImplementation(async (...args) => {
    fetched();
    await new Promise<void>((resolve) => {
      goOn = resolve;
    });
    return get(...args);
  });
  await device.client.addFile(new File(["Offer"], "offer.txt", { type: "text/plain" }), null);
  await isFetching;
  device.crash();
  const service = app.app.get(FilesService);
  const stopping = service.onApplicationShutdown();
  goOn();
  await stopping;
  const { rows } = await app.sql.query("select state, attempts from blob");
  expect(rows).toEqual([{ state: "waiting", attempts: 0 }]);
  await app.stop();
});

const inTrash = (device: Device, id: string) => device.client.trash.some((file) => file.id === id);
const isStored = async (hash: string) =>
  Boolean(await workspace.app.get(StorageService).get(`files/${hash}`));
const clean = () => workspace.app.get(FilesService).cleaning.wake();
const isGone = (hash: string) =>
  vi.waitFor(async () => {
    clean();
    expect(await isStored(hash)).toBe(false);
  }, slow);

describe("trash", () => {
  it("keeps a deleted file until somebody brings it back", async () => {
    const { id } = await addAndRead("undo.txt", "Not so fast");
    await laptop.client.delete("file", id);
    await vi.waitFor(() => expect(inTrash(phone, id)).toBe(true), slow);
    clean();
    const deleted = phone.client.trash.find((file) => file.id === id);
    await phone.client.restore("file", id, deleted?.version ?? 0);
    await vi.waitFor(() => expect(laptop.client.get(id)).toBeDefined(), slow);
    expect(inTrash(laptop, id)).toBe(false);
    expect(await (await phone.client.readFile(id))?.text()).toBe("Not so fast");
  });

  it("erases a file with everything it said, on the server and on every device", async () => {
    const content = "Strictly confidential";
    const hash = hashOf(content);
    const { id } = await addAndRead("secret-plan.txt", content);
    await phone.client.readFile(id);
    const comment = await laptop.client.create("comment", { targetId: id, body: "secret-remark" });
    await vi.waitFor(() => expect(phone.client.get(comment)).toBeDefined(), slow);
    await laptop.client.delete("file", id);
    await laptop.client.erase("file", id);
    expect(inTrash(laptop, id)).toBe(false);
    await isGone(hash);

    const { rows: tables } = await workspace.sql.query(
      "select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'",
    );
    for (const { table_name: table } of tables) {
      const { rows } = await workspace.sql.query(
        `select from "${table}" t where t::text ~* 'confidential|secret-plan|secret-remark|${hash}'`,
      );
      expect(rows, table).toHaveLength(0);
    }
    for (const device of [laptop, phone]) {
      await vi.waitFor(async () => {
        expect(inTrash(device, id)).toBe(false);
        expect(await device.contents()).not.toMatch(/secret|confidential/);
        expect(await device.contents()).not.toContain(hash);
      }, slow);
    }
    expect((await request(`files/${id}/content`)).status).toBe(404);
    // Too late for anything else. The change is refused, and nobody loses it silently.
    await phone.client.restore("file", id, 1);
    await vi.waitFor(
      () => expect(phone.client.rejected.at(-1)?.reason).toContain("for good"),
      slow,
    );
    await phone.client.dismissRejected(phone.client.rejected.at(-1)?.mutation.id ?? "");
  });

  it("empties itself after 30 days, and not before", async () => {
    const old = await addAndRead("old.txt", "Expired");
    const young = await addAndRead("young.txt", "Still time");
    for (const { id } of [old, young]) await laptop.client.delete("file", id);
    await vi.waitFor(() => expect(inTrash(phone, young.id)).toBe(true), slow);
    const age = (id: string, days: number) =>
      workspace.sql.query(
        "update entity set deleted_at = now() - make_interval(days => $2) where id = $1",
        [id, days],
      );
    await age(old.id, 31);
    await age(young.id, 29);
    await isGone(hashOf("Expired"));
    await vi.waitFor(() => expect(inTrash(phone, old.id)).toBe(false), slow);
    expect(inTrash(phone, young.id)).toBe(true);
    expect(await isStored(hashOf("Still time"))).toBe(true);
  });

  it("keeps content another file still has", async () => {
    const first = await addAndRead("one.txt", "Shared");
    const second = await addAndRead("two.txt", "Shared");
    await laptop.client.delete("file", first.id);
    await laptop.client.erase("file", first.id);
    await vi.waitFor(() => expect(inTrash(phone, first.id)).toBe(false), slow);
    clean();
    await new Promise((done) => setTimeout(done, 300));
    expect((await request(`files/${second.id}/content`)).status).toBe(200);
    expect(await (await phone.client.readFile(second.id))?.text()).toBe("Shared");
  });

  it("takes a file that is added again while it is being removed", async () => {
    const storage = workspace.app.get(StorageService);
    const remove = storage.delete.bind(storage);
    let finish = () => {};
    const held = new Promise<void>((done) => {
      finish = done;
    });
    onTestFinished(() => finish());
    const { id } = await addAndRead("again.txt", "Changed my mind");
    const removing = vi.spyOn(storage, "delete").mockImplementationOnce(async (key) => {
      await held;
      await remove(key);
    });
    await laptop.client.delete("file", id);
    await laptop.client.erase("file", id);
    await vi.waitFor(() => {
      clean();
      expect(removing).toHaveBeenCalled();
    }, slow);
    const again = await laptop.client.addFile(new File(["Changed my mind"], "again.txt"));
    await vi.waitFor(() => expect(phone.client.get(again)).toBeDefined(), slow);
    finish();
    await vi.waitFor(() => expect(contentOn(phone, again)?.state).toBe("done"), slow);
    expect(await isStored(hashOf("Changed my mind"))).toBe(true);
  }, 20_000);

  it("only erases what is in the trash, and tries again if the bucket is away", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { id } = await addAndRead("stays.txt", "Stubborn");
    await laptop.client.erase("file", id);
    await vi.waitFor(() => expect(laptop.client.rejected).toHaveLength(1), slow);
    expect(laptop.client.get(id)).toBeDefined();
    await laptop.client.dismissRejected(laptop.client.rejected[0]?.mutation.id ?? "");

    const storage = workspace.app.get(StorageService);
    vi.spyOn(storage, "delete").mockRejectedValueOnce(new Error("S3 is down"));
    await laptop.client.delete("file", id);
    await laptop.client.erase("file", id);
    await isGone(hashOf("Stubborn"));
  });

  it("removes uploads that never got an entry", async () => {
    const hash = hashOf("Orphan");
    await request(`blobs/${hash}`, {
      method: "PUT",
      headers: { "content-type": "application/octet-stream" },
      body: "Orphan",
    });
    clean();
    await new Promise((done) => setTimeout(done, 300));
    expect(await isStored(hash)).toBe(true);
    await workspace.sql.query(
      "update blob set uploaded_at = now() - interval '2 days' where hash = $1",
      [hash],
    );
    await isGone(hash);
  });
});
