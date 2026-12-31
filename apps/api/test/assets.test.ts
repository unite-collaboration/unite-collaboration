import { createHash, randomUUID } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import {
  type AssetConfig,
  type EntityDataByType,
  type LibraryEntry,
  type PdfPages,
  SETTINGS_ID,
} from "@unite/contracts";
import sharp from "sharp";
import { afterAll, beforeAll, expect, it } from "vitest";
import { designFiles, type Files, templateFiles, zipOf } from "./template-files.js";
import { Device, eventually, haveSettled, type Member, startWorkspace } from "./workspace.js";

let workspace: Awaited<ReturnType<typeof startWorkspace>>;
let anna: Member;
let ben: Member;
let a: Device;
let mcp: Client;
let design: string;
let note: string;

beforeAll(async () => {
  workspace = await startWorkspace();
  anna = await workspace.addMember("human", "Anna");
  ben = await workspace.addMember("human", "Ben");
  const claude = await workspace.addClaude(anna);
  a = await Device.start(workspace.url, anna);
  mcp = new Client({ name: "test", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL(`${workspace.url}/api/mcp`), {
    requestInit: { headers: { authorization: `Bearer ${claude.token}` } },
  });
  await mcp.connect(transport as Parameters<typeof mcp.connect>[0]);
  design = (await publish("design_system", designFiles())).id;
  note = (await publish("template", templateFiles(), { designSystemId: design })).id;
  await a.client.requestSync();
});

afterAll(async () => {
  await mcp.close();
  a.crash();
  await workspace.stop();
});

/** All that has to be on an invoice, as plainly as it goes. */
const factsOfInvoice = `
const Facts = () => {
  const { record, own, day, money, percent } = useAsset();
  const { buyer, items, taxes, number, issuedOn, dueOn, servedFrom, servedUntil, net, gross, payable, taxNote } = record.invoice;
  const lines = [
    own.name, ...own.address, own.vatId, own.iban, buyer.name, ...buyer.address, buyer.vatId, number, taxNote,
    ...[issuedOn, dueOn, servedFrom, servedUntil].filter(Boolean).map((each) => day(each)),
    ...items.flatMap((item) => [item.title, String(item.quantity), money(item.unitPrice), money(item.net)]),
    ...taxes.flatMap((tax) => [percent(tax.rate), money(tax.net), money(tax.tax)]),
    money(net), money(gross), money(payable),
  ];
  return lines.filter(Boolean).map((line, at) => <Text key={at}>{line}</Text>);
};`;

/** What was refused on purpose. */
async function forget() {
  for (const { mutation } of a.client.rejected) await a.client.dismissRejected(mutation.id);
}
const settle = () => haveSettled(workspace, [a]);
const ask = (path: string, init: RequestInit = {}, member = anna) =>
  fetch(`${workspace.url}/api/${path}`, {
    ...init,
    headers: { ...init.headers, authorization: `Bearer ${member.token}` },
  });
async function send(kind: string, files: Files, given: Record<string, string> = {}) {
  return ask(`releases?${new URLSearchParams({ kind, ...given })}`, {
    method: "POST",
    headers: { "content-type": "application/octet-stream" },
    body: zipOf(files) as unknown as BodyInit,
  });
}
type Published = { id: string; release: string; isNew: boolean; title: string };
async function publish(...given: Parameters<typeof send>) {
  const response = await send(...given);
  const answer = await response.json();
  expect(answer.message).toBeUndefined();
  return answer as Published;
}
const start = async (templateId: string, aboutId: string | null = null, member = anna) =>
  ask(
    `templates/${templateId}/start`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ aboutId }),
    },
    member,
  );
const pagesOf = async (id: string) => (await (await ask(`assets/${id}/pages`)).json()) as PdfPages;
const assetOf = (id: string) => a.client.get(id)?.data as EntityDataByType["asset"];
async function make(config: AssetConfig, more: object = {}) {
  const id = await a.client.create("asset", { title: "A note", templateId: note, config, ...more });
  await settle();
  return id;
}
const hashOf = async (path: string) =>
  createHash("sha256")
    .update(Buffer.from(await (await ask(path)).arrayBuffer()))
    .digest("hex");
async function call<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const result = await mcp.callTool({ name, arguments: args });
  const [content] = result.content as { text: string }[];
  if (result.isError) throw new Error(content?.text);
  return JSON.parse(content?.text ?? "null");
}

it("publishes a design system and a template, and says the same files are nothing new", async () => {
  await eventually(() => expect(a.client.get(note)).toBeDefined());
  expect(a.client.get(design)?.data).toMatchObject({
    title: "Test",
    description: "One sheet of paper",
  });
  expect(a.client.get(note)?.data).toMatchObject({
    title: "Note",
    designSystemId: design,
    recordTypes: ["task", "project"],
    prints: null,
  });
  const again = await publish("template", templateFiles(), { entityId: note });
  expect(again).toMatchObject({ id: note, isNew: false });
  const manifest = await (await ask(`releases/${again.release}`)).json();
  expect(manifest.schema.properties.heading).toMatchObject({ kind: "line", maxLength: 40 });
  expect((await ask(`releases/${again.release}/preview`)).headers.get("content-type")).toBe(
    "image/webp",
  );
  const source = Buffer.from(await (await ask(`releases/${again.release}/source`)).arrayBuffer());
  expect(source.equals(zipOf(templateFiles()))).toBe(true);
  const sample = (await (
    await ask(`releases/${again.release}/pages?language=de`)
  ).json()) as PdfPages;
  expect(sample.pages).toHaveLength(1);
});

it("says what is wrong with code that cannot be used, and keeps nothing of it", async () => {
  const before = await workspace.sql.query("select count(*)::int from release");
  const refused = async (files: Files, given?: Record<string, string>) => {
    const response = await send("template", files, given ?? { designSystemId: design });
    expect(response.status).toBe(422);
    return (await response.json()).message as string;
  };
  expect(await refused({ "index.tsx": "export default 1 +" })).toMatch(/index\.tsx/);
  expect(await refused({ "index.tsx": 'import fs from "node:fs"; export default fs;' })).toMatch(
    /node:fs/,
  );
  expect(await refused({ "index.tsx": "export default 1" })).toMatch(/defineTemplate/);
  expect(await refused({ "index.tsx": "for (;;) {}" })).toMatch(/long|time/i);
  expect(await refused({ "other.tsx": "" })).toMatch(/index\.tsx at the top/);
  expect(await refused(templateFiles(), {})).toMatch(/designSystemId/);
  expect(await refused(templateFiles(), { designSystemId: note })).toMatch(/no design system/);
  expect(await refused(templateFiles(), { entityId: design })).toMatch(/no template/);
  const broken = await ask("releases?kind=template", {
    method: "POST",
    headers: { "content-type": "application/octet-stream" },
    body: "this is no ZIP",
  });
  expect(broken.status).toBe(422);
  expect((await ask("releases?kind=nonsense", { method: "POST" })).status).toBe(400);
  const after = await workspace.sql.query("select count(*)::int from release");
  expect(after.rows).toEqual(before.rows);
}, 60_000);

it("starts with what the record says, and draws the same file for the same config", async () => {
  const taskId = await a.client.create("task", { title: "Paint the door" });
  await settle();
  const config = await (await start(note, taskId)).json();
  expect(config).toEqual({
    heading: "Paint the door",
    words: expect.stringMatching(/^On \d{4}-\d\d-\d\d$/),
    picture: "",
  });
  const id = await make(config, { aboutId: taskId });
  expect(assetOf(id)).toMatchObject({ status: "draft", templateId: note, aboutId: taskId });
  expect(assetOf(id).templateRelease).toMatch(/^[0-9a-f]{64}$/);
  const { name, pages, problems } = await pagesOf(id);
  expect([name, pages.length, problems]).toEqual(["A note.pdf", 1, undefined]);
  expect(await hashOf(`assets/${id}/pdf`)).toBe(await hashOf(`assets/${id}/pdf`));
  const pdf = await ask(`assets/${id}/pdf?download`);
  expect(pdf.headers.get("content-disposition")).toMatch(/^attachment/);

  const contactId = await a.client.create("contact", { name: "Mira" });
  await settle();
  const wrong = await start(note, contactId);
  expect([wrong.status, (await wrong.json()).message]).toEqual([
    422,
    "This template is not for contact",
  ]);
  expect((await start(note, randomUUID())).status).toBe(422);
  expect((await start(randomUUID())).status).toBe(422);
});

it("says at which field something is wrong, and gives no file until it is right", async () => {
  const id = await make({ heading: "x".repeat(41), words: "" });
  const long = await pagesOf(id);
  expect(long.pages).toEqual([]);
  expect(long.problems).toMatchObject([{ path: ["heading"] }]);
  const pdf = await ask(`assets/${id}/pdf`);
  expect([pdf.status, (await pdf.json()).problems.length]).toEqual([422, 1]);
  const refusal = await ask(`assets/${id}/final`, { method: "POST" });
  expect(refusal.status).toBe(422);

  await a.client.update("asset", id, { config: { heading: "Short", unknown: "?" } });
  await settle();
  expect((await pagesOf(id)).problems).toHaveLength(1);
  await a.client.update("asset", id, { config: { unknown: null } });
  await settle();
  expect(assetOf(id).config).toEqual({ heading: "Short", words: "" });
  expect((await pagesOf(id)).problems).toBeUndefined();
});

it("stops a template that never comes to an end, while those of unite go on", async () => {
  const hangs = await publish(
    "template",
    templateFiles({
      before: "const spin = () => { while (true) {} };",
      body: '{config.heading === "Spin" ? spin() : null}',
    }),
    { designSystemId: design },
  );
  await eventually(() => expect(a.client.get(hangs.id)).toBeDefined());
  const id = await a.client.create("asset", {
    title: "Endless",
    templateId: hangs.id,
    config: { heading: "Spin", words: "", picture: "" },
  });
  const proposalId = await a.client.create("proposal", { title: "Website" });
  await a.client.create("line_item", { proposalId, title: "Design", unitPrice: 1 });
  await settle();
  let isStopped = false;
  const endless = ask(`assets/${id}/pdf`).then((response) => {
    isStopped = true;
    return response.status;
  });
  expect((await ask(`proposals/${proposalId}/pdf`)).status).toBe(200);
  expect(isStopped).toBe(false);
  expect(await endless).toBe(422);
}, 60_000);

it("changes only the fields that somebody has changed, also when two do it at once", async () => {
  const b = await Device.start(workspace.url, ben);
  const id = await make({ heading: "One", words: "Two" });
  await haveSettled(workspace, [a, b]);
  a.goOffline();
  b.goOffline();
  await a.client.update("asset", id, { config: { heading: "Anna" } });
  await b.client.update("asset", id, { config: { words: "Ben" } });
  a.goOnline();
  b.goOnline();
  await haveSettled(workspace, [a, b]);
  await eventually(() => {
    expect(assetOf(id).config).toEqual({ heading: "Anna", words: "Ben" });
    expect(b.client.get(id)?.data).toMatchObject({ config: { heading: "Anna", words: "Ben" } });
  });
  b.crash();
});

it("keeps the file of what is final, whatever happens to the template and the record", async () => {
  const taskId = await a.client.create("task", { title: "Door" });
  const id = await make({ heading: "Final", words: "" }, { aboutId: taskId });
  await a.client.update("asset", id, { status: "final" });
  await eventually(() => expect(a.client.rejected).toHaveLength(1));
  await forget();
  expect((await ask(`assets/${id}/final`, { method: "POST" })).status).toBe(204);
  await eventually(() => expect(assetOf(id).status).toBe("final"));
  const kept = await hashOf(`assets/${id}/pdf`);
  expect(assetOf(id).finalOn).toBe(new Date().toISOString().slice(0, 10));
  await publish("template", templateFiles({ word: "Second" }), { entityId: note });
  const other = await make({ heading: "Final", words: "" }, { aboutId: taskId });
  expect((await ask(`assets/${other}/final`, { method: "POST" })).status).toBe(204);
  await push([{ op: "delete", type: "task", entityId: taskId }]);
  await push([{ op: "erase", type: "task", entityId: taskId }]);
  expect(await hashOf(`assets/${id}/pdf`)).toBe(kept);

  const [refused] = await push([
    { op: "update", type: "asset", entityId: id, data: { config: { heading: "Changed" } } },
  ]);
  expect(refused).toMatchObject({
    status: "rejected",
    reason: expect.stringContaining("It is final"),
  });
  const [opened] = await push([
    {
      op: "update",
      type: "asset",
      entityId: id,
      data: { status: "draft", config: { heading: "Changed" } },
    },
  ]);
  expect(opened?.status).toBe("applied");
  await a.client.requestSync();
  await eventually(() => expect(assetOf(id)).toMatchObject({ status: "draft", finalOn: null }));
  expect(await hashOf(`assets/${id}/pdf`)).not.toBe(kept);
});
async function push(mutations: object[]) {
  const response = await ask("sync/push", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ mutations: mutations.map((each) => ({ id: randomUUID(), ...each })) }),
  });
  return (await response.json()).results as { status: string; reason?: string }[];
}

it("changes an existing asset only once somebody takes over the new release", async () => {
  const id = await make({ heading: "Old", words: "Stays" });
  const before = await hashOf(`assets/${id}/pdf`);
  const files = templateFiles({ word: "Third" });
  files["index.tsx"] = files["index.tsx"].replace(/ {4}picture: image.*\n/, "");
  files["index.tsx"] = files["index.tsx"]
    .replace(', picture: ""', "")
    .replace(/.*config\.picture.*\n/, "");
  await make({ heading: "With", words: "", picture: "" });
  const { release } = await publish("template", files, { entityId: note });
  expect(await hashOf(`assets/${id}/pdf`)).toBe(before);
  const old = await call<{ hasNewerTemplate?: string }>("get", { id });
  expect(old.hasNewerTemplate).toBeTruthy();
  await call("update_asset", { id, config: { picture: "" } });
  const fresh = await call<{ data: EntityDataByType["asset"] }>("refresh_asset", { id });
  expect(fresh.data).toMatchObject({
    templateRelease: release,
    config: { heading: "Old", words: "Stays" },
  });
  expect(fresh.data.config).not.toHaveProperty("picture");
  expect(await hashOf(`assets/${id}/pdf`)).not.toBe(before);
  await publish("template", templateFiles(), { entityId: note });
});

it("refuses a release of a design system that breaks one of its templates", async () => {
  const broken = await send("design_system", designFiles({ component: "Sheet" }), {
    entityId: design,
  });
  expect(broken.status).toBe(422);
  expect((await broken.json()).message).toMatch(/Note: /);
  const { isNew } = await publish("design_system", designFiles({ color: "#aa2222" }), {
    entityId: design,
  });
  expect(isNew).toBe(true);
  const other = (await publish("design_system", designFiles({ color: "#00aa22" }))).id;
  const moved = await send("template", templateFiles(), { entityId: note, designSystemId: other });
  expect((await moved.json()).message).toMatch(/belongs to one design system/);
});

it("draws pictures only of files this person can see", async () => {
  const png = await sharp({ create: { width: 40, height: 40, channels: 3, background: "red" } })
    .png()
    .toBuffer();
  const fileId = await a.client.addFile(
    new File([png as unknown as BlobPart], "red.png", { type: "image/png" }),
  );
  await settle();
  const id = await make({ heading: "Picture", words: "", picture: fileId });
  await eventually(async () => expect((await pagesOf(id)).problems).toBeUndefined());
  await a.client.update("asset", id, { config: { picture: randomUUID() } });
  await settle();
  expect((await pagesOf(id)).problems).toMatchObject([{ path: ["picture"] }]);
  await a.client.update("asset", id, { config: { picture: "https://example.org/track.png" } });
  await settle();
  expect((await pagesOf(id)).problems?.length).toBeGreaterThan(0);
});

it("prints an invoice the way somebody has set up, and with the one of unite if that says too little", async () => {
  await a.client.update("settings", SETTINGS_ID, {
    companyName: "Example Ltd",
    companyAddress: "Ringstraße 1\n1010 Wien",
    vatId: "ATU12345678",
    iban: "AT611904300234573201",
  });
  const companyId = await a.client.create("company", {
    name: "Customer Ltd",
    address: "Hauptplatz 2\n8010 Graz",
    vatId: "ATU87654321",
  });
  const invoiceId = await a.client.create("invoice", {
    title: "Website",
    companyId,
    servedFrom: "2026-01-12",
  });
  await a.client.create("line_item", { invoiceId, title: "Design", unitPrice: 100_000 });
  await settle();
  const pages = async () => (await (await ask(`invoices/${invoiceId}/pages`)).json()) as PdfPages;
  expect((await pages()).problems).toBeUndefined();
  const byUnite = await hashOf(`invoices/${invoiceId}/pdf`);

  const short = await publish(
    "template",
    templateFiles({ records: ["invoice"], prints: "invoice" }),
    {
      designSystemId: design,
    },
  );
  await a.client.requestSync();
  await a.client.update("settings", SETTINGS_ID, { invoiceTemplateId: short.id });
  await settle();
  const poor = await pages();
  expect(poor.pages).toHaveLength(1);
  expect(poor.problems?.map(({ code }) => code)).toContain("missing_facts");
  // The customer gets one with everything on it.
  expect(await hashOf(`invoices/${invoiceId}/pdf`)).toBe(byUnite);

  // One that says everything, in its own order and words, is the one that counts.
  const whole = await publish(
    "template",
    templateFiles({
      records: ["invoice"],
      prints: "invoice",
      word: "Unsere Rechnung",
      body: `<Facts />`,
      before: factsOfInvoice,
    }),
    { designSystemId: design },
  );
  await a.client.requestSync();
  await a.client.update("settings", SETTINGS_ID, { invoiceTemplateId: whole.id });
  await settle();
  expect((await pages()).problems).toBeUndefined();
  const own = await hashOf(`invoices/${invoiceId}/pdf`);
  expect(own).not.toBe(byUnite);
  const preview = await ask(`invoices/${invoiceId}/preview`);
  expect(preview.headers.get("content-type")).toBe("image/webp");

  // Whatever else it shows, there is one bank account to pay to, and nobody has to find that out alone.
  const answers = {
    foreign_account: `<Text>DE89 3704 0044 0532 0130 00</Text>`,
    missing_facts: `<Text style={{ color: "#fff" }}>{record.invoice.items[0].title}</Text>`,
    template_failed: `{(() => { if (record.title === "Website") throw new Error("Not today"); })()}`,
  };
  for (const [code, body] of Object.entries(answers)) {
    const before =
      code === "missing_facts" ? factsOfInvoice.replace("item.title, ", "") : factsOfInvoice;
    const files = templateFiles({
      records: ["invoice"],
      prints: "invoice",
      before,
      body: `<Facts />${body}`,
    });
    const { id } = await publish("template", files, { designSystemId: design });
    await a.client.requestSync();
    await a.client.update("settings", SETTINGS_ID, { invoiceTemplateId: id });
    await settle();
    // However often somebody looks, it is said once.
    for (let time = 0; time < 2; time++)
      expect(
        (await pages()).problems?.map((problem) => problem.code),
        code,
      ).toEqual([code]);
    expect(await hashOf(`invoices/${invoiceId}/pdf`), code).toBe(byUnite);
  }
  await a.client.update("settings", SETTINGS_ID, { invoiceTemplateId: whole.id });
  await settle();

  // As many as somebody wants: only the chosen one is its PDF.
  const about = { templateId: whole.id, aboutId: invoiceId };
  const usual = await hashOf(`invoices/${invoiceId}/pdf`);
  const [first, second] = [
    await a.client.create("asset", { title: "One", ...about, config: { heading: "One" } }),
    await a.client.create("asset", { title: "Two", ...about, config: { heading: "Two" } }),
  ];
  await settle();
  expect(await hashOf(`invoices/${invoiceId}/pdf`)).toBe(usual);
  await a.client.update("invoice", invoiceId, { layoutId: first });
  await settle();
  const chosen = await hashOf(`invoices/${invoiceId}/pdf`);
  expect(chosen).not.toBe(usual);
  // The one that is its PDF goes out with it, and a draft of an invoice never does.
  for (const each of [first, second])
    expect((await ask(`assets/${each}/final`, { method: "POST" })).status).toBe(422);
  const stranger = await a.client.create("asset", { title: "Other", templateId: note, config: {} });
  await a.client.update("invoice", invoiceId, { layoutId: stranger });
  await eventually(() => expect(a.client.rejected).toHaveLength(1));
  await forget();

  // What was sent stays as it was, whatever becomes of the template.
  await a.client.update("invoice", invoiceId, { status: "issued" });
  await settle();
  expect(a.client.rejected).toEqual([]);
  const sent = await hashOf(`invoices/${invoiceId}/pdf`);
  await a.client.update("asset", first, { config: { heading: "Changed" } });
  await eventually(() => expect(a.client.rejected).toHaveLength(1));
  await forget();
  // Another copy of it is fine, also now, and says the same.
  await a.client.update("asset", second, { config: { heading: "Copy" } });
  await settle();
  expect((await ask(`assets/${second}/final`, { method: "POST" })).status).toBeLessThan(300);
  await a.client.delete("asset", first);
  await a.client.update("settings", SETTINGS_ID, { invoiceTemplateId: null });
  await a.client.delete("template", whole.id);
  await settle();
  expect(await hashOf(`invoices/${invoiceId}/pdf`)).toBe(sent);

  await a.client.update("settings", SETTINGS_ID, { invoiceTemplateId: note });
  await eventually(() => expect(a.client.rejected.length).toBeGreaterThan(0));
  await forget();
});

it("lets an agent do all of it", async () => {
  const guide = (await mcp.callTool({ name: "template_guide", arguments: {} })) as {
    content: { text: string }[];
  };
  expect(guide.content[0]?.text).toContain("defineTemplate");
  const files = (given: Files) =>
    Object.entries(given).map(([path, content]) =>
      typeof content === "string"
        ? { path, text: content }
        : { path, base64: Buffer.from(content).toString("base64") },
    );
  const look = await call<Published>("publish_design_system", { files: files(designFiles()) });
  const made = await call<Published>("publish_template", {
    files: files(templateFiles({ word: "Agent" })),
    designSystemId: look.id,
  });
  const template = await call<{ schema: object; source: object }>("get_template", {
    id: made.id,
    source: true,
  });
  expect(template).toMatchObject({
    records: ["task", "project"],
    source: { "index.tsx": expect.any(String) },
  });
  const taskId = await a.client.create("task", { title: "Roof" });
  await settle();
  const asset = await call<{ id: string; data: EntityDataByType["asset"] }>("create_asset", {
    templateId: made.id,
    aboutId: taskId,
    config: { words: "By Claude" },
  });
  expect(asset.data).toMatchObject({
    title: "Note: Roof",
    config: { heading: "Roof", words: "By Claude" },
  });
  const wrong = await call<{ problems: object[] }>("update_asset", {
    id: asset.id,
    config: { heading: "x".repeat(50) },
  });
  expect(wrong.problems).toMatchObject([{ field: "heading" }]);
  await expect(call("finalize_asset", { id: asset.id })).rejects.toThrow(/heading/);
  await call("update_asset", { id: asset.id, config: { heading: "Roof" } });
  const seen = await mcp.callTool({ name: "look_at_asset", arguments: { id: asset.id } });
  expect((seen.content as { type: string }[]).map(({ type }) => type)).toContain("image");
  await call("finalize_asset", { id: asset.id });
  await eventually(() => expect(assetOf(asset.id).status).toBe("final"));
  await expect(
    call("publish_template", {
      files: [{ path: "index.tsx", text: "nonsense(" }],
      designSystemId: look.id,
    }),
  ).rejects.toThrow(/index\.tsx/);
  const fetched = await fetch(`${workspace.url}/api/assets/${asset.id}/pdf`);
  expect(fetched.status).toBe(401);
}, 60_000);

it("writes in the language of the text it is about", async () => {
  await a.client.update("settings", SETTINGS_ID, { companyCountry: "AT" });
  const mail = await publish(
    "template",
    templateFiles({ records: ["task"], body: `<Text>{t("auf Deutsch", "in English")}</Text>` }),
    { designSystemId: design },
  );
  await a.client.requestSync();
  const wordsAbout = async (title: string) => {
    const aboutId = await a.client.create("task", { title });
    const id = await a.client.create("asset", {
      title: "Call",
      templateId: mail.id,
      aboutId,
      config: { heading: "", words: "", picture: "" },
    });
    await settle();
    return hashOf(`assets/${id}/pdf`);
  };
  const english = await wordsAbout("This is what we want to have on the page");
  const german = await wordsAbout("Das ist, was wir auf der Seite haben wollen");
  expect(english).not.toBe(german);
  // Too short to tell, so it is the one of the own country.
  expect(await wordsAbout("Call")).toBe(german);
}, 60_000);

it("answers nobody who is not a member, and knows no asset but assets", async () => {
  const conversationId = await a.client.create("conversation", {});
  await settle();
  const id = await make({ heading: "Hello", words: "", picture: "" });
  expect((await fetch(`${workspace.url}/api/assets/${id}/pdf`)).status).toBe(401);
  expect((await fetch(`${workspace.url}/api/library`)).status).toBe(401);
  expect(
    (await fetch(`${workspace.url}/api/releases?kind=template`, { method: "POST" })).status,
  ).toBe(401);
  expect((await ask(`assets/${conversationId}/pdf`)).status).toBe(404);
  expect((await start(note, conversationId, ben)).ok).toBe(false);
  expect((await ask(`assets/${id}/pdf`, {}, ben)).status).toBe(200);
});

it("offers a library, and takes each template from it once", async () => {
  const all = (await (await ask("library")).json()) as LibraryEntry[];
  expect(all.length).toBeGreaterThanOrEqual(100);
  expect(all.some(({ templateId }) => templateId)).toBe(false);
  expect((await ask("library/plain/invoice/preview")).headers.get("content-type")).toBe(
    "image/webp",
  );
  expect((await ask("library/plain/nothing/preview")).status).toBe(404);
  const take = async (key: string) => ask(`library/${key}`, { method: "POST" });
  expect((await take("plain/nothing")).ok).toBe(false);
  const { id } = await (await take("plain/letter")).json();
  expect(await (await take("plain/letter")).json()).toMatchObject({ id });
  const contactId = await a.client.create("contact", { name: "Mira Sommer" });
  await settle();
  const config = await (await start(id, contactId)).json();
  expect(config).toMatchObject({ language: "de", text: "Guten Tag Mira Sommer,\n\n" });
  const taken = (await (await ask("library")).json()) as LibraryEntry[];
  expect(taken.filter(({ templateId }) => templateId).map(({ key }) => key)).toEqual([
    "plain/letter",
  ]);
});

it("issues invoices with every look that comes along, also to take one back", async () => {
  const taken = await ask("library/feuilleton/invoice", { method: "POST" });
  const { id: invoiceTemplateId } = await taken.json();
  await a.client.requestSync();
  await a.client.update("settings", SETTINGS_ID, { invoiceTemplateId });
  for (const [country, vatId] of [
    ["AT", "ATU87654321"],
    ["GB", "GB123456789"],
  ] as const) {
    const companyId = await a.client.create("company", {
      name: "Customer & Sons",
      address: "Hauptplatz 2\n8010 Graz",
      country,
      vatId,
    });
    const id = await a.client.create("invoice", {
      title: "Website",
      companyId,
      servedFrom: "2026-01-12",
    });
    const item = { title: "Konzeption und Gestaltung, zweite Runde", unitPrice: 1_234_567 };
    await a.client.create("line_item", { invoiceId: id, ...item });
    await a.client.update("invoice", id, { status: "issued" });
    await settle();
    expect(a.client.rejected.map(({ reason }) => reason)).toEqual([]);
    await a.client.update("invoice", id, { status: "cancelled" });
    await settle();
    const back = a.client.list("invoice").find(({ data }) => data.cancelsId === id)?.id;
    for (const each of [id, back]) {
      const file = Buffer.from(await (await ask(`invoices/${each}/pdf`)).arrayBuffer());
      // The one of unite would have another font.
      expect(file.includes("Fraunces"), `${country} ${each === id}`).toBe(true);
    }
  }
}, 60_000);
