import type { MapCameraProps, MapMarker } from '../Components/home/PropertyMap';
import type { Roommate } from '../types/roommate';

export function roomsToMarkers(rooms: Roommate[]): MapMarker[] {
  return rooms.map((room) => ({
    id: `roommate-${room.id}`,
    lat: room.listing.lat,
    lng: room.listing.lng,
    price: room.monthlyShare,
  }));
}

export function cameraForCity(city: { lat: number; lng: number }): MapCameraProps {
  return {
    center: { lat: city.lat, lng: city.lng },
    zoom: 12.5,
    tilt: 45,
    heading: 0,
  };
}
