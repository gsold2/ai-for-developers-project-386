import { readFile, stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

const CONTENT_TYPES: Record<string, string> = {
  ".avif": "image/avif",
  ".css": "text/css; charset=utf-8",
  ".gif": "image/gif",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".xml": "application/xml; charset=utf-8",
};

function contentTypeFor(filePath: string): string {
  return CONTENT_TYPES[extname(filePath).toLowerCase()] ?? "application/octet-stream";
}

function isApiPath(pathname: string): boolean {
  return pathname === "/api" || pathname.startsWith("/api/");
}

function resolveWebFile(root: string, pathname: string): string | null {
  if (pathname.includes("\0")) {
    return null;
  }
  const relativePath = pathname.replace(/^\/+/, "");
  if (relativePath === "") {
    return resolve(root, "index.html");
  }
  const filePath = resolve(root, relativePath);
  if (filePath !== root && !filePath.startsWith(`${root}${sep}`)) {
    return null;
  }
  return filePath;
}

async function readRegularFile(filePath: string): Promise<Buffer | null> {
  try {
    const info = await stat(filePath);
    if (!info.isFile()) {
      return null;
    }
    return await readFile(filePath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "ENOTDIR" || code === "EISDIR") {
      return null;
    }
    throw error;
  }
}

function sendRouteNotFound(request: FastifyRequest, reply: FastifyReply) {
  return reply.status(404).send({
    message: `Route ${request.method}:${request.url} not found`,
    error: "Not Found",
    statusCode: 404,
  });
}

export function registerWebStatic(app: FastifyInstance, webDistDir: string): void {
  const root = resolve(webDistDir);
  const indexPath = resolve(root, "index.html");

  app.setNotFoundHandler(async (request, reply) => {
    const rawPath = request.url.split("?", 1)[0] ?? "/";
    let pathname: string;
    try {
      pathname = decodeURIComponent(rawPath);
    } catch {
      pathname = rawPath;
    }

    if (isApiPath(pathname) || (request.method !== "GET" && request.method !== "HEAD")) {
      return sendRouteNotFound(request, reply);
    }

    if (pathname !== "/") {
      const filePath = resolveWebFile(root, pathname);
      if (filePath !== null) {
        const data = await readRegularFile(filePath);
        if (data !== null) {
          return reply.type(contentTypeFor(filePath)).send(data);
        }
      }
    }

    const index = await readRegularFile(indexPath);
    if (index !== null) {
      return reply.type(contentTypeFor(indexPath)).send(index);
    }

    return sendRouteNotFound(request, reply);
  });
}
