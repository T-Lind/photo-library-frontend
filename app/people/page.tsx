'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, EyeOff, Merge, Pencil, Sparkles, X } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { toast } from '@/hooks/use-toast'
import api, { type Face, type Person } from '@/lib/api'
import { cn, formatCount, initials, personLabel } from '@/lib/utils'

export default function PeoplePage() {
  const queryClient = useQueryClient()
  const [minPhotos, setMinPhotos] = useState(2)
  const [includeHidden, setIncludeHidden] = useState(false)
  const [editing, setEditing] = useState<number | null>(null)
  const [draftName, setDraftName] = useState('')
  const [mergeSource, setMergeSource] = useState<Person | null>(null)

  const peopleQuery = useQuery({
    queryKey: ['people', { minPhotos, includeHidden }],
    queryFn: () => api.people({ minPhotos, includeHidden }),
  })

  const unassignedQuery = useQuery({
    queryKey: ['unassigned-faces'],
    queryFn: () => api.unassignedFaces(60, 0.35),
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['people'] })
    queryClient.invalidateQueries({ queryKey: ['unassigned-faces'] })
    queryClient.invalidateQueries({ queryKey: ['search'] })
    queryClient.invalidateQueries({ queryKey: ['stats'] })
  }

  const rename = useMutation({
    mutationFn: ({ id, name }: { id: number; name: string }) => api.renamePerson(id, name),
    onSuccess: (person) => {
      setEditing(null)
      invalidate()
      toast({ title: `Renamed to ${personLabel(person)}` })
    },
    onError: (e) =>
      toast({ title: 'Rename failed', description: e.message, variant: 'destructive' }),
  })

  const hide = useMutation({
    mutationFn: ({ id, hidden }: { id: number; hidden: boolean }) => api.hidePerson(id, hidden),
    onSuccess: (_, { hidden }) => {
      invalidate()
      toast({ title: hidden ? 'Person hidden' : 'Person restored' })
    },
  })

  const merge = useMutation({
    mutationFn: ({ source, target }: { source: number; target: number }) =>
      api.mergePeople(source, target),
    onSuccess: (person) => {
      setMergeSource(null)
      invalidate()
      toast({
        title: 'Merged',
        description: `${personLabel(person)} now has ${formatCount(person.photo_count, 'photo')}.`,
      })
    },
    onError: (e) =>
      toast({ title: 'Merge failed', description: e.message, variant: 'destructive' }),
  })

  const assign = useMutation({
    mutationFn: ({ faceIds, personId }: { faceIds: number[]; personId?: number }) =>
      api.assignFaces(faceIds, personId),
    onSuccess: () => {
      invalidate()
      toast({ title: 'Face assigned' })
    },
  })

  const people = peopleQuery.data ?? []
  const unassigned = unassignedQuery.data?.faces ?? []

  return (
    <div className="py-6">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">People</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Name the people in your library so you can search by them. Clustering is
            automatic; corrections you make here are permanent.
          </p>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <Label htmlFor="min-photos" className="whitespace-nowrap text-sm font-normal">
              Min photos
            </Label>
            <Input
              id="min-photos"
              type="number"
              min={1}
              value={minPhotos}
              onChange={(e) => setMinPhotos(Math.max(1, Number(e.target.value) || 1))}
              className="h-9 w-20"
            />
          </div>
          <div className="flex items-center gap-2">
            <Switch id="hidden" checked={includeHidden} onCheckedChange={setIncludeHidden} />
            <Label htmlFor="hidden" className="text-sm font-normal">
              Show hidden
            </Label>
          </div>
        </div>
      </header>

      {mergeSource && (
        <div className="mb-4 flex items-center gap-3 rounded-lg border border-accent/40 bg-accent/10 p-3 text-sm">
          <Merge className="h-4 w-4 shrink-0 text-accent" />
          <span>
            Pick who <strong>{personLabel(mergeSource)}</strong> really is. Their{' '}
            {formatCount(mergeSource.photo_count, 'photo')} will move over.
          </span>
          <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setMergeSource(null)}>
            Cancel
          </Button>
        </div>
      )}

      {peopleQuery.isLoading && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {Array.from({ length: 12 }).map((_, i) => (
            <Skeleton key={i} className="aspect-[3/4]" />
          ))}
        </div>
      )}

      {!peopleQuery.isLoading && people.length === 0 && (
        <p className="py-16 text-center text-sm text-muted-foreground">
          No one appears in at least {minPhotos} photos yet.
        </p>
      )}

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {people.map((person) => {
          const isMergeTarget = mergeSource && mergeSource.person_id !== person.person_id
          return (
            <div
              key={person.person_id}
              className={cn(
                'group relative overflow-hidden rounded-xl border bg-card transition-shadow hover:shadow-md',
                person.hidden && 'opacity-50',
                isMergeTarget && 'cursor-pointer ring-2 ring-accent/60',
              )}
              onClick={() =>
                isMergeTarget &&
                merge.mutate({ source: mergeSource.person_id, target: person.person_id })
              }
            >
              <Link
                href={`/person?id=${person.person_id}`}
                className={cn('block aspect-square bg-muted', isMergeTarget && 'pointer-events-none')}
              >
                {person.cover_face_id >= 0 ? (
                  <img
                    src={api.faceCropUrl(person.cover_face_id)}
                    alt={personLabel(person)}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="grid h-full w-full place-items-center text-2xl text-muted-foreground">
                    {initials(personLabel(person))}
                  </span>
                )}
              </Link>

              <div className="p-3">
                {editing === person.person_id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      rename.mutate({ id: person.person_id, name: draftName })
                    }}
                    className="flex gap-1"
                  >
                    <Input
                      autoFocus
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      onKeyDown={(e) => e.key === 'Escape' && setEditing(null)}
                      className="h-8"
                      placeholder="Name"
                    />
                    <Button type="submit" size="icon" className="h-8 w-8 shrink-0">
                      <Check className="h-4 w-4" />
                    </Button>
                  </form>
                ) : (
                  <>
                    <p className="truncate text-sm font-medium">{personLabel(person)}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatCount(person.photo_count, 'photo')}
                    </p>
                  </>
                )}
              </div>

              {!isMergeTarget && editing !== person.person_id && (
                <div className="absolute right-2 top-2 flex gap-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
                  <IconButton
                    label="Rename"
                    onClick={() => {
                      setEditing(person.person_id)
                      setDraftName(person.name)
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </IconButton>
                  <IconButton label="Merge into someone else" onClick={() => setMergeSource(person)}>
                    <Merge className="h-3.5 w-3.5" />
                  </IconButton>
                  <IconButton
                    label={person.hidden ? 'Unhide' : 'Hide'}
                    onClick={() => hide.mutate({ id: person.person_id, hidden: !person.hidden })}
                  >
                    {person.hidden ? <X className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  </IconButton>
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* --- review queue ------------------------------------------------- */}
      {unassigned.length > 0 && (
        <section className="mt-12">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Sparkles className="h-4 w-4 text-accent" />
            Unidentified faces
            <Badge>{unassigned.length}</Badge>
          </h2>
          <p className="mb-4 mt-1 text-sm text-muted-foreground">
            Faces photolib could not confidently attach to anyone. Give one a person and
            everything that looks like it will follow.
          </p>

          <div className="grid grid-cols-4 gap-3 sm:grid-cols-8 lg:grid-cols-12">
            {unassigned.map((face: Face) => (
              <button
                key={face.face_id}
                type="button"
                title="Create a new person from this face"
                onClick={() => assign.mutate({ faceIds: [face.face_id] })}
                className="group relative aspect-square overflow-hidden rounded-lg border bg-muted"
              >
                <img
                  src={api.faceCropUrl(face.face_id)}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
                <span className="absolute inset-0 grid place-items-center bg-black/60 text-[11px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100">
                  New person
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

function IconButton({
  label,
  onClick,
  children,
}: {
  label: string
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        onClick()
      }}
      className="grid h-7 w-7 place-items-center rounded-md bg-background/85 text-foreground shadow-sm backdrop-blur transition-colors hover:bg-background"
    >
      {children}
    </button>
  )
}
