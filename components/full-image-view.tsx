'use client'

import {useEffect, useState} from 'react'
import {Button} from "@/components/ui/button"
import {Avatar, AvatarFallback, AvatarImage} from "@/components/ui/avatar"
import {Download, X} from "lucide-react"
import api, {Image, ImageDetails, formatImageDate, personDisplayName} from '@/lib/api'

interface FullImageViewProps {
    image: Image
    onClose: () => void
    /** Called when the user clicks a similar photo, to switch the view to it. */
    onNavigate?: (image: Image) => void
    showDate: boolean
}

export default function FullImageView({image, onClose, onNavigate, showDate}: FullImageViewProps) {
    const [details, setDetails] = useState<ImageDetails | null>(null)
    const [similar, setSimilar] = useState<Image[]>([])

    useEffect(() => {
        setDetails(null)
        setSimilar([])
        api.getImageDetails(image.image_id).then(setDetails).catch(() => setDetails(null))
        api.getSimilarImages(image.image_id, 8).then(setSimilar).catch(() => setSimilar([]))
    }, [image.image_id])

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose()
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [onClose])

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50"
             onClick={onClose}>
            <div className="bg-white p-4 rounded-lg max-w-4xl w-full max-h-[90vh] overflow-auto"
                 onClick={(e) => e.stopPropagation()}>
                <div className="flex justify-between items-center mb-4">
                    <h2 className="text-2xl font-semibold truncate">
                        {details?.filename || 'Full Image View'}
                    </h2>
                    <div className="flex items-center space-x-1">
                        <Button variant="ghost" size="icon" asChild>
                            <a href={api.getImageUrl(image.image_id)} download
                               title="Download original">
                                <Download className="h-5 w-5"/>
                            </a>
                        </Button>
                        <Button variant="ghost" size="icon" onClick={onClose} title="Close (Esc)">
                            <X className="h-6 w-6"/>
                        </Button>
                    </div>
                </div>
                <img
                    src={api.getImageUrl(image.image_id)}
                    alt={`Full size image from ${formatImageDate(image.date)}`}
                    className="w-full h-auto"
                />
                <div className="mt-4 space-y-2">
                    {showDate && (
                        <p className="text-sm text-gray-500">Date: {formatImageDate(image.date)}</p>
                    )}
                    {image.location && (
                        <p className="text-sm text-gray-500">Location: {image.location}</p>
                    )}
                    {details && details.people.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2">
                            {details.people.map(person => (
                                <div key={person.people_id}
                                     className="flex items-center bg-gray-100 rounded-full pl-1 pr-3 py-1">
                                    <Avatar className="h-7 w-7 mr-2">
                                        <AvatarImage src={api.getPersonFaceUrl(person.people_id)}
                                                     alt={personDisplayName(person)}/>
                                        <AvatarFallback>{(person.name && person.name.charAt(0)) || person.people_id}</AvatarFallback>
                                    </Avatar>
                                    <span className="text-sm">{personDisplayName(person)}</span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
                {similar.length > 0 && (
                    <div className="mt-6">
                        <h3 className="text-lg font-semibold mb-2">Similar photos</h3>
                        <div className="flex space-x-2 overflow-x-auto pb-2">
                            {similar.map(sim => (
                                <img
                                    key={sim.image_id}
                                    src={api.getThumbnailUrl(sim.image_id, 'small')}
                                    alt={`Similar photo from ${formatImageDate(sim.date)}`}
                                    loading="lazy"
                                    className="h-24 w-24 object-cover rounded cursor-pointer flex-shrink-0 hover:opacity-80"
                                    onClick={() => onNavigate ? onNavigate(sim) : undefined}
                                />
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </div>
    )
}
