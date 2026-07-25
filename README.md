# photolib-frontend

The web UI for [photolib](https://github.com/T-Lind/photo-library) — a local,
private photo library with natural-language search and face recognition.

## Running it

Most people never run this repository directly — the desktop build of
[photolib](https://github.com/T-Lind/photo-library) bundles it, and the Python
backend serves it. This is for working on the UI itself.

```bash
npm install
npm run dev        # http://localhost:3000, proxying /api to localhost:8000
```

The dev server proxies `/api` to the backend, so the browser only ever makes
same-origin requests — the same shape as the packaged app, and CORS never
enters the picture. Point it somewhere else with `PHOTOLIB_API_URL`.

### Building

```bash
npm run build          # Node server (standalone output)
npm run build:export   # static files in out/, served by the Python backend
```

`build:export` is what the desktop build uses. It emits plain static files,
which is why the person page takes its id from the query string
(`/person?id=3`) rather than a route segment: a static export cannot enumerate
ids that only exist at runtime.

Set `NEXT_PUBLIC_API_BASE_URL` only when the browser must reach a backend on a
different host — viewing the library from a phone, say. It is baked into the
client bundle at build time, so changing it means rebuilding.

Or with Docker:

```bash
docker build -t photolib-ui .
docker run -p 3000:3000 photolib-ui
```

## What's here

**Photos** (`/`)
- Natural-language search — describe the photo instead of remembering the date
- Reverse image search from an uploaded file
- Filter by person (any of them, or all of them together), date range,
  whether the photo has GPS, and whether it has unidentified faces
- Sort by relevance, date, recently added, or shuffle
- Justified infinite grid; a lightbox with keyboard navigation, face boxes,
  metadata, and visually similar photos

**People** (`/people`, `/people/[id]`)
- Name people, merge identities that were split, hide strangers
- A review queue of unidentified faces
- Per-person suggestions — "is this also Alice?" — with one-click confirm

**Library** (`/library`)
- Point at a folder and watch indexing progress live
- Library statistics and which models built the index
- Recluster faces, compact storage, review duplicates

## Notes on the implementation

**The grid is justified and virtualised.** Rows are laid out to the exact
container width using each photo's real aspect ratio, and only rows near the
viewport are mounted. Scrolling a 200k-photo library otherwise accumulates
every `<img>` it ever rendered until the tab dies.

**No web font, no telemetry.** The UI uses a system font stack rather than
`next/font/google`, so the build works offline and nothing contacts a font
CDN. Next.js telemetry is disabled in every build script. For an app whose
premise is that nothing leaves your machine, both of those have to be true
rather than nearly true.

**Plain `<img>`, deliberately.** `next/image` would proxy already-optimised
WebP thumbnails from a local backend through Next's optimiser for no benefit,
and it needs `remotePatterns` configured for every host the API might be on.
The API serves sized thumbnails with strong ETags, which is the part that
actually matters.

**Requests go through TanStack Query.** A local library only changes when you
change it, so responses are cached aggressively and navigation is instant.
Mutations invalidate precisely what they affect.

**`fetch`, not axios.** Every call is JSON or multipart, and the error path
surfaces the API's own `detail` message rather than "Request failed with
status code 500".

## Stack

Next.js 14 (App Router) · TypeScript · Tailwind · shadcn/ui (Radix) ·
TanStack Query · next-themes
