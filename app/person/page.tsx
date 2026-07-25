'use client'

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Check, Sparkles, Trash2, X } from 'lucide-react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useState } from 'react'

import { Lightbox } from '@/components/lightbox'
import { PhotoGrid } from '@/components/photo-grid'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { toast } from '@/hooks/use-toast'
import api from '@/lib/api'
import { formatCount, initials, personLabel } from '@/lib/utils'

const PER_PAGE = 60

function PersonPageInner() {
  const personId = Number(useSearchParams().get('id'))
  const router = useRouter()
  const queryClient = useQueryClient()
  const [lightbox, setLightbox] = useState<number | null>(null)
  const [name, setName] = useState<string | null>(null)
  const [dismissed, setDismissed] = useState<Set<number>>(new Set())

  const personQuery = useQuery({
    queryKey: ['person', personId],
    queryFn: () => api.person(personId),
    enabled: Number.isFinite(personId),
  })

  const photosQuery = useInfiniteQuery({
    queryKey: ['search', { person: personId }],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      api.search({
        people_ids: [personId],
        sort: 'date_desc',
        page: pageParam as number,
        per_page: PER_PAGE,
      }),
    getNextPageParam: (last) =>
      last.page * last.per_page < last.total ? last.page + 1 : undefined,
    enabled: Number.isFinite(personId),
  })

  const suggestionsQuery = useQuery({
    queryKey: ['suggestions', personId],
    queryFn: () => api.suggestions(personId, 48),
    enabled: Number.isFinite(personId),
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['person', personId] })
    queryClient.invalidateQueries({ queryKey: ['people'] })
    queryClient.invalidateQueries({ queryKey: ['search'] })
    queryClient.invalidateQueries({ queryKey: ['suggestions', personId] })
    queryClient.invalidateQueries({ queryKey: ['unassigned-faces'] })
  }

  const rename = useMutation({
    mutationFn: (value: string) => api.renamePerson(personId, value),
    onSuccess: (person) => {
      setName(null)
      invalidate()
      toast({ title: `Renamed to ${personLabel(person)}` })
    },
  })

  const confirmFace = useMutation({
    mutationFn: (faceId: number) => api.assignFaces([faceId], personId),
    onSuccess: () => {
      invalidate()
      toast({ title: 'Added to this person' })
    },
  })

  const removePerson = useMutation({
    mutationFn: () => api.deletePerson(personId),
    onSuccess: () => {
      invalidate()
      toast({ title: 'Person removed', description: 'Their faces are unassigned again.' })
      router.push('/people')
    },
  })

  const person = personQuery.data
  const photos = photosQuery.data?.pages.flatMap((p) => p.results) ?? []
  const suggestions = (suggestionsQuery.data?.suggestions ?? []).filter(
    (s) => !dismissed.has(s.face_id),
  )

  if (personQuery.isError) {
    return (
      <div className="py-24 text-center">
        <p className="text-sm text-muted-foreground">That person no longer exists.</p>
        <Button variant="outline" className="mt-4" onClick={() => router.push('/people')}>
          Back to people
        </Button>
      </div>
    )
  }

  return (
    <div className="py-6">
      <Link
        href="/people"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> People
      </Link>

      <header className="mb-6 flex flex-wrap items-center gap-4">
        <div className="h-20 w-20 shrink-0 overflow-hidden rounded-full bg-muted">
          {person && person.cover_face_id >= 0 ? (
            <img
              src={api.faceCropUrl(person.cover_face_id)}
              alt=""
              className="h-full w-full object-cover"
            />
          ) : (
            <span className="grid h-full w-full place-items-center text-xl text-muted-foreground">
              {person ? initials(personLabel(person)) : '…'}
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          {person && name !== null ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                rename.mutate(name)
              }}
              className="flex max-w-sm gap-2"
            >
              <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} />
              <Button type="submit" size="sm">
                Save
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setName(null)}>
                Cancel
              </Button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => person && setName(person.name)}
              className="text-left"
            >
              <h1 className="text-2xl font-semibold tracking-tight hover:underline">
                {person ? personLabel(person) : <Skeleton className="h-8 w-40" />}
              </h1>
            </button>
          )}
          {person && (
            <p className="mt-1 text-sm text-muted-foreground">
              {formatCount(person.photo_count, 'photo')} · {formatCount(person.face_count, 'face')}
              {!person.name && ' · click the name to label them'}
            </p>
          )}
        </div>

        <Button
          variant="outline"
          className="gap-2 text-destructive hover:text-destructive"
          onClick={() => removePerson.mutate()}
        >
          <Trash2 className="h-4 w-4" /> Remove
        </Button>
      </header>

      {suggestions.length > 0 && (
        <section className="mb-8 rounded-xl border bg-card p-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Sparkles className="h-4 w-4 text-accent" />
            Is this also {person ? personLabel(person) : 'them'}?
            <Badge>{suggestions.length}</Badge>
          </h2>
          <p className="mb-3 mt-1 text-xs text-muted-foreground">
            Unidentified faces that look like them. Confirming one teaches the matcher.
          </p>

          <div className="grid grid-cols-4 gap-3 sm:grid-cols-8 lg:grid-cols-12">
            {suggestions.map((face) => (
              <div key={face.face_id} className="group relative aspect-square">
                <img
                  src={api.faceCropUrl(face.face_id)}
                  alt=""
                  loading="lazy"
                  className="h-full w-full rounded-lg border object-cover"
                />
                <span className="absolute left-1 top-1 rounded bg-black/65 px-1 text-[10px] tabular-nums text-white">
                  {((face.similarity ?? 0) * 100).toFixed(0)}%
                </span>
                <div className="absolute inset-x-0 bottom-0 flex justify-center gap-1 p-1 opacity-0 transition-opacity group-hover:opacity-100">
                  <button
                    type="button"
                    aria-label="Yes, that's them"
                    onClick={() => confirmFace.mutate(face.face_id)}
                    className="grid h-7 w-7 place-items-center rounded-md bg-accent text-accent-foreground"
                  >
                    <Check className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Not them"
                    onClick={() => setDismissed((d) => new Set(d).add(face.face_id))}
                    className="grid h-7 w-7 place-items-center rounded-md bg-background/90 text-foreground"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {photosQuery.isLoading ? (
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-6">
          {Array.from({ length: 12 }).map((_, i) => (
            <Skeleton key={i} className="aspect-[4/3]" />
          ))}
        </div>
      ) : photos.length === 0 ? (
        <p className="py-16 text-center text-sm text-muted-foreground">
          No photos are attributed to this person.
        </p>
      ) : (
        <PhotoGrid
          photos={photos}
          onOpen={setLightbox}
          onLoadMore={photosQuery.fetchNextPage}
          hasMore={!!photosQuery.hasNextPage}
          loadingMore={photosQuery.isFetchingNextPage}
        />
      )}

      {lightbox !== null && (
        <Lightbox
          photos={photos}
          index={lightbox}
          onIndexChange={setLightbox}
          onClose={() => setLightbox(null)}
          onOpenPerson={(id) => router.push(`/person?id=${id}`)}
        />
      )}
    </div>
  )
}

/**
 * `useSearchParams` suspends during prerender, so the page needs a boundary
 * to be statically exportable. The person id lives in the query string
 * rather than a route segment for the same reason: `output: 'export'` has no
 * way to enumerate dynamic segments for ids that only exist at runtime.
 */
export default function PersonPage() {
  return (
    <Suspense fallback={<Skeleton className="mt-10 h-24 w-full max-w-sm" />}>
      <PersonPageInner />
    </Suspense>
  )
}
