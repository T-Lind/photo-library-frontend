import axios from 'axios';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000/api/v1';

export interface SearchParams {
    query?: string;
    start_date?: string;
    end_date?: string;
    people_ids?: number[];
    page?: number;
    per_page?: number;
}

export interface Person {
    people_id: number;
    name: string;
    photo_count: number;
    face_image_url: string;
}

export interface Image {
    image_id: number;
    date: string | null;
    location: string;
    people_ids: number[];
    thumbnail_url: string;
}

export interface ImagePerson {
    people_id: number;
    name: string;
    face_image_url: string;
}

export interface ImageDetails extends Image {
    image_url: string;
    similar_url: string;
    filename: string;
    people: ImagePerson[];
}

export interface LibraryStats {
    total_images: number;
    total_people: number;
    images_with_location: number;
    earliest_date: string | null;
    latest_date: string | null;
}

export interface SearchResults {
    total: number;
    page: number;
    per_page: number;
    results: Image[];
}

const api = {
    search: async (params: SearchParams): Promise<SearchResults> => {
        const response = await axios.post(`${API_BASE_URL}/search`, params);
        return response.data;
    },

    getStats: async (): Promise<LibraryStats> => {
        const response = await axios.get(`${API_BASE_URL}/stats`);
        return response.data;
    },

    getImageUrl: (imageId: number): string => {
        return `${API_BASE_URL}/images/${imageId}`;
    },

    getThumbnailUrl: (imageId: number, size: 'small' | 'medium' | 'large' = 'medium'): string => {
        return `${API_BASE_URL}/images/${imageId}/thumbnail?size=${size}`;
    },

    getImageDetails: async (imageId: number): Promise<ImageDetails> => {
        const response = await axios.get(`${API_BASE_URL}/images/${imageId}/details`);
        return response.data;
    },

    getSimilarImages: async (imageId: number, limit = 8): Promise<Image[]> => {
        const response = await axios.get(`${API_BASE_URL}/images/${imageId}/similar`, {params: {limit}});
        return response.data.results;
    },

    getPeople: async (): Promise<Person[]> => {
        const response = await axios.get(`${API_BASE_URL}/people`);
        return response.data;
    },

    getPerson: async (peopleId: number): Promise<Person> => {
        const response = await axios.get(`${API_BASE_URL}/people/${peopleId}`);
        return response.data;
    },

    updatePerson: async (peopleId: number, name: string): Promise<Person> => {
        const response = await axios.patch(`${API_BASE_URL}/people/${peopleId}`, {name});
        return response.data;
    },

    getPersonFaceUrl: (peopleId: number): string => {
        return `${API_BASE_URL}/people/${peopleId}/face`;
    },

    mergePeople: async (sourceId: number, targetId: number): Promise<Person> => {
        const response = await axios.post(`${API_BASE_URL}/people/merge`, {source_id: sourceId, target_id: targetId});
        return response.data;
    },

    deletePerson: async (personId: number, permanent = false): Promise<void> => {
        await axios.delete(`${API_BASE_URL}/people/${personId}`, {params: {permanent}});
    },
};

export default api;

/** Human-friendly date, tolerating the API's null dates. */
export function formatImageDate(date: string | null): string {
    if (!date) return 'Unknown date';
    const parsed = new Date(date);
    return isNaN(parsed.getTime()) ? 'Unknown date' : parsed.toLocaleDateString();
}

/** Display name for a person, falling back to their id. */
export function personDisplayName(person: { people_id: number; name: string } | undefined, peopleId?: number): string {
    if (person?.name) return person.name;
    const id = person?.people_id ?? peopleId;
    return `Person ${id}`;
}
