'use client'

import { useQuery } from '@tanstack/react-query'
import { Check, Users } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import api, { type Person } from '@/lib/api'
import { cn, formatCount, personLabel } from '@/lib/utils'

export function PeoplePicker({
  selected,
  onChange,
}: {
  selected: number[]
  onChange: (ids: number[]) => void
}) {
  const [open, setOpen] = useState(false)
  const { data: people = [] } = useQuery({
    queryKey: ['people', { minPhotos: 1 }],
    queryFn: () => api.people({ minPhotos: 1 }),
  })

  const toggle = (id: number) =>
    onChange(selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id])

  const chosen = people.filter((p) => selected.includes(p.person_id))

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" className="justify-start gap-2">
          <Users className="h-4 w-4" />
          {chosen.length === 0
            ? 'Anyone'
            : chosen.length <= 2
              ? chosen.map(personLabel).join(', ')
              : `${chosen.length} people`}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0" align="start">
        <Command>
          <CommandInput placeholder="Find a person…" />
          <CommandList>
            <CommandEmpty>No one matches.</CommandEmpty>
            <CommandGroup>
              {people.map((person: Person) => (
                <CommandItem
                  key={person.person_id}
                  value={`${personLabel(person)} ${person.person_id}`}
                  onSelect={() => toggle(person.person_id)}
                  className="gap-2"
                >
                  {person.cover_face_id >= 0 ? (
                    <img
                      src={api.faceCropUrl(person.cover_face_id)}
                      alt=""
                      loading="lazy"
                      className="h-8 w-8 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <span className="h-8 w-8 shrink-0 rounded-full bg-muted" />
                  )}
                  <span className="flex-1 truncate">{personLabel(person)}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {person.photo_count}
                  </span>
                  <Check
                    className={cn(
                      'h-4 w-4 shrink-0',
                      selected.includes(person.person_id) ? 'opacity-100' : 'opacity-0',
                    )}
                  />
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
        {selected.length > 0 && (
          <div className="flex items-center justify-between border-t p-2 text-xs text-muted-foreground">
            <span>{formatCount(selected.length, 'person', 'people')} selected</span>
            <Button variant="ghost" size="sm" onClick={() => onChange([])}>
              Clear
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}
