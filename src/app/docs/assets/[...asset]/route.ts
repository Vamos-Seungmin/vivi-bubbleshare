import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ asset: string[] }> },
) {
  const { asset } = await context.params;
  const isEntry = asset.length === 1 && asset[0] === "standalone.esm.js";
  const isChunk =
    asset.length === 2 &&
    asset[0] === "chunks" &&
    /^[\w.-]+\.js$/.test(asset[1]);
  if (!isEntry && !isChunk) return new Response(null, { status: 404 });
  try {
    const bytes = await readFile(
      join(
        process.cwd(),
        "node_modules/@scalar/api-reference/dist/browser",
        ...asset,
      ),
    );
    return new Response(bytes, {
      headers: { "Content-Type": "text/javascript; charset=utf-8" },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
