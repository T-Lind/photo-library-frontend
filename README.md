# photolib-frontend

The web UI for [photolib](https://github.com/T-Lind/photo-library) — a local,
private photo library with natural-language search and face recognition.

## Running it

The UI needs the photolib API running. By default it looks for it at
`http://localhost:8000`.

```bash
npm install
cp .env.example .env.local     # adjust if the API is somewhere else
npm run dev                    # http://localhost:3000
```

Production:

```bash
npm run build && npm start
```

Or with Docker:

```bash
docker build --build-arg NEXT_PUBLIC_API_BASE_URL=http://localhost:8000 -t photolib-ui .
docker run -p 3000:3000 photolib-ui
```

`NEXT_PUBLIC_API_BASE_URL` is read at **build** time, because it ends up in the
client bundle. Setting it only at container start has no effect. It accepts
either `http://host:8000` or `http://host:8000/api/v1`.

Make sure the API allows this origin:

```bash
PHOTO_CORS_ORIGINS=http://localhost:3000 python run.py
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
