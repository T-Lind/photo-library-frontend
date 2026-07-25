'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

import api, { type Photo } from '@/lib/api'
import { cn, formatDate } from '@/lib/utils'

const TARGET_ROW_HEIGHT = 220
const GAP = 6
const OVERSCAN_PX = 1200

interface Row {
  photos: Photo[]
  height: number
  top: number
}

/**
 * Group photos into justified rows, the way a photo library should look:
 * every row is exactly the container width, and each photo keeps its real
 * aspect ratio instead of being square-cropped.
 */
function justify(photos: Photo[], width: number): Row[] {
  if (width <= 0 || photos.length === 0) return []

  const rows: Row[] = []
  let current: Photo[] = []
  let ratioSum = 0
  let top = 0

  const ratioOf = (p: Photo) =>
    p.width > 0 && p.height > 0 ? Math.min(Math.max(p.width / p.height, 0.4), 3.2) : 1.5

  const flush = (isLast: boolean) => {
    if (current.length === 0) return
    const available = width - GAP * (current.length - 1)
    let height = available / ratioSum
    // A short final row shouldn't stretch a single photo across the screen.
    if (isLast && height > TARGET_ROW_HEIGHT * 1.4) height = TARGET_ROW_HEIGHT
    rows.push({ photos: current, height, top })
    top += height + GAP
    current = []
    ratioSum = 0
  }

  for (const photo of photos) {
    current.push(photo)
    ratioSum += ratioOf(photo)
    const available = width - GAP * (current.length - 1)
    if (available / ratioSum < TARGET_ROW_HEIGHT) flush(false)
  }
  flush(true)

  return rows
}

function PhotoTile({
  photo,
  width,
  height,
  onOpen,
  selected,
  onToggleSelect,
}: {
  photo: Photo
  width: number
  height: number
  onOpen: () => void
  selected?: boolean
  onToggleSelect?: () => void
}) {
  const [loaded, setLoaded] = useState(false)

  return (
    <button
      type="button"
      onClick={(e) => {
        if (onToggleSelect && (e.metaKey || e.ctrlKey || e.shiftKey)) {
          onToggleSelect()
          return
        }
        onOpen()
      }}
      style={{ width, height }}
      className={cn(
        'group relative shrink-0 overflow-hidden rounded-md bg-muted',
        selected && 'ring-2 ring-accent ring-offset-2 ring-offset-background',
      )}
      aria-label={`${photo.filename} — ${formatDate(photo.taken_at)}`}
    >
      <img
        src={api.thumbnailUrl(photo.image_id, height > 320 ? 'large' : 'grid')}
        alt=""
        loading="lazy"
        decoding="async"
        width={photo.width || undefined}
        height={photo.height || undefined}
        onLoad={(e) => {
          setLoaded(true)
          e.currentTarget.dataset.loaded = 'true'
        }}
        data-loaded={loaded}
        className="photo-fade h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
      />

      {/* Caption only on hover, so the grid stays about the photographs. */}
      <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-2 text-left text-[11px] text-white opacity-0 transition-opacity group-hover:opacity-100">
        {formatDate(photo.taken_at)}
      </span>

      {typeof photo.score === 'number' && (
        <span className="pointer-events-none absolute right-1.5 top-1.5 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-white opacity-0 transition-opacity group-hover:opacity-100">
          {(photo.score * 100).toFixed(0)}%
        </span>
      )}
    </button>
  )
}

export function PhotoGrid({
  photos,
  onOpen,
  onLoadMore,
  hasMore = false,
  loadingMore = false,
  selection,
  onToggleSelect,
}: {
  photos: Photo[]
  onOpen: (index: number) => void
  onLoadMore?: () => void
  hasMore?: boolean
  loadingMore?: boolean
  selection?: Set<number>
  onToggleSelect?: (imageId: number) => void
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const sentinelRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [scrollY, setScrollY] = useState(0)
  const [viewportHeight, setViewportHeight] = useState(0)

  useLayoutEffect(() => {
    const element = containerRef.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(element)
    setWidth(element.clientWidth)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    // Only rows near the viewport are mounted. Without this, scrolling
    // through a 200k-photo library eventually holds every <img> it ever
    // rendered, and the tab dies.
    const update = () => {
      setScrollY(window.scrollY)
      setViewportHeight(window.innerHeight)
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])

  const rows = useMemo(() => justify(photos, width), [photos, width])
  const totalHeight = rows.length ? rows[rows.length - 1].top + rows[rows.length - 1].height : 0

  const containerTop = containerRef.current?.offsetTop ?? 0
  const visibleRows = useMemo(() => {
    if (!rows.length) return rows
    const start = scrollY - containerTop - OVERSCAN_PX
    const end = scrollY - containerTop + viewportHeight + OVERSCAN_PX
    return rows.filter((row) => row.top + row.height >= start && row.top <= end)
  }, [rows, scrollY, viewportHeight, containerTop])

  const indexOf = useCallback(
    (photo: Photo) => photos.findIndex((p) => p.image_id === photo.image_id),
    [photos],
  )

  useEffect(() => {
    const sentinel = sentinelRef.current
    if (!sentinel || !onLoadMore || !hasMore) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) onLoadMore()
      },
      { rootMargin: '800px' },
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [onLoadMore, hasMore, photos.length])

  return (
    <div>
      <div ref={containerRef} className="relative w-full" style={{ height: totalHeight }}>
        {visibleRows.map((row) => (
          <div
            key={row.top}
            className="absolute left-0 flex"
            style={{ top: row.top, height: row.height, gap: GAP }}
          >
            {row.photos.map((photo) => {
              const ratio =
                photo.width > 0 && photo.height > 0
                  ? Math.min(Math.max(photo.width / photo.height, 0.4), 3.2)
                  : 1.5
              return (
                <PhotoTile
                  key={photo.image_id}
                  photo={photo}
                  width={row.height * ratio}
                  height={row.height}
                  selected={selection?.has(photo.image_id)}
                  onToggleSelect={onToggleSelect ? () => onToggleSelect(photo.image_id) : undefined}
                  onOpen={() => onOpen(indexOf(photo))}
                />
              )
            })}
          </div>
        ))}
      </div>

      <div ref={sentinelRef} className="h-px" />
      {loadingMore && (
        <p className="py-8 text-center text-sm text-muted-foreground">Loading more…</p>
      )}
    </div>
  )
}
