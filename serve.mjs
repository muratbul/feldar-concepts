// Serves this folder at http://localhost:3000, as GitHub Pages serves it online, with nothing
// to build. The root opens the current design; PORT picks another port.
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const CURRENT_DESIGN = "/prototypes/site-v2/showcase.html?look=dark";

const MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".webp": "image/webp",
    ".avif": "image/avif",
    ".woff2": "font/woff2",
    ".mp4": "video/mp4",
    ".webm": "video/webm",
};

// The file a path stands for, or null where there is none. Nothing outside this folder, and
// no hidden file or folder in it, is served.
function fileFor(pathname) {
    const path = resolve(ROOT, `.${decodeURIComponent(pathname)}`);
    if (!path.startsWith(`${ROOT}${sep}`)) return null;
    if (path.slice(ROOT.length).split(sep).some((part) => part.startsWith("."))) return null;
    const file = existsSync(path) && statSync(path).isDirectory() ? join(path, "index.html") : path;
    return existsSync(file) ? file : null;
}

createServer((request, response) => {
    const { pathname } = new URL(request.url, "http://localhost");
    if (pathname === "/") {
        response.writeHead(302, { Location: CURRENT_DESIGN }).end();
        return;
    }
    const file = fileFor(pathname);
    if (!file) {
        response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Not found");
        return;
    }
    response.writeHead(200, {
        "Cache-Control": "no-store",
        "Content-Type": MIME_TYPES[extname(file)] ?? "application/octet-stream",
    });
    createReadStream(file).pipe(response);
}).listen(PORT, () => console.log(`http://localhost:${PORT}`));
