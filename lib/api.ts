/**
 * Typed client for the photolib API.
 *
 * Uses `fetch` rather than axios: every call here is a plain JSON request or
 * a multipart upload, and dropping the dependency removes ~30 KB from the
 * bundle. Errors carry the server's `detail` message so the UI can show
 * something better than "request failed".
 */

const RAW_BASE = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/+$/, '') ?? ''

/**
 * Default to a same-origin relative path.
 *
 * In the packaged app the Python backend serves this UI, so `/api/v1` is
 * simply the same server. In split development the dev server proxies
 * `/api/*` to the backend (see next.config.mjs). Either way the browser
 * makes a same-origin request and CORS is never involved.
 *
 * Setting NEXT_PUBLIC_API_BASE_URL overrides this — useful when pointing a
 * browser at a backend on another machine. It accepts either
 * "http://host:8000" or "http://host:8000/api/v1".
 */
export const API_BASE = !RAW_BASE
  ? '/api/v1'
  : RAW_BASE.endsWith('/api/v1')
    ? RAW_BASE
    : `${RAW_BASE}/api/v1`

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: {
        ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
        ...init?.headers,
      },
    })
  } catch {
    throw new ApiError(
      `Cannot reach the photolib API at ${API_BASE}. Is the backend running?`,
      0,
    )
  }

  if (response.status === 404 && response.headers.get('content-type')?.includes('text/html')) {
    // Same-origin path resolved to the UI's own HTML rather than the API —
    // almost always a dev server started without the backend behind it.
    throw new ApiError(
      `${path} returned HTML instead of JSON. The API does not appear to be ` +
        `behind ${API_BASE}; start the photolib backend, or set ` +
        `NEXT_PUBLIC_API_BASE_URL to point at it.`,
      404,
    )
  }

  if (!response.ok) {
    let detail = `${response.status} ${response.statusText}`
    try {
      const body = await response.json()
      if (typeof body?.detail === 'string') detail = body.detail
      else if (Array.isArray(body?.detail)) detail = body.detail.map((d: { msg?: string }) => d.msg).join(', ')
    } catch {
      /* response had no JSON body */
    }
    throw new ApiError(detail, response.status)
  }

  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type SortOption = 'relevance' | 'date_desc' | 'date_asc' | 'added_desc' | 'random'
export type PeopleMode = 'any' | 'all'
export type ThumbnailSize = 'small' | 'medium' | 'grid' | 'large' | 'preview'

export interface SearchParams {
  query?: string | null
  start_date?: string | null
  end_date?: string | null
  people_ids?: number[]
  people_mode?: PeopleMode
  has_location?: boolean | null
  has_faces?: boolean | null
  folder?: string | null
  untagged_only?: boolean
  sort?: SortOption
  page?: number
  per_page?: number
  min_score?: number | null
}

export interface Photo {
  image_id: number
  filename: string
  taken_at: string | null
  lat: number | null
  lon: number | null
  place: string
  people_ids: number[]
  face_count: number
  width: number
  height: number
  score?: number | null
}

export interface SearchResults {
  total: number
  page: number
  per_page: number
  took_ms: number
  scored: boolean
  results: Photo[]
}

export interface Face {
  face_id: number
  image_id: number
  person_id?: number | null
  bbox: [number, number, number, number] | number[]
  quality?: number | null
  det_score?: number | null
  confirmed?: boolean | null
  similarity?: number | null
}

export interface Person {
  person_id: number
  name: string
  photo_count: number
  face_count: number
  cover_face_id: number
  hidden: boolean
}

export interface PhotoDetails extends Photo {
  folder: string
  camera: string
  file_size: number
  people: { person_id: number; name: string; face_id: number }[]
  faces: Face[]
}

export interface Stats {
  ready: boolean
  total_images: number
  total_people: number
  named_people?: number
  total_faces: number
  unassigned_faces?: number
  images_with_location?: number
  images_with_faces?: number
  images_without_date?: number
  earliest_date?: string | null
  latest_date?: string | null
  embed_model?: string | null
  embed_dim?: number | null
  face_model?: string | null
}

export interface Job {
  id: string
  kind: string
  status: 'pending' | 'running' | 'done' | 'failed' | 'cancelled'
  phase: string
  current: number
  total: number
  percent: number
  elapsed: number
  detail: Record<string, unknown>
  result: Record<string, unknown> | null
  error: string | null
}

export interface DuplicateGroup {
  kind: 'identical' | 'similar'
  image_ids: number[]
}

export const UNASSIGNED = -1

// ---------------------------------------------------------------------------
// Client
// ---------------------------------------------------------------------------

const api = {
  // -- URLs (used directly in <img src>) -----------------------------------
  imageUrl: (imageId: number, download = false) =>
    `${API_BASE}/images/${imageId}${download ? '?download=true' : ''}`,

  thumbnailUrl: (imageId: number, size: ThumbnailSize = 'grid') =>
    `${API_BASE}/images/${imageId}/thumbnail?size=${size}`,

  faceCropUrl: (faceId: number) => `${API_BASE}/faces/${faceId}/crop`,

  // -- search ---------------------------------------------------------------
  search: (params: SearchParams) =>
    request<SearchResults>('/search', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  searchByImage: (file: File, perPage = 60) => {
    const body = new FormData()
    body.append('file', file)
    body.append('per_page', String(perPage))
    return request<SearchResults>('/search/by-image', { method: 'POST', body })
  },

  timeline: () => request<{ months: { month: string; count: number }[] }>('/timeline'),
  folders: () => request<{ folders: { folder: string; count: number }[] }>('/folders'),

  // -- images ---------------------------------------------------------------
  photoDetails: (imageId: number) => request<PhotoDetails>(`/images/${imageId}/details`),
  similar: (imageId: number, limit = 24) =>
    request<{ results: Photo[] }>(`/images/${imageId}/similar?limit=${limit}`),

  // -- people ---------------------------------------------------------------
  people: (opts: { minPhotos?: number; includeHidden?: boolean; namedOnly?: boolean } = {}) => {
    const q = new URLSearchParams()
    if (opts.minPhotos !== undefined) q.set('min_photos', String(opts.minPhotos))
    if (opts.includeHidden) q.set('include_hidden', 'true')
    if (opts.namedOnly) q.set('named_only', 'true')
    return request<Person[]>(`/people?${q.toString()}`)
  },
  person: (personId: number) => request<Person>(`/people/${personId}`),
  renamePerson: (personId: number, name: string) =>
    request<Person>(`/people/${personId}`, { method: 'PATCH', body: JSON.stringify({ name }) }),
  hidePerson: (personId: number, hidden: boolean) =>
    request<Person>(`/people/${personId}/hidden`, {
      method: 'POST',
      body: JSON.stringify({ hidden }),
    }),
  mergePeople: (sourceId: number, targetId: number) =>
    request<Person>('/people/merge', {
      method: 'POST',
      body: JSON.stringify({ source_id: sourceId, target_id: targetId }),
    }),
  deletePerson: (personId: number) =>
    request<{ deleted: number; affected_images: number }>(`/people/${personId}`, {
      method: 'DELETE',
    }),
  suggestions: (personId: number, limit = 60) =>
    request<{ suggestions: Face[] }>(`/people/${personId}/suggestions?limit=${limit}`),

  // -- faces ----------------------------------------------------------------
  unassignedFaces: (limit = 120, minQuality = 0.3) =>
    request<{ faces: Face[] }>(`/faces/unassigned?limit=${limit}&min_quality=${minQuality}`),
  searchFaces: (body: { face_id?: number; person_id?: number; limit?: number; min_similarity?: number }) =>
    request<{ faces: Face[] }>('/faces/search', { method: 'POST', body: JSON.stringify(body) }),
  searchFacesByUpload: (file: File, limit = 60) => {
    const body = new FormData()
    body.append('file', file)
    return request<{ faces: Face[] }>(`/faces/search/by-upload?limit=${limit}`, {
      method: 'POST',
      body,
    })
  },
  assignFaces: (faceIds: number[], personId?: number, name?: string) =>
    request<{ updated: number; person_id: number }>('/faces/assign', {
      method: 'POST',
      body: JSON.stringify({ face_ids: faceIds, person_id: personId ?? null, name: name ?? null }),
    }),
  detachFaces: (faceIds: number[]) =>
    request<{ updated: number }>('/faces/detach', {
      method: 'POST',
      body: JSON.stringify({ face_ids: faceIds }),
    }),

  // -- library --------------------------------------------------------------
  stats: () => request<Stats>('/stats'),
  health: () => request<{ status: string; ready: boolean; db_uri: string }>('/health'),

  startIndex: (folder: string, opts: { rebuild?: boolean; pruneMissing?: boolean } = {}) =>
    request<Job>('/admin/index', {
      method: 'POST',
      body: JSON.stringify({
        folder,
        rebuild: opts.rebuild ?? false,
        prune_missing: opts.pruneMissing ?? false,
      }),
    }),
  startRecluster: (threshold?: number) =>
    request<Job>('/admin/recluster', {
      method: 'POST',
      body: JSON.stringify({ threshold: threshold ?? null }),
    }),
  startCompact: () => request<Job>('/admin/compact', { method: 'POST' }),
  jobs: () => request<Job[]>('/admin/jobs'),
  job: (jobId: string) => request<Job>(`/admin/jobs/${jobId}`),
  cancelJob: (jobId: string) => request<{ cancelled: string }>(`/admin/jobs/${jobId}`, { method: 'DELETE' }),
  duplicates: () => request<{ groups: DuplicateGroup[] }>('/admin/duplicates'),
}

export default api
