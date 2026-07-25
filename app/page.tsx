'use client'

import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { ImageUp, Search, SlidersHorizontal, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useCallback, useMemo, useRef, useState } from 'react'
import type { DateRange } from 'react-day-picker'

import { DateRangePicker } from '@/components/date-range-picker'
import { Lightbox } from '@/components/lightbox'
import { PeoplePicker } from '@/components/people-picker'
import { PhotoGrid } from '@/components/photo-grid'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { toast } from '@/hooks/use-toast'
import api, {
  ApiError,
  type Face,
  type PeopleMode,
  type Photo,
  type SortOption,
} from '@/lib/api'
import { cn, formatCount } from '@/lib/utils'

const PER_PAGE = 60

interface Filters {
  people: number[]
  peopleMode: PeopleMode
  range?: DateRange
  hasLocation: boolean
  untaggedOnly: boolean
}

const EMPTY: Filters = {
  people: [],
  peopleMode: 'any',
  range: undefined,
  hasLocation: false,
  untaggedOnly: false,
}

export default function PhotosPage() {
  const router = useRouter()
  const [input, setInput] = useState('')
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<Filters>(EMPTY)
  const [sort, setSort] = useState<SortOption>('relevance')
  const [showFilters, setShowFilters] = useState(false)
  const [lightbox, setLightbox] = useState<number | null>(null)
  const [uploadResults, setUploadResults] = useState<Photo[] | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const { data: stats } = useQuery({ queryKey: ['stats'], queryFn: api.stats })

  const activeFilterCount =
    filters.people.length +
    (filters.range?.from ? 1 : 0) +
    (filters.hasLocation ? 1 : 0) +
    (filters.untaggedOnly ? 1 : 0)

  const searchBody = useMemo(
    () => ({
      query: query || null,
      people_ids: filters.people,
      people_mode: filters.peopleMode,
      start_date: filters.range?.from?.toISOString() ?? null,
      // Include the whole end day, not just midnight on it.
      end_date: filters.range?.to
        ? new Date(new Date(filters.range.to).setHours(23, 59, 59, 999)).toISOString()
        : null,
      has_location: filters.hasLocation ? true : null,
      untagged_only: filters.untaggedOnly,
      sort,
      per_page: PER_PAGE,
    }),
    [query, filters, sort],
  )

  const {
    data,
    isLoading,
    isError,
    error,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ['search', searchBody],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => api.search({ ...searchBody, page: pageParam as number }),
    getNextPageParam: (last) =>
      last.page * last.per_page < last.total ? last.page + 1 : undefined,
    enabled: uploadResults === null,
  })

  const photos = uploadResults ?? (data?.pages.flatMap((p) => p.results) ?? [])
  const total = uploadResults ? uploadResults.length : (data?.pages[0]?.total ?? 0)
  const tookMs = data?.pages[0]?.took_ms

  const runSearch = useCallback(() => {
    setUploadResults(null)
    setQuery(input.trim())
  }, [input])

  const onUpload = async (file: File) => {
    try {
      const results = await api.searchByImage(file, PER_PAGE)
      setUploadResults(results.results)
      setLightbox(null)
      toast({
        title: 'Reverse image search',
        description: `${formatCount(results.results.length, 'match', 'matches')} in ${results.took_ms}ms`,
      })
    } catch (e) {
      toast({
        title: 'Search failed',
        description: e instanceof Error ? e.message : 'Unknown error',
        variant: 'destructive',
      })
    }
  }

  const onSearchFace = async (face: Face) => {
    try {
      const { faces } = await api.searchFaces({ face_id: face.face_id, limit: 200 })
      const ids = [...new Set(faces.map((f) => f.image_id))]
      if (!ids.length) {
        toast({ title: 'No other photos found with that face' })
        return
      }
      // Reuse the photos already loaded, ordered by face similarity.
      const known = new Map(photos.map((p) => [p.image_id, p]))
      const matched = ids.map((id) => known.get(id)).filter((p): p is Photo => !!p)
      setUploadResults(matched.length ? matched : photos.filter((p) => ids.includes(p.image_id)))
      setLightbox(null)
      toast({ title: `${formatCount(ids.length, 'photo')} with that face` })
    } catch (e) {
      toast({
        title: 'Face search failed',
        description: e instanceof Error ? e.message : 'Unknown error',
        variant: 'destructive',
      })
    }
  }

  const notReady = stats && !stats.ready

  return (
    <div className="py-6">
      {/* --- search bar --------------------------------------------------- */}
      <div className="sticky top-14 z-30 -mx-4 mb-4 bg-background/85 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && runSearch()}
              placeholder="Describe a photo — “kids on the beach at sunset”"
              className="h-10 pl-9 pr-9"
              aria-label="Search photos"
            />
            {input && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setInput('')
                  setQuery('')
                  setUploadResults(null)
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <Button onClick={runSearch} className="h-10">
            Search
          </Button>

          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) onUpload(file)
              e.target.value = ''
            }}
          />
          <Button
            variant="outline"
            className="h-10 gap-2"
            onClick={() => fileInput.current?.click()}
            title="Find photos that look like an image you upload"
          >
            <ImageUp className="h-4 w-4" />
            <span className="hidden sm:inline">By image</span>
          </Button>

          <Button
            variant={showFilters || activeFilterCount ? 'secondary' : 'outline'}
            className="h-10 gap-2"
            onClick={() => setShowFilters((v) => !v)}
            aria-expanded={showFilters}
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span className="hidden sm:inline">Filters</span>
            {activeFilterCount > 0 && <Badge variant="accent">{activeFilterCount}</Badge>}
          </Button>

          <Select value={sort} onValueChange={(v) => setSort(v as SortOption)}>
            <SelectTrigger className="h-10 w-[150px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="relevance">Best match</SelectItem>
              <SelectItem value="date_desc">Newest first</SelectItem>
              <SelectItem value="date_asc">Oldest first</SelectItem>
              <SelectItem value="added_desc">Recently added</SelectItem>
              <SelectItem value="random">Shuffle</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {showFilters && (
          <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border bg-card p-3">
            <PeoplePicker
              selected={filters.people}
              onChange={(people) => setFilters((f) => ({ ...f, people }))}
            />
            {filters.people.length > 1 && (
              <div className="flex items-center gap-2">
                <Switch
                  id="people-mode"
                  checked={filters.peopleMode === 'all'}
                  onCheckedChange={(checked) =>
                    setFilters((f) => ({ ...f, peopleMode: checked ? 'all' : 'any' }))
                  }
                />
                <Label htmlFor="people-mode" className="text-sm font-normal">
                  All together
                </Label>
              </div>
            )}

            <DateRangePicker
              dateRange={filters.range}
              setDateRange={(range) => setFilters((f) => ({ ...f, range }))}
              className="w-auto"
            />

            <div className="flex items-center gap-2">
              <Switch
                id="has-location"
                checked={filters.hasLocation}
                onCheckedChange={(hasLocation) => setFilters((f) => ({ ...f, hasLocation }))}
              />
              <Label htmlFor="has-location" className="text-sm font-normal">
                Has location
              </Label>
            </div>

            <div className="flex items-center gap-2">
              <Switch
                id="untagged"
                checked={filters.untaggedOnly}
                onCheckedChange={(untaggedOnly) => setFilters((f) => ({ ...f, untaggedOnly }))}
              />
              <Label htmlFor="untagged" className="text-sm font-normal">
                Unidentified faces
              </Label>
            </div>

            {activeFilterCount > 0 && (
              <Button variant="ghost" size="sm" onClick={() => setFilters(EMPTY)}>
                Reset
              </Button>
            )}
          </div>
        )}

        <p className="mt-2 h-5 text-xs text-muted-foreground">
          {uploadResults ? (
            <span className="flex items-center gap-2">
              Showing visual matches for your upload.
              <button
                className="underline underline-offset-2"
                onClick={() => setUploadResults(null)}
              >
                Back to search
              </button>
            </span>
          ) : isLoading ? (
            'Searching…'
          ) : total > 0 ? (
            `${total.toLocaleString()} ${total === 1 ? 'photo' : 'photos'}${
              tookMs !== undefined ? ` · ${tookMs.toFixed(0)}ms` : ''
            }`
          ) : (
            ''
          )}
        </p>
      </div>

      {/* --- results ------------------------------------------------------ */}
      {notReady && (
        <EmptyState
          title="No photos indexed yet"
          body="Point photolib at a folder and it will index it in the background."
          action={<Button onClick={() => router.push('/library')}>Index a folder</Button>}
        />
      )}

      {isError && !notReady && (
        <EmptyState
          title="Could not reach the library"
          body={error instanceof ApiError ? error.message : 'Unknown error'}
        />
      )}

      {isLoading && !notReady && (
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-6">
          {Array.from({ length: 18 }).map((_, i) => (
            <Skeleton key={i} className="aspect-[4/3]" />
          ))}
        </div>
      )}

      {!isLoading && !isError && photos.length === 0 && !notReady && (
        <EmptyState
          title="Nothing matched"
          body={
            query
              ? `No photos match “${query}”. Try describing the scene differently, or clear the filters.`
              : 'No photos match these filters.'
          }
          action={
            activeFilterCount > 0 ? (
              <Button variant="outline" onClick={() => setFilters(EMPTY)}>
                Clear filters
              </Button>
            ) : undefined
          }
        />
      )}

      {photos.length > 0 && (
        <PhotoGrid
          photos={photos}
          onOpen={setLightbox}
          onLoadMore={fetchNextPage}
          hasMore={!uploadResults && !!hasNextPage}
          loadingMore={isFetchingNextPage}
        />
      )}

      {lightbox !== null && (
        <Lightbox
          photos={photos}
          index={lightbox}
          onIndexChange={setLightbox}
          onClose={() => setLightbox(null)}
          onSearchFace={onSearchFace}
          onOpenPerson={(personId) => router.push(`/person?id=${personId}`)}
        />
      )}
    </div>
  )
}

function EmptyState({
  title,
  body,
  action,
}: {
  title: string
  body: string
  action?: React.ReactNode
}) {
  return (
    <div className={cn('mx-auto max-w-md py-24 text-center')}>
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-2 text-sm text-muted-foreground">{body}</p>
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </div>
  )
}
