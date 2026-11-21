import { readFile } from "node:fs/promises";
export async function qualityAsset(pathname: string, request: Request) {
  if (
    process.env.VIZHA_QUALITY_TEST !== "true" ||
    process.env.VIZHA_BACKEND_TEST !== "true" ||
    !/^[a-f0-9-]{36}$/.test(process.env.VIZHA_QUALITY_RUN_ID || "") ||
    !["127.0.0.1", "localhost", "[::1]"].includes(new URL(request.url).hostname)
  )
    return null;
  let file = "";
  if (/^\/assets\/invitations\/invitation-0001\/[\w.-]+$/.test(pathname))
    file = "tests/fixtures/invitation-legacy/" + pathname.split("/").at(-1);
  if (pathname === "/assets/vow-and-bloom/silk-and-temple.webp")
    file = "tests/fixtures/invitation-legacy-cover.webp";
  if (!file) return null;
  try {
    const body = await readFile(file);
    return new Response(body, {
      headers: {
        "Content-Type": file.endsWith(".webp")
          ? "image/webp"
          : file.endsWith(".woff2")
            ? "font/woff2"
            : "application/json",
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
