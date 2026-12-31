import { type BuildFailure, build, type Loader, type Plugin } from "esbuild";
import sharp from "sharp";
import type { Asset, Compiled, Kind } from "./compiled.js";
import { checkFiles, type Files, PackageError } from "./pack.js";

const CODE: Record<string, Loader> = { tsx: "tsx", ts: "ts", jsx: "jsx", js: "js", json: "json" };
const IMAGES = ["png", "jpg", "jpeg", "webp", "svg"];
const FONTS = ["ttf", "otf", "woff", "woff2"];
const MAX_CODE = 3 * 1024 * 1024;
/** Of all pictures and fonts, the way they are kept. A small file can become a large picture. */
const MAX_ASSETS = 30 * 1024 * 1024;
/** Enough for a whole A3 page in print. */
const MAX_PIXELS = 3_500;
const extensionOf = (path: string) => path.split(".").pop()?.toLowerCase() ?? "";

/** Makes one file of all of them. Nothing of it is run here, and nothing outside of `files` is read. */
export async function compile(kind: Kind, given: Files): Promise<Compiled> {
  const files = checkFiles(given);
  const used = new Set<string>();
  const outside =
    kind === "template"
      ? ["react", "react/jsx-runtime", "@unite/kit", "@unite/design"]
      : ["react", "react/jsx-runtime", "@unite/kit"];
  const find = (path: string) =>
    ["", ".tsx", ".ts", ".jsx", ".js", ".json", "/index.tsx", "/index.ts"]
      .map((ending) => path + ending)
      .find((name) => Object.hasOwn(files, name));

  const plugin: Plugin = {
    name: "only-these-files",
    setup(work) {
      work.onResolve({ filter: /.*/ }, ({ path, importer, kind: how }) => {
        if (how === "entry-point") return { path, namespace: "package" };
        if (outside.includes(path)) return { path, external: true };
        if (!/^\.\.?\//.test(path)) {
          const names = outside.filter((name) => name !== "react/jsx-runtime").join(", ");
          return {
            errors: [
              { text: `"${path}" is not there. Only ${names} and your own files can be imported` },
            ],
          };
        }
        const folder = importer.split("/").slice(0, -1);
        for (const part of path.split("/")) {
          if (part === "..") {
            if (!folder.length)
              return { errors: [{ text: `"${path}" is outside of the package` }] };
            folder.pop();
          } else if (part !== ".") folder.push(part);
        }
        const found = find(folder.join("/")) ?? find(folder.join("/").replace(/\.js$/, ""));
        if (!found) return { errors: [{ text: `There is no file "${path}" in the package` }] };
        return { path: found, namespace: "package" };
      });
      work.onLoad({ filter: /.*/, namespace: "package" }, ({ path }) => {
        const ending = extensionOf(path);
        const loader = CODE[ending];
        if (loader) return { contents: files[path] as Uint8Array, loader };
        if (![...IMAGES, ...FONTS].includes(ending)) {
          return { errors: [{ text: `Files such as ${path} cannot be imported` }] };
        }
        used.add(path);
        return { contents: `export default ${JSON.stringify(`${kind}:${path}`)}`, loader: "js" };
      });
    },
  };

  const result = await build({
    entryPoints: ["index.tsx"],
    bundle: true,
    write: false,
    outdir: "/out",
    format: "esm",
    platform: "neutral",
    target: "es2022",
    // Its own answer, so that no file next to the server is looked for.
    tsconfigRaw: { compilerOptions: { jsx: "react-jsx" } },
    jsx: "automatic",
    charset: "utf8",
    legalComments: "none",
    logLevel: "silent",
    plugins: [plugin],
  }).catch((error: BuildFailure) => {
    if (!error.errors?.length) throw error;
    const lines = error.errors.slice(0, 10).map(({ text, location }) => {
      const place = location ? `${location.file.replace(/^package:/, "")}:${location.line}: ` : "";
      return place + text;
    });
    throw new PackageError(lines.join("\n"));
  });
  const code = result.outputFiles[0]?.text ?? "";
  if (code.length > MAX_CODE) throw new PackageError("There is too much code in it");
  const assets: Compiled["assets"] = {};
  let size = 0;
  for (const path of [...used].sort()) {
    const asset = await readAsset(path, files[path] as Uint8Array);
    size += asset.bytes.length;
    if (size > MAX_ASSETS)
      throw new PackageError(
        "Its pictures and fonts are too large. Together, they can have 30 MB once they are ready to be drawn",
      );
    assets[`${kind}:${path}`] = asset;
  }
  return { code, assets };
}

async function readAsset(path: string, bytes: Uint8Array): Promise<Asset> {
  if (FONTS.includes(extensionOf(path))) {
    const start = Buffer.from(bytes.subarray(0, 4)).toString("latin1");
    if (!["\0\u0001\0\0", "OTTO", "true", "wOFF", "wOF2"].includes(start))
      throw new PackageError(`${path} is not a font`);
    return { type: "font", bytes };
  }
  return { type: "image", bytes: await toPicture(bytes, path) };
}

/** Whatever it was, it becomes a small PNG or JPEG in ordinary colours, and nothing that was hidden in it stays. */
export async function toPicture(bytes: Uint8Array, name: string): Promise<Buffer> {
  try {
    const image = sharp(bytes, { limitInputPixels: 100_000_000, density: 300 }).rotate();
    const { hasAlpha } = await image.metadata();
    const smaller = image
      .resize({ width: MAX_PIXELS, height: MAX_PIXELS, fit: "inside", withoutEnlargement: true })
      .toColourspace("srgb");
    return await (hasAlpha
      ? smaller.png()
      : smaller.jpeg({ quality: 88, chromaSubsampling: "4:4:4" })
    ).toBuffer();
  } catch {
    throw new PackageError(`${name} is not a picture that can be used`);
  }
}
