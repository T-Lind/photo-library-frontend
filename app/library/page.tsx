'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, FolderPlus, Loader2, RefreshCw, Wrench } from 'lucide-react'
import { useState } from 'react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { toast } from '@/hooks/use-toast'
import api, { type Job } from '@/lib/api'
import { cn, formatDate } from '@/lib/utils'

const ACTIVE: Job['status'][] = ['pending', 'running']

export default function LibraryPage() {
  const queryClient = useQueryClient()
  const [folder, setFolder] = useState('')
  const [rebuild, setRebuild] = useState(false)
  const [prune, setPrune] = useState(false)

  const stats = useQuery({ queryKey: ['stats'], queryFn: api.stats })

  const jobs = useQuery({
    queryKey: ['jobs'],
    queryFn: api.jobs,
    // Poll quickly while something is running, then back off. Indexing a
    // large folder takes hours, and this is the only progress signal.
    refetchInterval: (query) =>
      (query.state.data ?? []).some((j) => ACTIVE.includes(j.status)) ? 1000 : 15000,
  })

  const duplicates = useQuery({
    queryKey: ['duplicates'],
    queryFn: api.duplicates,
    enabled: !!stats.data?.ready,
  })

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['jobs'] })
    queryClient.invalidateQueries({ queryKey: ['stats'] })
    queryClient.invalidateQueries({ queryKey: ['search'] })
    queryClient.invalidateQueries({ queryKey: ['people'] })
  }

  const onError = (e: Error) =>
    toast({ title: 'Could not start', description: e.message, variant: 'destructive' })

  const startIndex = useMutation({
    mutationFn: () => api.startIndex(folder.trim(), { rebuild, pruneMissing: prune }),
    onSuccess: () => {
      refresh()
      toast({
        title: 'Indexing started',
        description: 'Progress appears below. You can keep browsing while it runs.',
      })
    },
    onError,
  })

  const startRecluster = useMutation({
    mutationFn: () => api.startRecluster(),
    onSuccess: () => {
      refresh()
      toast({ title: 'Reclustering started' })
    },
    onError,
  })

  const startCompact = useMutation({
    mutationFn: () => api.startCompact(),
    onSuccess: () => {
      refresh()
      toast({ title: 'Compaction started' })
    },
    onError,
  })

  const cancel = useMutation({
    mutationFn: (id: string) => api.cancelJob(id),
    onSuccess: () => refresh(),
  })

  const s = stats.data
  const busy = (jobs.data ?? []).some((j) => ACTIVE.includes(j.status))

  return (
    <div className="py-6">
      <h1 className="text-2xl font-semibold tracking-tight">Library</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Everything here runs on your machine. Nothing is uploaded anywhere.
      </p>

      {/* --- stats --------------------------------------------------------- */}
      <section className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Photos" value={s?.total_images} />
        <Stat label="People" value={s?.total_people} hint={s ? `${s.named_people ?? 0} named` : undefined} />
        <Stat label="Faces" value={s?.total_faces} hint={s ? `${s.unassigned_faces ?? 0} unidentified` : undefined} />
        <Stat label="With location" value={s?.images_with_location} />
        <Stat label="Undated" value={s?.images_without_date} />
        <Stat
          label="Date range"
          text={
            s?.earliest_date
              ? `${formatDate(s.earliest_date)} – ${formatDate(s.latest_date)}`
              : '—'
          }
        />
      </section>

      {s?.embed_model && (
        <p className="mt-3 text-xs text-muted-foreground">
          Indexed with <code className="rounded bg-muted px-1 py-0.5">{s.embed_model}</code>
          {s.embed_dim ? ` (${s.embed_dim}-dim)` : ''} · faces{' '}
          <code className="rounded bg-muted px-1 py-0.5">{s.face_model}</code>
        </p>
      )}

      {/* --- index --------------------------------------------------------- */}
      <section className="mt-8 rounded-xl border bg-card p-5">
        <h2 className="flex items-center gap-2 font-semibold">
          <FolderPlus className="h-4 w-4" /> Add photos
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Give photolib a folder on this machine. It scans subfolders too, and
          re-running it only costs time for files that are new or changed.
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (folder.trim()) startIndex.mutate()
          }}
          className="mt-4 space-y-3"
        >
          <div className="flex flex-wrap gap-2">
            <Input
              value={folder}
              onChange={(e) => setFolder(e.target.value)}
              placeholder="/home/you/Pictures"
              className="min-w-[260px] flex-1 font-mono text-sm"
              aria-label="Folder to index"
            />
            <Button type="submit" disabled={!folder.trim() || busy || startIndex.isPending}>
              {startIndex.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Index folder
            </Button>
          </div>

          <div className="flex flex-wrap gap-6">
            <div className="flex items-center gap-2">
              <Switch id="rebuild" checked={rebuild} onCheckedChange={setRebuild} />
              <Label htmlFor="rebuild" className="text-sm font-normal">
                Rebuild from scratch
                <span className="block text-xs text-muted-foreground">
                  Discards the existing index. Needed after changing models.
                </span>
              </Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch id="prune" checked={prune} onCheckedChange={setPrune} />
              <Label htmlFor="prune" className="text-sm font-normal">
                Remove deleted files
                <span className="block text-xs text-muted-foreground">
                  Drop photos whose files are no longer on disk.
                </span>
              </Label>
            </div>
          </div>
        </form>

        {busy && (
          <p className="mt-3 text-xs text-muted-foreground">
            A job is already running — only one at a time writes to the library.
          </p>
        )}
      </section>

      {/* --- jobs ---------------------------------------------------------- */}
      {!!jobs.data?.length && (
        <section className="mt-6">
          <h2 className="mb-3 font-semibold">Jobs</h2>
          <ul className="space-y-2">
            {jobs.data.slice(0, 8).map((job) => (
              <li key={job.id} className="rounded-lg border bg-card p-3">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <Badge
                    variant={
                      job.status === 'failed'
                        ? 'destructive'
                        : job.status === 'done'
                          ? 'secondary'
                          : 'accent'
                    }
                  >
                    {job.status}
                  </Badge>
                  <span className="font-medium capitalize">{job.kind}</span>
                  {job.phase && <span className="text-muted-foreground">{job.phase}</span>}
                  <span className="ml-auto tabular-nums text-xs text-muted-foreground">
                    {job.elapsed}s
                  </span>
                  {ACTIVE.includes(job.status) && (
                    <Button variant="ghost" size="sm" onClick={() => cancel.mutate(job.id)}>
                      Cancel
                    </Button>
                  )}
                </div>

                {ACTIVE.includes(job.status) && job.total > 0 && (
                  <div className="mt-2">
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-accent transition-[width] duration-500"
                        style={{ width: `${job.percent}%` }}
                      />
                    </div>
                    <p className="mt-1 text-xs tabular-nums text-muted-foreground">
                      {job.current.toLocaleString()} / {job.total.toLocaleString()} ·{' '}
                      {job.percent}%
                      {typeof job.detail?.faces === 'number' && ` · ${job.detail.faces} faces`}
                    </p>
                  </div>
                )}

                {job.error && <p className="mt-2 text-xs text-destructive">{job.error}</p>}

                {job.status === 'done' && job.result && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    {summariseResult(job.result)}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* --- maintenance --------------------------------------------------- */}
      <section className="mt-8 grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border bg-card p-5">
          <h2 className="flex items-center gap-2 font-semibold">
            <RefreshCw className="h-4 w-4" /> Rebuild people
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Regroups every face from scratch. Useful after tuning the matching
            thresholds. Names and corrections you confirmed are kept.
          </p>
          <Button
            variant="outline"
            className="mt-4"
            disabled={busy || !s?.ready}
            onClick={() => startRecluster.mutate()}
          >
            Recluster faces
          </Button>
        </div>

        <div className="rounded-xl border bg-card p-5">
          <h2 className="flex items-center gap-2 font-semibold">
            <Wrench className="h-4 w-4" /> Optimise storage
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Merges the small files left behind by incremental indexing and
            rebuilds the search indexes. Worth running after a large import.
          </p>
          <Button
            variant="outline"
            className="mt-4"
            disabled={busy || !s?.ready}
            onClick={() => startCompact.mutate()}
          >
            Compact
          </Button>
        </div>
      </section>

      {/* --- duplicates ---------------------------------------------------- */}
      {!!duplicates.data?.groups?.length && (
        <section className="mt-8">
          <h2 className="flex items-center gap-2 font-semibold">
            <Copy className="h-4 w-4" /> Duplicates
            <Badge>{duplicates.data.groups.length}</Badge>
          </h2>
          <p className="mb-4 mt-1 text-sm text-muted-foreground">
            Identical copies and re-encoded versions of the same photo.
          </p>

          <ul className="space-y-3">
            {duplicates.data.groups.slice(0, 25).map((group, i) => (
              <li key={i} className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-3">
                <Badge variant={group.kind === 'identical' ? 'default' : 'outline'}>
                  {group.kind}
                </Badge>
                {group.image_ids.map((id) => (
                  <img
                    key={id}
                    src={api.thumbnailUrl(id, 'small')}
                    alt=""
                    loading="lazy"
                    className="h-16 w-16 rounded object-cover"
                  />
                ))}
                <span className="text-xs text-muted-foreground">
                  {group.image_ids.length} copies
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function Stat({
  label,
  value,
  text,
  hint,
}: {
  label: string
  value?: number
  text?: string
  hint?: string
}) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={cn('mt-1 font-semibold tabular-nums', text ? 'text-sm' : 'text-2xl')}>
        {text ?? (value === undefined ? '—' : value.toLocaleString())}
      </p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

function summariseResult(result: Record<string, unknown>): string {
  const parts: string[] = []
  const num = (key: string) => (typeof result[key] === 'number' ? (result[key] as number) : null)

  const added = num('added')
  const skipped = num('skipped')
  const failed = num('failed')
  const faces = num('faces_detected')
  const people = num('people')

  if (added !== null) parts.push(`${added.toLocaleString()} added`)
  if (skipped) parts.push(`${skipped.toLocaleString()} unchanged`)
  if (faces) parts.push(`${faces.toLocaleString()} faces`)
  if (people !== null) parts.push(`${people.toLocaleString()} people`)
  if (failed) parts.push(`${failed} failed`)

  return parts.join(' · ') || 'Finished'
}
