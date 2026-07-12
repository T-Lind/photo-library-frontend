'use client'

import {useState, useEffect} from 'react'
import {Input} from "@/components/ui/input"
import {Button} from "@/components/ui/button"
import {Card, CardContent} from "@/components/ui/card"
import {Avatar, AvatarFallback, AvatarImage} from "@/components/ui/avatar"
import {DateRangePicker} from "@/components/date-range-picker"
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from "@/components/ui/select"
import {Check, Loader2, X} from "lucide-react"
import {cn} from "@/lib/utils"
import api, {SearchParams, Person, Image, SearchResults, LibraryStats, formatImageDate, personDisplayName} from '@/lib/api'
import FullImageView from '@/components/full-image-view'
import {DateRange} from "react-day-picker"
import {Switch} from "@/components/ui/switch"
import {Label} from "@/components/ui/label"
import {useRouter} from 'next/navigation'
import {toast} from "@/hooks/use-toast"

export default function PhotoManagementSystem() {
    const [searchParams, setSearchParams] = useState<SearchParams>({
        query: '',
        page: 1,
        per_page: 20
    })
    const [dateRange, setDateRange] = useState<DateRange | undefined>()
    const [people, setPeople] = useState<Person[]>([])
    const [selectedPeople, setSelectedPeople] = useState<Person[]>([])
    const [searchResults, setSearchResults] = useState<SearchResults | null>(null)
    const [selectedImage, setSelectedImage] = useState<Image | null>(null)
    const [sortByDate, setSortByDate] = useState(false)
    const [isSearching, setIsSearching] = useState(false)
    const [stats, setStats] = useState<LibraryStats | null>(null)
    const router = useRouter()

    useEffect(() => {
        api.getPeople().then(setPeople).catch(() => {
            toast({
                title: "Backend unreachable",
                description: "Could not load people. Is the API server running?",
                variant: "destructive",
            })
        })
        api.getStats().then(setStats).catch(() => setStats(null))
    }, [])

    const handleSearch = async (page = 1) => {
        setIsSearching(true)
        try {
            const results = await api.search({
                ...searchParams,
                start_date: dateRange?.from?.toISOString(),
                end_date: dateRange?.to?.toISOString(),
                people_ids: selectedPeople.map(p => p.people_id),
                page,
                per_page: 20
            })
            setSearchResults(results)
        } catch (error) {
            console.error(error)
            toast({
                title: "Search failed",
                description: "Could not fetch results. Is the API server running?",
                variant: "destructive",
            })
        } finally {
            setIsSearching(false)
        }
    }

    const handlePageChange = (newPage: number) => {
        setSearchParams(prev => ({...prev, page: newPage}))
        handleSearch(newPage)
    }

    const handlePersonSelect = (personId: string) => {
        const person = people.find(p => p.people_id.toString() === personId)
        if (person) {
            setSelectedPeople(prev =>
                prev.some(p => p.people_id === person.people_id)
                    ? prev.filter(p => p.people_id !== person.people_id)
                    : [...prev, person]
            )
        }
    }

    const sortedResults = sortByDate && searchResults
        ? {
            ...searchResults,
            results: [...searchResults.results].sort((a, b) =>
                (b.date ? new Date(b.date).getTime() : 0) - (a.date ? new Date(a.date).getTime() : 0))
        }
        : searchResults

    const totalPages = sortedResults ? Math.max(1, Math.ceil(sortedResults.total / sortedResults.per_page)) : 1

    return (
        <div className="min-h-screen bg-orange-50 font-sans">
            <div className="container mx-auto p-8">
                <h1 className="text-4xl font-bold mb-2 text-orange-800">Photo Management System</h1>
                {stats && (
                    <p className="text-sm text-orange-700 mb-6">
                        {stats.total_images.toLocaleString()} photos · {stats.total_people.toLocaleString()} people
                        {stats.earliest_date && stats.latest_date && (
                            <> · {new Date(stats.earliest_date).getFullYear()}–{new Date(stats.latest_date).getFullYear()}</>
                        )}
                    </p>
                )}
                <Button onClick={() => router.push('/people-management')} className="mb-4">Manage People</Button>

                {/* Search Section */}
                <div className="space-y-4">
                    <Input
                        placeholder="Search photos... (e.g. 'sunset at the beach')"
                        value={searchParams.query}
                        onChange={(e) => setSearchParams(prev => ({...prev, query: e.target.value}))}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSearch()
                        }}
                        className="bg-white"
                    />
                    <div className="flex space-x-4">
                        <DateRangePicker dateRange={dateRange} setDateRange={setDateRange} className="w-[300px]"/>
                        <Select onValueChange={handlePersonSelect}>
                            <SelectTrigger className="w-[300px]">
                                <SelectValue placeholder="Select people..."/>
                            </SelectTrigger>
                            <SelectContent>
                                {people.map((person) => (
                                    <SelectItem key={person.people_id} value={person.people_id.toString()}>
                                        <div className="flex items-center">
                                            <Avatar className="h-12 w-12 mr-3">
                                                <AvatarImage src={api.getPersonFaceUrl(person.people_id)}
                                                             alt={personDisplayName(person)}/>
                                                <AvatarFallback>{(person.name && person.name.charAt(0)) || person.people_id}</AvatarFallback>
                                            </Avatar>
                                            <span
                                                className="flex-grow">{personDisplayName(person)}</span>
                                            <Check
                                                className={cn(
                                                    "ml-auto h-4 w-4",
                                                    selectedPeople.some(p => p.people_id === person.people_id) ? "opacity-100" : "opacity-0"
                                                )}
                                            />
                                        </div>
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <Button onClick={() => handleSearch()} disabled={isSearching}
                                className="bg-orange-600 hover:bg-orange-700 text-white">
                            {isSearching && <Loader2 className="mr-2 h-4 w-4 animate-spin"/>}
                            Search
                        </Button>
                    </div>
                    {selectedPeople.length > 0 && (
                        <div className="flex flex-wrap gap-2 mt-2">
                            {selectedPeople.map(person => (
                                <div key={person.people_id}
                                     className="flex items-center bg-orange-200 rounded-full px-3 py-1">
                                    <Avatar className="h-8 w-8 mr-2">
                                        <AvatarImage src={api.getPersonFaceUrl(person.people_id)}
                                                     alt={personDisplayName(person)}/>
                                        <AvatarFallback>{(person.name && person.name.charAt(0)) || person.people_id}</AvatarFallback>
                                    </Avatar>
                                    <span>{personDisplayName(person)}</span>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="ml-2 h-5 w-5 p-0"
                                        onClick={() => handlePersonSelect(person.people_id.toString())}
                                    >
                                        <X className="h-3 w-3"/>
                                    </Button>
                                </div>
                            ))}
                        </div>
                    )}
                    <div className="flex items-center space-x-2">
                        <Switch id="sort-by-date" checked={sortByDate} onCheckedChange={setSortByDate}/>
                        <Label htmlFor="sort-by-date">Sort this page by date (newest first)</Label>
                    </div>
                </div>

                {sortedResults && (
                    <div className="mt-8">
                        <h2 className="text-2xl font-semibold mb-4 text-orange-800">
                            Search Results
                            <span className="ml-3 text-base font-normal text-orange-600">
                                {sortedResults.total.toLocaleString()} match{sortedResults.total === 1 ? '' : 'es'}
                            </span>
                        </h2>
                        {sortedResults.results.length === 0 ? (
                            <p className="text-gray-600">No photos found. Try a different query or fewer filters.</p>
                        ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                                {sortedResults.results.map((image: Image) => (
                                    <Card key={image.image_id} className="overflow-hidden cursor-pointer"
                                          onClick={() => setSelectedImage(image)}>
                                        <CardContent className="p-0">
                                            <img
                                                src={api.getThumbnailUrl(image.image_id)}
                                                alt={`Photo from ${formatImageDate(image.date)}`}
                                                loading="lazy"
                                                decoding="async"
                                                className="w-full h-48 object-cover"
                                            />
                                            <div className="p-4">
                                                <p className="text-sm text-gray-500">{formatImageDate(image.date)}</p>
                                                <p className="text-sm text-gray-500">{image.location}</p>
                                                <div className="flex mt-2 space-x-1">
                                                    {image.people_ids.map((peopleId) => {
                                                        const person = people.find(p => p.people_id === peopleId)
                                                        return person ? (
                                                            <Avatar key={peopleId} className="h-10 w-10">
                                                                <AvatarImage src={api.getPersonFaceUrl(peopleId)}
                                                                             alt={personDisplayName(person)}/>
                                                                <AvatarFallback>{(person.name && person.name.charAt(0)) || peopleId}</AvatarFallback>
                                                            </Avatar>
                                                        ) : null
                                                    })}
                                                </div>
                                            </div>
                                        </CardContent>
                                    </Card>
                                ))}
                            </div>
                        )}
                        <div className="mt-4 flex justify-center space-x-2">
                            <Button
                                onClick={() => handlePageChange(sortedResults.page - 1)}
                                disabled={sortedResults.page === 1 || isSearching}
                            >
                                Previous
                            </Button>
                            <span className="py-2">Page {sortedResults.page} of {totalPages}</span>
                            <Button
                                onClick={() => handlePageChange(sortedResults.page + 1)}
                                disabled={sortedResults.page * sortedResults.per_page >= sortedResults.total || isSearching}
                            >
                                Next
                            </Button>
                        </div>
                    </div>
                )}
            </div>
            {selectedImage && (
                <FullImageView
                    image={selectedImage}
                    onClose={() => setSelectedImage(null)}
                    onNavigate={setSelectedImage}
                    showDate={true}
                />
            )}
        </div>
    )
}
