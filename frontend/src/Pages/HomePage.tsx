import React, {useState, useMemo, useEffect, useRef} from 'react';
import type { Language, Listing, PriceRange, SearchFilters } from '../types';
import {translations} from '../translations';
import { PropertyMap, type MapMarker, type MapCameraProps } from '../Components/home/PropertyMap';
import { HomeSearchPanel } from '../Components/home/HomeSearchPanel';
import { FeaturedListing } from '../Components/home/FeaturedListings';
import { PropertyDetailsDrawer } from '../Components/home/PropertyDetailsDrawer';

import { fetchListings } from '../api/listings';
import { RoommateChoice } from '../Components/roommates/RoommateChoice';
import { RoommateDetailsModal } from '../Components/roommates/RoommateDetailsModal';
import { RoommateResults } from '../Components/roommates/RoommateResults';
import { PostRoomWizard } from '../Components/roommates/PostRoomWizard';
import { useRoommateSearch } from '../hooks/useRoommateSearch';
import type { Roommate } from '../types/roommate';
import { cameraForCity, roomsToMarkers } from '../utils/roommateMap';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Building2, Handshake, MapPinned, MessageCircleMore } from 'lucide-react';
import { filtersFromParams, filtersToParams, PRICE_LIMITS } from '../utils/searchFilters';
import { CITIES, findCity, type City } from '../data/cities';
import { chatPathFor } from '../services/interestService';

interface HomePageProps {
    lang: Language;
    isLoggedIn: boolean;
    currentUserId?: number;
}

type HomeTab = 'home' | 'roommate' | 'list';

type GenderPreference = '' | 'any' | 'male' | 'female';


const DEFAULT_CAMERA : MapCameraProps = {
  center: {
    lat: 31.7917,
    lng: -7.0926,
  },
  zoom: 5.5,
  tilt: 0,
  heading: 0,

};

const cameraAt = (point: { lat: number; lng: number }): MapCameraProps => ({
  center: { lat: point.lat, lng: point.lng },
  zoom: 17.5,
  tilt: 55,
  heading: 45,
});

const detectNearestCity= (lat: number, lng: number)=>{
    let nearest = CITIES[0];
    let miniDistance = Infinity;

    CITIES.forEach((city)=>{
        const distance = Math.pow(city.lat - lat, 2) + Math.pow(city.lng - lng, 2);
        if (distance < miniDistance){
            miniDistance = distance;
            nearest = city;
        }
    });
    return nearest;
};

export const HomePage: React.FC<HomePageProps> = ({
    lang,
    isLoggedIn,
    currentUserId
}) => {
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const initialFilters = filtersFromParams(searchParams);

    const currentLang = translations[lang].homePage;
    const tickerMessages = [
      { icon: MapPinned, color: 'text-rose-500', text: currentLang.ticker1 },
      { icon: Building2, color: 'text-sky-500', text: currentLang.ticker2 },
      { icon: Handshake, color: 'text-emerald-500', text: currentLang.ticker3 },
      { icon: MessageCircleMore, color: 'text-violet-500', text: currentLang.ticker4 },
    ];
    const isRTL = lang === 'ar';

    const activeTab: HomeTab = searchParams.get('tab') === 'roommate' ? 'roommate' : 'home';
    const isJoiningRoom = activeTab === 'roommate' && searchParams.get('view') === 'join';
    const [isPostingRoom, setIsPostingRoom] = useState(false);
    const [activeRoom, setActiveRoom] = useState<Roommate | null>(null);
    const [searchQuery, setSearchQuery] = useState(initialFilters.city);
    const [propertyType, setPropertyType] = useState<SearchFilters['type']>(initialFilters.type);
    const [priceRange, setPriceRange] = useState<PriceRange>(initialFilters.priceRange);
    const [roommateLocation, setRoommateLocation] = useState('');
    const [budget, setBudget] = useState('');
    const [roommateGender, setRoommateGender] = useState<GenderPreference>('');

    const [activeDetailItem, setActiveDetailItem] = useState<Listing | null>(null);

    const [userCity, setUserCity] = useState<City | null>(null);

    const showRooms = activeTab === 'roommate' && isJoiningRoom;
    const roomCity = findCity(roommateLocation);
    const { rooms, isLoading: isLoadingRooms, hasError: hasRoomsError, reload: reloadRooms } = useRoommateSearch({
      enabled: showRooms,
      city: roomCity ? roomCity.en : roommateLocation,
      budget,
      gender: roommateGender,
    });

    const searchCity = findCity(searchQuery);
    const searchCityName = searchCity?.en ?? searchQuery.trim();

    const [cameraProps, setCameraProps] = useState<MapCameraProps>(() =>
        searchCity ? cameraAt(searchCity) : DEFAULT_CAMERA
    );

    const googleMapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;

    const hasDetectedLocation = useRef(false);

const [listings, setListings] = useState<Listing[]>([]);

useEffect(() => {
  const controller = new AbortController();

  const timeoutId = setTimeout(async () => {
    try {
      const {data} = await fetchListings(
        { city: searchCityName, type: propertyType, ...PRICE_LIMITS[priceRange], limit:50 },
        controller.signal,
      );
      setListings(data);
    } catch {}
  }, 300);

  return () => {
    clearTimeout(timeoutId);
    controller.abort();
  };
}, [searchCityName, propertyType, priceRange]);

  const mapMarkers = useMemo<MapMarker[]>(()=>{
      return (listings || []).map((item) => ({
        id: `listing-${item.id}`,
        lat: item.lat,
        lng: item.lng,
        price: item.price,
      }));
  }, [listings]);

  useEffect(()=>{

    if (hasDetectedLocation.current || initialFilters.city || !navigator.geolocation) {
      return;
    }
    hasDetectedLocation.current = true;

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const userLat = position.coords.latitude;
        const userLng = position.coords.longitude;

        const nearestCity = detectNearestCity(userLat, userLng);
        setUserCity(nearestCity);
        setSearchQuery(nearestCity[lang]);
        if (activeTab !== 'roommate') {
          setCameraProps(cameraAt({ lat: userLat, lng: userLng }));
        }
      },
      () => {setSearchQuery('')},
      {enableHighAccuracy: true,}
    );
  }, []);

  const handleSearchChange = (value: string) =>{
    setSearchQuery(value);

    const targetCity = findCity(value);
    setCameraProps(targetCity ? cameraAt(targetCity) : DEFAULT_CAMERA);
  };

  const roomSearchCamera = useMemo(() => {
    if (roommateLocation.trim() === '') {
      return userCity ? cameraForCity(userCity) : DEFAULT_CAMERA;
    }
    return roomCity ? cameraForCity(roomCity) : null;
  }, [roommateLocation, roomCity, userCity]);

  useEffect(() => {
    if (showRooms && roomSearchCamera) {
      setCameraProps(roomSearchCamera);
    }
  }, [showRooms, roomSearchCamera]);

  const openTab = (tab: 'home' | 'roommate', joining: boolean) => {
    setSearchParams((params) => {
      const next = new URLSearchParams(params);

      if (tab === 'roommate') {
        next.set('tab', 'roommate');
      } else {
        next.delete('tab');
      }

      if (joining) {
        next.set('view', 'join');
      } else {
        next.delete('view');
      }

      return next;
    });
  };

  const handleJoinRoom = () => {
    openTab('roommate', true);
  };

  const handlePostRoom = () => {
    if (isLoggedIn) {
      setIsPostingRoom(true);
    } else {
      navigate('/signin');
    }
  };

  const handleRoomPosted = () => {
    setIsPostingRoom(false);
    openTab('roommate', true);
    reloadRooms();
  };

  // The roommate modal sends the request itself; this runs once the poster accepted it.
  const handleRoomContact = (conversationId?: number, listingId?: number) => {
    setActiveRoom(null);
    navigate(chatPathFor(conversationId, listingId));
  };

  const handleRoomMarkerClick = (marker: MapMarker) => {
    const room = rooms.find((item) => `roommate-${item.id}` === marker.id);
    if (room) {
      setActiveRoom(room);
    }
  };

  const handleTabChange = (tab: HomeTab) => {
    if (tab === 'list') {
      navigate(isLoggedIn ? '/listings/new' : '/signin');
    } else if (tab !== activeTab) {
      openTab(tab, false);
    }
  };

  const isHomeSearchEmpty =
    activeTab === 'home' && !searchQuery.trim() && !propertyType && !priceRange;

  const handleSearchClick = () => {
    if (isHomeSearchEmpty) return;

    if (activeTab === 'roommate') {
      if (roomSearchCamera) {
        setCameraProps(roomSearchCamera);
      }
      return;
    }

    const homeFilters: SearchFilters = {
      city: searchCity ? searchCity[lang] : searchQuery.trim(),
      type: propertyType,
      priceRange,
    };

    const search = filtersToParams(homeFilters).toString();

    navigate({ pathname: '/', search }, { replace: true });
    navigate({ pathname: '/listings', search });
  };

// Listings on the home tab; roommates once the user searches for them.
const visibleMarkers = activeTab === 'roommate'
    ? (showRooms ? roomsToMarkers(rooms) : [])
    : mapMarkers;


  const handleMarkerClick = (marker: MapMarker) => {
    const listing = listings.find((item) => `listing-${item.id}` === marker.id);
    if (!listing){
      return;
    }

    setActiveDetailItem(listing)
  };

	// The drawer closes itself before calling this
	const handleContactListing = (conversationId?: number, listingId?: number) => {
		navigate(chatPathFor(conversationId, listingId));
	};

    return(
      <div dir={isRTL ? 'rtl' : 'ltr'} className='min-h-screen font-sans bg-(--color-background) relative'>

        <div dir='ltr' className='overflow-hidden whitespace-nowrap bg-(--color-accent) text-white py-2.5'>
            <div className={`animate-ticker items-center ${isRTL ? '' : 'ticker-to-right'}`}>
                {[0, 1, 2, 3].map((copy) => (
                  <div key={copy} aria-hidden={copy > 0} className='flex items-center gap-12 px-6'>
                    {tickerMessages.map(({ icon: Icon, color, text }) => (
                      <span key={text} dir={isRTL ? 'rtl' : 'ltr'} className='flex items-center gap-2 text-xs md:text-sm font-black tracking-wider'>
                        <span className='flex w-6 h-6 items-center justify-center rounded-full bg-white shadow-sm'>
                          <Icon className={`w-3.5 h-3.5 ${color}`} strokeWidth={2.5} />
                        </span>
                        {text}
                      </span>
                    ))}
                  </div>
                ))}
            </div>
        </div>

      <main className='flex flex-col w-full px-4 md:px-8 pb-8 pt-6 md:pt-8 mx-auto'>

        <section className='text-center pb-4 px-2 max-w-2xl mx-auto'>
          <h1 className='text-lg md:text-xl font-black text-gray-900 tracking-tight'>
            {currentLang.titleMain}{' '}
            <span className='text-(--color-accent)'>
              {currentLang.titleAccent}
            </span>
          </h1>
          <p className='text-xs text-gray-500 font-medium mt-1.5'>
            {currentLang.subtitle}
          </p>
        </section>

        <HomeSearchPanel
          lang={lang}
          activeTab={activeTab}
          onTabChange={handleTabChange}

          searchQuery={searchQuery}
          onSearchQueryChange={
            handleSearchChange
          }

          propertyType={propertyType}
          onPropertyTypeChange={
            setPropertyType
          }

          priceRange={priceRange}
          onPriceRangeChange={
            setPriceRange
          }

          roommateLocation={
            roommateLocation
          }
          onRoommateLocationChange={
            setRoommateLocation
          }

          budget={budget}
          onBudgetChange={setBudget}

          roommateGender={
            roommateGender
          }
          onRoommateGenderChange={
            setRoommateGender
          }

          onSearch={
            handleSearchClick
          }
          searchDisabled={isHomeSearchEmpty}

          showRoommateSearch={isJoiningRoom}
          roommateChoice={
            <RoommateChoice
              lang={lang}
              isJoining={isJoiningRoom}
              onJoin={handleJoinRoom}
              onPost={handlePostRoom}
            />
          }

          labels={currentLang}
        />

        <PropertyMap
          markers={visibleMarkers}
          cameraProps={cameraProps}
          apiKey={googleMapsApiKey}
          onCameraChanged= {setCameraProps}
          onMarkerClick={
            showRooms ? handleRoomMarkerClick : handleMarkerClick
          }
          currencyLabel={currentLang.currency}
          unavailableLabel={currentLang.mapUnavailable}
        />

      {showRooms && (
        <RoommateResults lang={lang} rooms={rooms} isLoading={isLoadingRooms} hasError={hasRoomsError} onSelect={setActiveRoom} />
      )}

      {activeTab !== 'roommate' && (
      <FeaturedListing
        listings={listings}
        lang={lang}
        featuredLabel={currentLang.featured}
        availableLabel={currentLang.available}
        detailsLabel={currentLang.detailsTitle}
        onSelect={setActiveDetailItem}
        currentUserId={currentUserId}
      />
      )}

      <RoommateDetailsModal
        lang={lang}
        room={activeRoom}
        currentUserId={currentUserId}
        onClose={() => setActiveRoom(null)}
        onContact={handleRoomContact}
      />

      {isPostingRoom && (
        <PostRoomWizard
          lang={lang}
          onClose={() => setIsPostingRoom(false)}
          onPosted={handleRoomPosted}
        />
      )}

      <PropertyDetailsDrawer
        key={activeDetailItem?.id ?? 'closed'}
        item={activeDetailItem}
        lang={lang}
        title={currentLang.detailsTitle}
        contactLabel={currentLang.contactBtn}
        locationLabel={currentLang.location}
        ownerLabel={currentLang.owner}
        currentUserId={currentUserId}
        yourListingLabel={currentLang.yourListing}
        priceLabel={currentLang.price}
        perMonthLabel={currentLang.perMonth}
        descriptionLabel={currentLang.descriptionLabel}
        closeLabel={currentLang.close}

        onClose={() => setActiveDetailItem(null)}
        onContact={handleContactListing}
        onDeleted={(id) => setListings((prev) => prev.filter((listing) => listing.id !== id))}
      />

      </main>
      </div>
    );

};
