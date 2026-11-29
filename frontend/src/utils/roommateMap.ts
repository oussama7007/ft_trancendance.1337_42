import type { MapCameraProps, MapMarker } from '../Components/home/PropertyMap';
import type { Roommate } from '../types/roommate';

export function roomsToMarkers(rooms: Roommate[]): MapMarker[] {
  return rooms.map((room) => ({
    id: `roommate-${room.id}`,
    lat: room.listing.lat,
    lng: room.listing.lng,
    price: room.monthlyShare,
    category: 'roommate',
  }));
}

export function cameraForRooms(rooms: Roommate[]): MapCameraProps {
  const totalLat = rooms.reduce((sum, room) => sum + room.listing.lat, 0);
  const totalLng = rooms.reduce((sum, room) => sum + room.listing.lng, 0);

  return {
    center: { lat: totalLat / rooms.length, lng: totalLng / rooms.length },
    zoom: rooms.length === 1 ? 15 : 12.5,
    tilt: 45,
    heading: 0,
  };
}
