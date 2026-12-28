import { fileUrl } from "@unite/contracts";
import { expect, it } from "vitest";
import { outsideHostOf } from "../src/lib/files";

const PAGE = "https://unite.example.org/documents/1";

it("knows which pictures are from another server", () => {
  for (const own of [
    fileUrl("0b0f5f0e-0000-4000-8000-000000000000"),
    "https://unite.example.org/logo.png",
    "blob:https://unite.example.org/1",
    "data:image/png;base64,AA",
    "",
  ]) {
    expect(outsideHostOf(own, PAGE), own).toBeUndefined();
  }
  for (const other of [
    "https://evil.example/?data",
    "//evil.example/a.png",
    "\\\\evil.example/a.png",
    " https://evil.example",
    "https://unite.example.org@evil.example/a.png",
    "http://unite.example.org/a.png",
    "https://unite.example.org:8443/a.png",
  ]) {
    expect(outsideHostOf(other, PAGE), other).toBeDefined();
  }
});
