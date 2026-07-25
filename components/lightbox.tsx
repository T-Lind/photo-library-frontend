'use client'

import { useQuery } from '@tanstack/react-query'
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Info,
  ScanFace,
  Sparkles,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import api, { type Face, type Photo } from '@/lib/api'
import { cn, formatBytes, formatDateTime } from '@/lib/utils'

interface LightboxProps {
  photos: Photo[]
  index: number
  onIndexChange: (index: number) => void
  onClose: () => void
  onSearchFace?: (face: Face) => void
  onOpenPerson?: (personId: number) => void
}

/** Bounding boxes are stored in original-image pixels; scale to the render. */
function FaceOverlay({
  faces,
  natural,
  names,
  onSearchFace,
  onOpenPerson,
}: {
  faces: Face[]
  natural: { width: number; height: number }
  names: Map<number, string>
  onSearchFace?: (face: Face) => void
  onOpenPerson?: (personId: number) => void
}) {
  if (!natural.width || !natural.height) return null

  return (
    <div className="pointer-events-none absolute inset-0">
      {faces.map((face) => {
        const [x, y, w, h] = face.bbox
        const style = {
          left: `${(x / natural.width) * 100}%`,
          top: `${(y / natural.height) * 100}%`,
          width: `${(w / natural.width) * 100}%`,
          height: `${(h / natural.height) * 100}%`,
        }
        const personId = face.person_id ?? -1
        const label = personId >= 0 ? names.get(personId) || `Person ${personId}` : 'Unknown'
        return (
          <button
            key={face.face_id}
            type="button"
            style={style}
            onClick={() => (personId >= 0 && onOpenPerson ? onOpenPerson(personId) : onSearchFace?.(face))}
            className="pointer-events-auto absolute rounded-md border-2 border-white/85 shadow-[0_0_0_1px_rgba(0,0,0,0.4)] transition-colors hover:border-accent"
          >
            <span className="absolute left-0 top-full mt-1 whitespace-nowrap rounded bg-black/75 px-1.5 py-0.5 text-[11px] text-white">
              {label}
            </span>
          </button>
        )
      })}
    </div>
  )
}

export function Lightbox({
  photos,
  index,
  onIndexChange,
  onClose,
  onSearchFace,
  onOpenPerson,
}: LightboxProps) {
  const photo = photos[index]
  const [showInfo, setShowInfo] = useState(true)
  const [showFaces, setShowFaces] = useState(false)
  const [natural, setNatural] = useState({ width: 0, height: 0 })
  const closeRef = useRef<HTMLButtonElement>(null)

  const { data: details } = useQuery({
    queryKey: ['photo', photo?.image_id],
    queryFn: () => api.photoDetails(photo.image_id),
    enabled: !!photo,
  })

  const { data: similar } = useQuery({
    queryKey: ['similar', photo?.image_id],
    queryFn: () => api.similar(photo.image_id, 12),
    enabled: !!photo && showInfo,
  })

  const go = useCallback(
    (delta: number) => {
      const next = index + delta
      if (next >= 0 && next < photos.length) onIndexChange(next)
    },
    [index, photos.length, onIndexChange],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      switch (e.key) {
        case 'Escape':
          onClose()
          break
        case 'ArrowLeft':
          go(-1)
          break
        case 'ArrowRight':
          go(1)
          break
        case 'i':
          setShowInfo((v) => !v)
          break
        case 'f':
          setShowFaces((v) => !v)
          break
      }
    }
    window.addEventListener('keydown', onKey)
    // Lock background scrolling while the lightbox owns the screen.
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [go, onClose])

  useEffect(() => setNatural({ width: 0, height: 0 }), [photo?.image_id])

  if (!photo) return null

  const names = new Map((details?.people ?? []).map((p) => [p.person_id, p.name || `Person ${p.person_id}`]))

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={photo.filename}
      className="fixed inset-0 z-50 flex flex-col bg-black/95 backdrop-blur-sm"
    >
      <div className="flex items-center gap-2 px-3 py-2 text-white">
        <span className="truncate text-sm font-medium">{photo.filename}</span>
        <span className="shrink-0 text-xs text-white/50">
          {index + 1} / {photos.length}
        </span>

        <div className="ml-auto flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Toggle face boxes (f)"
            aria-pressed={showFaces}
            onClick={() => setShowFaces((v) => !v)}
            className={cn('text-white hover:bg-white/15 hover:text-white', showFaces && 'bg-white/20')}
          >
            <ScanFace className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Toggle details (i)"
            aria-pressed={showInfo}
            onClick={() => setShowInfo((v) => !v)}
            className={cn('text-white hover:bg-white/15 hover:text-white', showInfo && 'bg-white/20')}
          >
            <Info className="h-4 w-4" />
          </Button>
          <a
            href={api.imageUrl(photo.image_id, true)}
            download
            aria-label="Download original"
            className="grid h-9 w-9 place-items-center rounded-md text-white hover:bg-white/15"
          >
            <Download className="h-4 w-4" />
          </a>
          <Button
            ref={closeRef}
            variant="ghost"
            size="icon"
            aria-label="Close (Esc)"
            onClick={onClose}
            className="text-white hover:bg-white/15 hover:text-white"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="relative flex min-h-0 flex-1 items-center justify-center p-2">
          {index > 0 && (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Previous (←)"
              onClick={() => go(-1)}
              className="absolute left-2 z-10 h-12 w-12 rounded-full bg-black/40 text-white hover:bg-black/60 hover:text-white"
            >
              <ChevronLeft className="h-6 w-6" />
            </Button>
          )}

          <div className="relative max-h-full">
            <img
              key={photo.image_id}
              src={api.imageUrl(photo.image_id)}
              alt={photo.filename}
              onLoad={(e) =>
                setNatural({
                  width: e.currentTarget.naturalWidth,
                  height: e.currentTarget.naturalHeight,
                })
              }
              className="max-h-[calc(100vh-8rem)] max-w-full object-contain"
              // A low-res thumbnail is almost always cached already, so the
              // frame is never empty while the original downloads.
              style={{
                backgroundImage: `url(${api.thumbnailUrl(photo.image_id, 'medium')})`,
                backgroundSize: 'contain',
                backgroundRepeat: 'no-repeat',
                backgroundPosition: 'center',
              }}
            />
            {showFaces && details?.faces && (
              <FaceOverlay
                faces={details.faces}
                natural={natural}
                names={names}
                onSearchFace={onSearchFace}
                onOpenPerson={onOpenPerson}
              />
            )}
          </div>

          {index < photos.length - 1 && (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Next (→)"
              onClick={() => go(1)}
              className="absolute right-2 z-10 h-12 w-12 rounded-full bg-black/40 text-white hover:bg-black/60 hover:text-white"
            >
              <ChevronRight className="h-6 w-6" />
            </Button>
          )}
        </div>

        {showInfo && (
          <aside className="w-full shrink-0 overflow-y-auto border-t border-white/10 bg-black/60 p-4 text-sm text-white/85 lg:w-80 lg:border-l lg:border-t-0">
            <dl className="space-y-3">
              <div>
                <dt className="text-xs uppercase tracking-wide text-white/40">Taken</dt>
                <dd>{formatDateTime(photo.taken_at)}</dd>
              </div>
              {details?.camera && (
                <div>
                  <dt className="text-xs uppercase tracking-wide text-white/40">Camera</dt>
                  <dd>{details.camera}</dd>
                </div>
              )}
              {photo.lat != null && photo.lon != null && (
                <div>
                  <dt className="text-xs uppercase tracking-wide text-white/40">Location</dt>
                  <dd>
                    <a
                      href={`https://www.openstreetmap.org/?mlat=${photo.lat}&mlon=${photo.lon}#map=15/${photo.lat}/${photo.lon}`}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="underline decoration-white/30 underline-offset-2 hover:decoration-white"
                    >
                      {photo.lat.toFixed(4)}, {photo.lon.toFixed(4)}
                    </a>
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-xs uppercase tracking-wide text-white/40">File</dt>
                <dd className="break-all">
                  {photo.width}×{photo.height}
                  {details?.file_size ? ` · ${formatBytes(details.file_size)}` : ''}
                </dd>
                {details?.folder && (
                  <dd className="mt-1 break-all text-xs text-white/45">{details.folder}</dd>
                )}
              </div>
            </dl>

            {!!details?.people?.length && (
              <section className="mt-6">
                <h3 className="mb-2 text-xs uppercase tracking-wide text-white/40">People</h3>
                <div className="flex flex-wrap gap-2">
                  {details.people.map((person) => (
                    <button
                      key={person.person_id}
                      type="button"
                      onClick={() => onOpenPerson?.(person.person_id)}
                      className="flex items-center gap-2 rounded-full bg-white/10 py-1 pl-1 pr-3 transition-colors hover:bg-white/20"
                    >
                      <img
                        src={api.faceCropUrl(person.face_id)}
                        alt=""
                        className="h-7 w-7 rounded-full object-cover"
                      />
                      <span className="text-xs">{person.name || `Person ${person.person_id}`}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {details && details.faces.length > (details.people?.length ?? 0) && (
              <p className="mt-3 text-xs text-white/40">
                {details.faces.length - (details.people?.length ?? 0)} unidentified face
                {details.faces.length - (details.people?.length ?? 0) === 1 ? '' : 's'} — press{' '}
                <kbd className="rounded bg-white/15 px-1">f</kbd> to show boxes.
              </p>
            )}

            {!!similar?.results?.length && (
              <section className="mt-6">
                <h3 className="mb-2 flex items-center gap-1.5 text-xs uppercase tracking-wide text-white/40">
                  <Sparkles className="h-3 w-3" /> Similar
                </h3>
                <div className="grid grid-cols-3 gap-1.5">
                  {similar.results.map((s) => {
                    const target = photos.findIndex((p) => p.image_id === s.image_id)
                    return (
                      <button
                        key={s.image_id}
                        type="button"
                        onClick={() => target >= 0 && onIndexChange(target)}
                        className="aspect-square overflow-hidden rounded"
                        title={target >= 0 ? s.filename : `${s.filename} (not in these results)`}
                      >
                        <img
                          src={api.thumbnailUrl(s.image_id, 'small')}
                          alt=""
                          loading="lazy"
                          className={cn(
                            'h-full w-full object-cover transition-opacity hover:opacity-80',
                            target < 0 && 'opacity-40',
                          )}
                        />
                      </button>
                    )
                  })}
                </div>
              </section>
            )}

            <p className="mt-6 text-[11px] leading-relaxed text-white/30">
              <kbd className="rounded bg-white/10 px-1">←</kbd>{' '}
              <kbd className="rounded bg-white/10 px-1">→</kbd> navigate ·{' '}
              <kbd className="rounded bg-white/10 px-1">i</kbd> info ·{' '}
              <kbd className="rounded bg-white/10 px-1">f</kbd> faces ·{' '}
              <kbd className="rounded bg-white/10 px-1">Esc</kbd> close
            </p>
          </aside>
        )}
      </div>
    </div>
  )
}
