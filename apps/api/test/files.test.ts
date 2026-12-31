import { createHash } from "node:crypto";
import { type CreateData, type EntityType, relations } from "@unite/contracts";
import { strToU8, zipSync } from "fflate";
import sharp from "sharp";
import { afterAll, afterEach, beforeAll, describe, expect, it, onTestFinished, vi } from "vitest";
import { Helper, HelperStoppedError } from "../src/background/helper.js";
import { FilesService } from "../src/files/files.service.js";
import { StorageService } from "../src/files/storage.service.js";
import { publishForAll } from "./template-files.js";
import { Device, haveSettled, type Member, startWorkspace } from "./workspace.js";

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
function writePdf(text: string, size = "500 200") {
  const stream = `BT /F1 24 Tf 40 100 Td (${text}) Tj ET`;
  return `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${size}]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj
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

  const received = await phone.openFile(id);
  expect(hashOf(new Uint8Array(await (received as Blob).arrayBuffer()))).toBe(hashOf(picture));
  const small = await request(`files/${id}/preview`);
  expect(small.headers.get("content-type")).toBe("image/webp");
  // No device keeps what the server has.
  for (const device of [laptop, phone]) {
    await vi.waitFor(async () => expect(await device.client.localFile(id)).toBeUndefined(), slow);
  }
  expect(
    await workspace.sql.query("select from entity_version where entity_id = $1", [id]),
  ).toHaveProperty("rowCount", 1);
});

it("takes single letters and lines in a photo for what they are, and not for text", async () => {
  const picture = await drawText("4 |", "é 5");
  const { state, text, preview } = await addAndRead("photo.png", picture, "image/png");
  expect({ state, text, preview }).toEqual({ state: "done", text: "", preview: true });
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

it("reads a page that claims to be as large as a house", async () => {
  const plan = writePdf("Plan 2027", "10000 10000");
  const { state, text, preview } = await addAndRead("plan.pdf", plan, "application/pdf");
  expect({ state, text, preview }).toEqual({ state: "done", text: "Plan 2027", preview: true });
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
  expect(await (await laptop.client.localFile(id))?.text()).toBe("Written on a plane");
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

it("keeps a file on the device until it knows that the server has it", async () => {
  const content = "Closed at a bad moment";
  laptop.loseAnswerTo("PUT");
  const id = await laptop.client.addFile(new File([content], "moment.txt"));
  await vi.waitFor(() => expect(laptop.isOffline).toBe(true), slow);
  laptop.crash();
  await workspace.sql.query("delete from blob where hash = $1", [hashOf(content)]);
  await laptop.start();
  expect(await (await laptop.client.localFile(id))?.text()).toBe(content);
  laptop.goOnline();
  await vi.waitFor(() => expect(contentOn(phone, id)?.text).toBe(content), slow);
  await vi.waitFor(async () => expect(await laptop.client.localFile(id)).toBeUndefined(), slow);
}, 20_000);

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
  expect(await (await phone.openFile(id))?.text()).toBe("Take your time");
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
  expect((await laptop.client.localFile(local))?.type).not.toBe("text/html");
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

it("keeps serving files after many downloads were given up", async () => {
  const content = new Uint8Array(3_000_000).fill(120);
  const { id } = await addAndRead("long-video.txt", content);
  // More than there are connections to the bucket.
  for (let round = 0; round < 6; round++) {
    await Promise.all(
      Array.from({ length: 20 }, async (_, index) => {
        const stop = new AbortController();
        const method = index % 4 === 0 ? "HEAD" : "GET";
        const response = await request(`files/${id}/content`, { method, signal: stop.signal });
        expect(response.status).toBe(200);
        if (index % 2) await response.body?.getReader().read();
        stop.abort();
      }),
    );
  }
  const whole = await request(`files/${id}/content`);
  expect((await whole.arrayBuffer()).byteLength).toBe(content.length);
}, 40_000);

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
const isStored = async (hash: string) => {
  const found = await workspace.app.get(StorageService).get(`files/${hash}`);
  // What is not read keeps its connection to the bucket, and there are only so many.
  found?.stream.destroy();
  return Boolean(found);
};
const clean = () => workspace.app.get(FilesService).cleaning.wake();
/** The content goes first, and what is known about it right after that. */
const isGone = (hash: string) =>
  vi.waitFor(async () => {
    clean();
    expect(await stateOf(hash)).toEqual({ stored: false, state: undefined });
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
    expect(await (await phone.openFile(id))?.text()).toBe("Not so fast");
  });

  it("erases a file with everything it said, on the server and on every device", async () => {
    const content = "Strictly confidential";
    const hash = hashOf(content);
    const { id } = await addAndRead("secret-plan.txt", content);
    await phone.openFile(id);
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
    expect(await (await phone.openFile(second.id))?.text()).toBe("Shared");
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

/** What is in the bucket and in the database for some content. */
const stateOf = async (hash: string) => {
  const { rows } = await workspace.sql.query("select state from blob where hash = $1", [hash]);
  return { stored: await isStored(hash), state: rows[0]?.state };
};
const settled = () => haveSettled(workspace, [laptop, phone]);
const open = async (id: string) => {
  const response = await request(`files/${id}/content`);
  // The server does not end while somebody is still downloading.
  await response.body?.cancel();
  return response.status;
};

describe("a file that belongs to something", () => {
  /** A file on a task in a project, with a comment on the file. */
  async function chain(content: string) {
    const { client } = laptop;
    const projectId = await client.create("project", { name: "Project" });
    const taskId = await client.create("task", { title: "Task", projectId });
    const id = await client.addFile(new File([content], "file.txt"), taskId);
    const commentId = await client.create("comment", { targetId: id, body: "About the file" });
    await vi.waitFor(() => expect(contentOn(phone, id)?.state).toBe("done"), slow);
    await settled();
    return { projectId, taskId, id, commentId, hash: hashOf(content) };
  }

  it("goes and comes back with it, however far away the reason is", async () => {
    const all = await chain("Along for the ride");
    await laptop.client.delete("project", all.projectId);
    await settled();
    for (const device of [laptop, phone]) {
      expect(device.client.get(all.id)).toBeUndefined();
      expect(device.client.get(all.commentId)).toBeUndefined();
      expect(inTrash(device, all.id)).toBe(false);
      expect(inTrash(device, all.projectId)).toBe(true);
    }
    clean();
    // It can still be looked at before somebody decides.
    expect(await open(all.id)).toBe(200);
    await phone.client.restore("project", all.projectId, 1);
    await settled();
    for (const device of [laptop, phone]) {
      expect(device.client.get(all.id)?.data).toMatchObject({ targetId: all.taskId });
      expect(device.client.get(all.commentId)).toBeDefined();
      expect(await (await device.openFile(all.id))?.text()).toBe("Along for the ride");
    }
  });

  it("is erased with it, content and all", async () => {
    const all = await chain("Gone with the project");
    await laptop.client.delete("project", all.projectId);
    await laptop.client.erase("project", all.projectId);
    await settled();
    await isGone(all.hash);
    expect((await stateOf(all.hash)).state).toBeUndefined();
    expect(await open(all.id)).toBe(404);
    for (const device of [laptop, phone]) {
      expect(await device.contents()).not.toContain(all.hash);
      expect(await device.openFile(all.id)).toBeUndefined();
    }
  });

  it("stays if it was brought back alone, or taken away before", async () => {
    const back = await chain("Brought back alone");
    await laptop.client.delete("project", back.projectId);
    await settled();
    await laptop.client.restore("file", back.id, 1);
    await laptop.client.erase("project", back.projectId);
    const moved = await chain("Taken away before");
    await laptop.client.update("file", moved.id, { targetId: null });
    await laptop.client.delete("project", moved.projectId);
    await laptop.client.erase("project", moved.projectId);
    await settled();
    clean();
    for (const { id, commentId, hash } of [back, moved]) {
      expect(phone.client.get(id)?.data).toMatchObject({ targetId: null });
      expect(phone.client.get(commentId)).toBeDefined();
      expect(await stateOf(hash)).toEqual({ stored: true, state: "done" });
      expect(await open(id)).toBe(200);
    }
  });

  it("that was deleted on its own stays in the trash when the rest comes back or goes", async () => {
    const all = await chain("On its own");
    await laptop.client.delete("file", all.id);
    await laptop.client.delete("project", all.projectId);
    await settled();
    await laptop.client.restore("project", all.projectId, 1);
    await settled();
    expect(inTrash(phone, all.id)).toBe(true);
    expect(phone.client.get(all.taskId)).toBeDefined();
    await laptop.client.delete("project", all.projectId);
    await laptop.client.erase("project", all.projectId);
    await settled();
    expect(inTrash(phone, all.id)).toBe(true);
    expect((await stateOf(all.hash)).stored).toBe(true);
    await laptop.client.restore("file", all.id, 1);
    await settled();
    expect(phone.client.get(all.id)?.data).toMatchObject({ targetId: null });
    expect(await open(all.id)).toBe(200);
  });

  it("expires with it after 30 days", async () => {
    const all = await chain("Expires together");
    await laptop.client.delete("project", all.projectId);
    await settled();
    await workspace.sql.query(
      "update entity set deleted_at = now() - interval '31 days' where $1 in (id, deleted_with)",
      [all.projectId],
    );
    await isGone(all.hash);
    await settled();
    for (const id of [all.projectId, all.taskId, all.id, all.commentId]) {
      expect(phone.client.isDeleted(id) || phone.client.get(id) !== undefined).toBe(false);
    }
  });

  it("finds its place when it is added offline to something deleted or erased meanwhile", async () => {
    const { client } = laptop;
    const kept = await client.create("task", { title: "In the trash" });
    const lost = await client.create("task", { title: "Gone" });
    await settled();
    phone.goOffline();
    const [inTrashed, inErased] = [
      await phone.client.addFile(new File(["To a deleted task"], "1.txt"), kept),
      await phone.client.addFile(new File(["To an erased task"], "2.txt"), lost),
    ];
    for (const id of [kept, lost]) await client.delete("task", id);
    await client.erase("task", lost);
    await vi.waitFor(() => expect(client.pendingCount).toBe(0), slow);
    phone.goOnline();
    await settled();
    // Files can stand alone, so nobody has to look for them in the trash.
    for (const id of [inTrashed, inErased]) {
      await vi.waitFor(() => expect(contentOn(laptop, id)?.state).toBe("done"), slow);
    }
    expect(client.get(inErased)?.data).toMatchObject({ targetId: null });
    await client.restore("task", kept, 1);
    await settled();
    expect(client.get(inTrashed)?.data).toMatchObject({ targetId: kept });
  });

  it("works the same on everything files can belong to", async () => {
    const { client } = laptop;
    const targets: [EntityType, object][] = [
      ["company", { name: "x" }],
      ["contact", { name: "x" }],
      ["opportunity", { name: "x" }],
      ["project", { name: "x" }],
      ["task", { title: "x" }],
      ["document", { title: "x" }],
      ["meeting", { title: "x" }],
      ["proposal", { title: "x" }],
      ["income", { title: "x", amount: 1, dueOn: "2026-01-01" }],
      ["expense", { title: "x", amount: 1, dueOn: "2026-01-01" }],
      ["invoice", { title: "x" }],
      ["goal", { title: "x" }],
      ["idea", { title: "x" }],
      ["feedback", { statement: "x" }],
      ["automation", { title: "x" }],
      [
        "asset",
        { title: "x", templateId: (await publishForAll(workspace, anna.actor)).templateId },
      ],
    ];
    const conversationId = await client.create("conversation", {});
    targets.push(["message", { conversationId, body: "x" }]);
    expect(targets.map(([type]) => type).toSorted()).toEqual(
      [...(relations.file.targetId?.to ?? [])].toSorted(),
    );
    const all: { type: EntityType; targetId: string; id: string; hash: string }[] = [];
    for (const [type, data] of targets) {
      const targetId = await client.create(type, data as CreateData<EntityType>);
      const content = `On a ${type}`;
      const id = await client.addFile(new File([content], "x.txt"), targetId);
      all.push({ type, targetId, id, hash: hashOf(content) });
    }
    await vi.waitFor(() => {
      for (const { id } of all) expect(contentOn(laptop, id)?.state).toBe("done");
    }, slow);
    for (const { type, targetId } of all) await client.delete(type, targetId);
    await vi.waitFor(() => expect(client.pendingCount).toBe(0), slow);
    await settled();
    for (const { type, id } of all) expect(client.get(id), type).toBeUndefined();
    for (const { type, targetId } of all) await client.restore(type, targetId, 1);
    await settled();
    for (const { type, id } of all) {
      expect(client.get(id), type).toBeDefined();
      expect(await open(id), type).toBe(200);
    }
    for (const { type, targetId } of all) {
      await client.delete(type, targetId);
      await client.erase(type, targetId);
    }
    await settled();
    for (const { hash } of all) await isGone(hash);
    for (const { type, id } of all) expect(await open(id), type).toBe(404);
  }, 60_000);
});

describe("content", () => {
  it("lives as long as one file has it, in the trash or not", async () => {
    const hash = hashOf("Three times");
    const files = [];
    for (const name of ["1.txt", "2.txt", "3.txt"])
      files.push(await addAndRead(name, "Three times"));
    const [one, two, three] = files.map(({ id }) => id) as [string, string, string];
    const { client } = laptop;
    await client.delete("file", one);
    await client.erase("file", one);
    await client.delete("file", two);
    await settled();
    clean();
    await client.delete("file", three);
    await client.erase("file", three);
    await settled();
    clean();
    await new Promise((done) => setTimeout(done, 300));
    // Only the one in the trash is left, and it can still come back.
    expect(await stateOf(hash)).toEqual({ stored: true, state: "done" });
    await client.restore("file", two, 1);
    await settled();
    expect(await (await phone.openFile(two))?.text()).toBe("Three times");
    await client.delete("file", two);
    await client.erase("file", two);
    await isGone(hash);
    // The same content is welcome again, and read again.
    expect(await addAndRead("4.txt", "Three times")).toMatchObject({ text: "Three times" });
  });

  it("is given up when the file is erased before anybody has read it", async () => {
    const storage = workspace.app.get(StorageService);
    const get = storage.get.bind(storage);
    let finish = () => {};
    const held = new Promise<void>((done) => {
      finish = done;
    });
    onTestFinished(() => finish());
    vi.spyOn(storage, "get").mockImplementationOnce(async (...args) => {
      const found = await get(...args);
      await held;
      return found;
    });
    const picture = await drawText("Never seen");
    const id = await laptop.client.addFile(new File([picture], "x.png", { type: "image/png" }));
    await vi.waitFor(() => expect(contentOn(phone, id)?.state).toBe("waiting"), slow);
    await laptop.client.delete("file", id);
    await laptop.client.erase("file", id);
    await settled();
    finish();
    await isGone(hashOf(picture));
    await new Promise((done) => setTimeout(done, 1_500));
    expect(await storage.get(`previews/${hashOf(picture)}.webp`)).toBeUndefined();
    expect(await stateOf(hashOf(picture))).toEqual({ stored: false, state: undefined });
  }, 30_000);

  it("stays nowhere if the file was added and erased offline", async () => {
    laptop.goOffline();
    const id = await laptop.client.addFile(new File(["Second thoughts"], "x.txt"));
    await laptop.client.delete("file", id);
    await laptop.client.erase("file", id);
    laptop.goOnline();
    await settled();
    expect(phone.client.get(id)).toBeUndefined();
    expect(phone.client.isDeleted(id)).toBe(false);
    const hash = hashOf("Second thoughts");
    const { rows } = await workspace.sql.query("select from file where hash = $1", [hash]);
    expect(rows).toHaveLength(0);
    // Should the content get there all the same, it has no owner and goes within a day.
    await vi.waitFor(async () => {
      await workspace.sql.query("update blob set uploaded_at = '2026-01-01' where hash = $1", [
        hash,
      ]);
      clean();
      expect(await laptop.contents()).not.toContain(hash);
      expect(await stateOf(hash)).toEqual({ stored: false, state: undefined });
    }, slow);
  });

  it("arrives even if the file went to the trash before the upload", async () => {
    laptop.goOffline();
    const id = await laptop.client.addFile(new File(["Deleted too early"], "x.txt"));
    await laptop.client.delete("file", id);
    laptop.goOnline();
    await settled();
    await vi.waitFor(async () => {
      expect((await stateOf(hashOf("Deleted too early"))).state).toBe("done");
    }, slow);
    await phone.client.restore("file", id, 1);
    await settled();
    expect(await (await phone.openFile(id))?.text()).toBe("Deleted too early");
  });

  it("stays with a file that is renamed, described and moved, and every version still opens", async () => {
    const { id } = await addAndRead("draft.txt", "Same content");
    const taskId = await laptop.client.create("task", { title: "Task" });
    await laptop.client.update("file", id, { name: "final.txt", description: "Signed" });
    await laptop.client.update("file", id, { targetId: taskId });
    await laptop.client.delete("file", id);
    await settled();
    await phone.client.restore("file", id, 1);
    await settled();
    expect(laptop.client.get(id)?.data).toMatchObject({
      name: "draft.txt",
      hash: hashOf("Same content"),
    });
    expect(await open(id)).toBe(200);
    // Nobody can put other content behind the same file.
    const push = await request("sync/push", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        mutations: [
          {
            id: crypto.randomUUID(),
            op: "update",
            type: "file",
            entityId: id,
            data: { hash: hashOf("Other") },
          },
        ],
      }),
    });
    expect((await push.json()).results).toMatchObject([{ status: "rejected" }]);
  });

  it("survives two people who delete, restore and erase the same file at once", async () => {
    const { client } = laptop;
    const { id } = await addAndRead("contested.txt", "Contested");
    laptop.goOffline();
    phone.goOffline();
    await client.delete("file", id);
    await phone.client.delete("file", id);
    await phone.client.erase("file", id);
    await client.restore("file", id, 1);
    phone.goOnline();
    await vi.waitFor(() => expect(phone.client.pendingCount).toBe(0), slow);
    laptop.goOnline();
    await vi.waitFor(() => expect(client.pendingCount).toBe(0), slow);
    // For good means for good. Whoever wanted it back is told.
    expect(client.rejected.at(-1)?.reason).toContain("for good");
    for (const { mutation } of [...client.rejected]) await client.dismissRejected(mutation.id);
    await settled();
    await isGone(hashOf("Contested"));

    const second = await addAndRead("saved.txt", "Saved in time");
    phone.goOffline();
    await phone.client.delete("file", second.id);
    await phone.client.erase("file", second.id);
    await client.delete("file", second.id);
    await client.restore("file", second.id, 1);
    await vi.waitFor(() => expect(client.pendingCount).toBe(0), slow);
    phone.goOnline();
    await settled();
    // Deleting it again came later, so it counts.
    expect(client.get(second.id)).toBeUndefined();
    await isGone(hashOf("Saved in time"));
  });
});

it("keeps files, content and trash in step through anything, in any order", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const seed = Number(process.env.CHAOS_SEEDS?.split(",")[0] ?? 3);
  let state = seed;
  const random = (limit: number) => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return Math.floor((state / 2_147_483_648) * limit);
  };
  const pick = <T>(list: readonly T[]) => list[random(Math.max(1, list.length))];
  const storage = workspace.app.get(StorageService);
  for (const method of ["put", "delete"] as const) {
    const real = storage[method].bind(storage) as (...args: unknown[]) => Promise<void>;
    vi.spyOn(storage, method).mockImplementation(async (...args: unknown[]) => {
      if (random(6) === 0) throw new Error("S3 hiccup");
      await real(...args);
    });
  }
  const contents = new Map(
    Array.from({ length: 10 }, (_, index) => `Shuffled ${seed} ${index}`).map((text) => [
      hashOf(text),
      text,
    ]),
  );
  const devices = [laptop, phone];
  for (let step = 0; step < 250; step++) {
    const device = devices[random(2)] as Device;
    const { client } = device;
    const dice = random(100);
    const mine = client.list("file").filter(({ data }) => contents.has(data.hash));
    const places = [...client.list("task"), ...client.list("document")].filter(
      ({ data }) => data.title === "Shuffled",
    );
    const listed = client.trash.filter(
      ({ data }) =>
        ("hash" in data && contents.has(data.hash)) ||
        ("title" in data && data.title === "Shuffled"),
    );
    if (dice < 25) {
      const text = [...contents.values()][random(10)] as string;
      await client.addFile(new File([text], `${step}.txt`), pick([...places, null])?.id ?? null);
    } else if (dice < 33) {
      const parentId = pick(places.filter(({ type }) => type === "document"))?.id ?? null;
      if (random(2)) await client.create("task", { title: "Shuffled" });
      else await client.create("document", { title: "Shuffled", parentId });
    } else if (dice < 45) {
      const file = pick(mine);
      if (file) await client.delete("file", file.id);
    } else if (dice < 52) {
      const place = pick(places);
      if (place) await client.delete(place.type, place.id);
    } else if (dice < 62) {
      const file = pick(mine);
      const targetId = pick([...places, null])?.id ?? null;
      if (file) await client.update("file", file.id, { targetId });
    } else if (dice < 72) {
      const deleted = pick(listed);
      if (deleted) await client.restore(deleted.type, deleted.id, 1);
    } else if (dice < 80) {
      const deleted = pick(listed);
      if (deleted) await client.erase(deleted.type, deleted.id);
    } else if (dice < 85) device.goOffline();
    else if (dice < 93) device.goOnline();
    else if (dice < 97) device.loseAnswerTo(random(2) ? "PUT" : "POST");
    else {
      device.crash();
      await device.start();
    }
    if (random(4) === 0) clean();
    await new Promise((done) => setTimeout(done, random(20)));
  }
  vi.restoreAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  for (const device of devices) device.goOnline();
  await vi.waitFor(
    async () => {
      for (const { client } of devices) {
        client.requestSync();
        for (const { mutation, reason } of [...client.rejected]) {
          expect(reason).toMatch(/deleted|for good|Only what is in the trash|does not exist/);
          await client.dismissRejected(mutation.id);
        }
        expect(client.pendingCount).toBe(0);
      }
      clean();
      // Content that no file has is gone. Every file has its content, in the trash as well.
      const { rows } = await workspace.sql.query(
        `select hash, bool_or(entity.deleted_at is null) as shown from file join entity using (id)
          where hash = any($1) group by hash`,
        [[...contents.keys()]],
      );
      const wanted = new Set(rows.map(({ hash }) => hash));
      await workspace.sql.query(
        "update blob set uploaded_at = now() - interval '2 days' where hash = any($1)",
        [[...contents.keys()].filter((hash) => !wanted.has(hash))],
      );
      for (const hash of contents.keys()) {
        const should = wanted.has(hash)
          ? { stored: true, state: "done" }
          : { stored: false, state: undefined };
        expect(await stateOf(hash)).toEqual(should);
      }
    },
    { timeout: 60_000, interval: 300 },
  );
  await settled();
  const seen = devices.map(({ client }) => ({
    files: client
      .list("file")
      .map(({ id, data }) => `${id} ${data.targetId}`)
      .toSorted(),
    trash: client.trash.map(({ id }) => id).toSorted(),
  }));
  expect(seen[0]).toEqual(seen[1]);
  for (const { id, data } of laptop.client.list("file")) {
    if (contents.has(data.hash)) {
      expect(await (await request(`files/${id}/content`)).text()).toBe(contents.get(data.hash));
    }
  }
}, 120_000);
