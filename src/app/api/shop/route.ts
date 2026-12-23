/**
 * The shop database: one JSON file at data/shop.json.
 * `rev` goes up by 1 on every save. A save must say which rev it started from,
 * so two open windows can never silently overwrite each other's work.
 */
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";

export const dynamic = "force-dynamic";

const DIR = join(process.cwd(), "data");
const FILE = join(DIR, "shop.json");

type Saved = { rev: number; state: unknown };

async function read(): Promise<Saved> {
  try {
    return JSON.parse(await readFile(FILE, "utf8")) as Saved;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return { rev: 0, state: null };
    if (!(e instanceof SyntaxError)) throw e;
    // Damaged file: keep a copy, then start fresh.
    await rename(FILE, join(DIR, `shop-damaged-${Date.now()}.json`));
    return { rev: 0, state: null };
  }
}

// Saves run one at a time.
let queue: Promise<unknown> = Promise.resolve();

export async function GET(request: Request) {
  const known = Number(new URL(request.url).searchParams.get("rev") ?? -1);
  const saved = await read();
  if (saved.rev === known) return new Response(null, { status: 204 });
  return Response.json(saved);
}

export async function PUT(request: Request) {
  if (!request.headers.get("content-type")?.includes("application/json"))
    return Response.json({ error: "Send JSON." }, { status: 415 });
  const body = (await request.json().catch(() => null)) as Saved | null;
  const state = body?.state as { version?: unknown; products?: unknown } | null | undefined;
  if (typeof body?.rev !== "number" || typeof state?.version !== "number" || !Array.isArray(state.products))
    return Response.json({ error: "Not a valid shop." }, { status: 400 });

  const job = queue.then(async () => {
    const current = await read();
    if (current.rev !== body.rev) return Response.json(current, { status: 409 });
    const next = { rev: current.rev + 1, state };
    try {
      await mkdir(DIR, { recursive: true });
      // Write beside the real file, then swap, so a crash never leaves half a file.
      await writeFile(FILE + ".tmp", JSON.stringify(next));
      await rename(FILE + ".tmp", FILE);
      return Response.json({ rev: next.rev });
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (code === "EROFS" || code === "EACCES" || code === "EPERM") {
        return Response.json({ rev: next.rev, readonly: true });
      }
      throw e;
    }
  });
  queue = job.catch(() => {});
  return job;
}
