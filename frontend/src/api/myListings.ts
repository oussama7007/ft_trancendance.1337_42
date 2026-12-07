import type { Listing } from '../types';
import { ApiError } from './apiError';
import { API_URL } from '../config';

export interface NewListing {
  title: string;
  description: string;
  type: string;
  cityAr: string;
  cityFr: string;
  cityEn: string;
  district: string;
  price: number;
  bedrooms: number;
  hasWifi: boolean;
  images: string[];
  video?: string;
  lat: number;
  lng: number;
}

export interface MyListing extends Listing {
  hasRoom: boolean;
}

export async function fetchMyListings(): Promise<MyListing[]> {
  const response = await fetch(`${API_URL}/listings/mine`, { credentials: 'include' });

  if (!response.ok) {
    throw new ApiError(response.status);
  }

  return response.json();
}

export async function uploadFile(file: File): Promise<string> {
  const body = new FormData();
  body.append('files', file);

  const response = await fetch(`${API_URL}/listings/upload`, {
    method: 'POST',
    credentials: 'include',
    body,
  });

  if (!response.ok) {
    throw new ApiError(response.status);
  }

  const urls: string[] = await response.json();
  return urls[0];
}

export async function deleteListing(listingId: number): Promise<void> {
  const response = await fetch(`${API_URL}/listings/${listingId}`, {
    method: 'DELETE',
    credentials: 'include',
  });

  if (!response.ok) {
    throw new ApiError(response.status);
  }
}

export async function createListing(listing: NewListing): Promise<Listing> {
  const response = await fetch(`${API_URL}/listings`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(listing),
  });

  if (!response.ok) {
    throw new ApiError(response.status);
  }

  return response.json();
}
