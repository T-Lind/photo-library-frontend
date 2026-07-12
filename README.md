# Photo Library Frontend

Next.js web UI for [T-Lind/photo-library](https://github.com/T-Lind/photo-library) — a local,
private photo management system with CLIP-based semantic search and face recognition.

## Features

- Natural-language photo search ("sunset at the beach"), with date-range and people filters
- Paginated results grid with lazy-loaded, server-cached thumbnails
- Full-image view with people tags, download button, and a **similar photos** strip
  (powered by the backend's CLIP embeddings)
- People management: rename, merge duplicate detections, delete
- Library stats banner (photo/people counts, covered years)

## Getting started

1. Start the [backend](https://github.com/T-Lind/photo-library) API server
   (`python run.py` for development on port 5000, or `python production.py` for
   gunicorn on port 8000).
2. Point the frontend at it (defaults to `http://localhost:8000/api/v1`):

```bash
# .env.local
NEXT_PUBLIC_API_BASE_URL=http://localhost:5000/api/v1
```

3. Install and run:

```bash
npm install
npm run dev
```

The app expects to be served from `http://localhost:3000`, which is the origin the
backend allows by default (configurable there via `PHOTO_CORS_ORIGINS`).

## Adding photos

Indexing is done with the backend CLI, not through this UI:

```bash
python main_load.py --images-dir <folder>
```

Re-running it is incremental — only new images are processed, and new faces are
matched against known people.

## Docker

```bash
docker build -t photo-library-frontend .
docker run -p 3000:3000 -e NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api/v1 photo-library-frontend
```
