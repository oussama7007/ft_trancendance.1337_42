import React, {useState, useMemo, useEffect, useRef} from 'react';
import type { Language, Listing, SearchFilters } from '../types';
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
import { cameraForRooms, roomsToMarkers } from '../utils/roommateMap';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { filtersFromParams, filtersToParams } from '../utils/searchFilters';
import { CITIES } from '../data/cities';

interface HomePageProps {
    lang: Language;
    onSelectListing: (item: Listing) => void;
    isLoggedIn: boolean;
    currentUserId?: number;
}

type HomeTab = 'home' | 'roommate' | 'list';

type PropertyType = '' | 'apartment' | 'house' | 'villa' | 'studio' | 'riad';

type PriceRange = '' | '0-1500' | '1500-3000' | '3000+';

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

const findCityCoords = (cityObj?: Record<Language, string>) =>{
  if (!cityObj){
    return CITIES.find((city) => city.en === 'Khouribga') || CITIES[0];
  }
    const match = CITIES.find((city)=> {
      const matchesArabic = cityObj.ar && (
            city.ar === cityObj.ar || city.ar.includes(cityObj.ar) || cityObj.ar.includes(city.ar)
        );

        const matchesLatin =
            cityObj.fr && city.fr.toLowerCase() === cityObj.fr.toLowerCase() ||
            cityObj.en && city.en.toLowerCase() === cityObj.en.toLowerCase();

        return matchesArabic || matchesLatin;
    });

    return (match
       ||
       CITIES.find((city) => city.en === 'Khouribga')
       ||
        CITIES[0]);
};

// let hasDetectedLocation = false;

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
    return nearest.fr;
};

export const HomePage: React.FC<HomePageProps> = ({
    lang,
    onSelectListing,
    isLoggedIn,
    currentUserId
}) => {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const initialFilters = filtersFromParams(searchParams);

    const currentLang = translations[lang].homePage;
    const isRTL = lang === 'ar';

    const [activeTab, setActiveTab] = useState<HomeTab>(searchParams.get('tab') === 'roommate' ? 'roommate' : 'home');
    const [isJoiningRoom, setIsJoiningRoom] = useState(false);
    const [isPostingRoom, setIsPostingRoom] = useState(false);
    const [activeRoom, setActiveRoom] = useState<Roommate | null>(null);
    const [searchQuery, setSearchQuery] = useState(initialFilters.city);
    const [propertyType, setPropertyType] = useState<PropertyType>(initialFilters.type);
    const [priceRange, setPriceRange] = useState<PriceRange>(initialFilters.priceRange);
    const [roommateLocation, setRoommateLocation] = useState('');
    const [budget, setBudget] = useState('');
    const [roommateGender, setRoommateGender] = useState<GenderPreference>('');

    const [activeDetailItem, setActiveDetailItem] = useState<Listing | null>(null);

    const showRooms = activeTab === 'roommate' && isJoiningRoom;
    const { rooms, hasError: hasRoomsError, reload: reloadRooms } = useRoommateSearch({
      enabled: showRooms,
      city: roommateLocation,
      budget,
      gender: roommateGender,
    });

    const initialQuery = searchQuery.trim().toLowerCase();
    const initialCity = initialQuery
        ? CITIES.find(
            (city) =>
                city.fr.toLowerCase().includes(initialQuery) ||
                city.en.toLowerCase().includes(initialQuery) ||
                city.ar.toLowerCase().includes(initialQuery),
        )
        : undefined;
    const [cameraProps, setCameraProps] = useState<MapCameraProps>(() =>
        initialCity
        ? {
        center: {
        lat: initialCity.lat,
        lng: initialCity.lng,
        },
        zoom: 17.5,
        tilt: 55,
        heading: 45,
        }
        : DEFAULT_CAMERA
    );

    // const [cameraProps, setCameraProps] = useState<MapCameraProps>(DEFAULT_CAMERA);

    const googleMapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;

    const hasDetectedLocation = useRef(false);

const [listings, setListings] = useState<Listing[]>([]);

useEffect(() => {
  const controller = new AbortController();

  const timeoutId = setTimeout(async () => {
    let minPrice: number | undefined;
    let maxPrice: number | undefined;

    if (priceRange === '0-1500') { maxPrice = 1500; }
    if (priceRange === '1500-3000') { minPrice = 1501; maxPrice = 3000; }
    if (priceRange === '3000+') { minPrice = 3001; }

    try {
      const {data} = await fetchListings(
        { city: searchQuery, type: propertyType, minPrice, maxPrice, limit:50 },
        controller.signal,
      );
      setListings(data);
    } catch (error) {
      if (controller.signal.aborted) return;
      console.error(error);
    }
  }, 300);

  return () => {
    clearTimeout(timeoutId);
    controller.abort();
  };
}, [searchQuery, propertyType, priceRange]);

  const mapMarkers = useMemo<MapMarker[]>(()=>{
      return (listings || []).map((item) => {

      const cityMatch = findCityCoords(item.city);
  
      const district = item.district;
      const districtEnFr = item.districtEnFr;

      return {
        id: `listing-${item.id}`,
        city:{
          ar:cityMatch.ar,
          fr:cityMatch.fr,
          en:cityMatch.en,
        },

        lat: item.lat,
        lng: item.lng,
        title: item.title,
        price: Number(item.price),
        category: 'home',
        type: item.type,
        image: item.imageUrl,
        description: {
          ar: district ? `${district} - ${cityMatch.ar}` : cityMatch.ar,
          fr: districtEnFr ? `${districtEnFr} - ${cityMatch.fr}` : cityMatch.fr,
          en: districtEnFr ? `${districtEnFr} - ${cityMatch.en}` : cityMatch.en,
        },
      };
    });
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

        const nearestFr = detectNearestCity(userLat, userLng);
        setSearchQuery(nearestFr);
        setCameraProps({
          center: {
            lat: userLat,
            lng: userLng,
          },
          zoom: 17.5,
          tilt: 55,
          heading: 30,
        });
      },
      () => {setSearchQuery('')},
      {enableHighAccuracy: true,}
    );
  }, []);

  const handleSearchChange = (value: string) =>{
    setSearchQuery(value);

    if (value.trim() === ''){
      setCameraProps(DEFAULT_CAMERA);
      return ;
    }
    const normalizedValue = value.toLowerCase();
    const foundCity = CITIES.find((city) =>
      city.ar.toLowerCase().includes(normalizedValue) ||
      city.fr.toLowerCase().includes(normalizedValue) ||
      city.en.toLowerCase().includes(normalizedValue)
    );
    if (foundCity && value.trim() !== ''){
      setCameraProps((prev) => ({
        ...prev,
        center:{
          lat: foundCity.lat,
          lng: foundCity.lng,
        },

        zoom: 17.5,
        tilt: 55,
        heading: 45,
      }));
    }
  };

  useEffect(() => {
    if (showRooms && roommateLocation.trim() !== '' && rooms.length > 0) {
      setCameraProps(cameraForRooms(rooms));
    }
  }, [showRooms, roommateLocation, rooms]);

  const handleJoinRoom = () => {
    setIsJoiningRoom(true);
    setCameraProps(DEFAULT_CAMERA);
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
    setIsJoiningRoom(true);
    reloadRooms();
  };

  const handleRoomContact = (room: Roommate) => {
    if (!isLoggedIn) {
      navigate('/signin');
      return;
    }
    setActiveRoom(null);
    setActiveDetailItem(room.listing);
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
    } else {
      setActiveTab(tab);
    }
  };

  const handlSearchClick = () => {
    if (activeTab === 'roommate') {
      if (rooms.length > 0) {
        setCameraProps(cameraForRooms(rooms));
      }
      return;
    }

    const homeFilters: SearchFilters = { city: searchQuery, type: propertyType, priceRange };

    navigate({ pathname: '/', search: filtersToParams(homeFilters).toString() }, { replace: true });
    navigate({ pathname: '/listings', search: filtersToParams(homeFilters).toString() });
  };

const filteredMarkers = mapMarkers.filter(
    (marker) => activeTab === 'list' || marker.category === activeTab,
);


  const handleMarkerClick = (marker: MapMarker) => {
    const listing = listings.find((item) => `listing-${item.id}` === marker.id);
    if (!listing){
      return;
    }

    setActiveDetailItem(listing)
  };

	const handlContactListing = (listing: Listing, conversationId?: number) => {
		onSelectListing(listing);
		setActiveDetailItem(null);
		navigate(conversationId ? `/chat?conversationId=${conversationId}` : '/chat');
	};

    return(
      <div dir={isRTL ? 'rtl' : 'ltr'} className='min-h-screen font-sans bg-(--color-background) relative'>

        <div className='overflow-hidden whitespace-nowrap bg-(--color-accent) text-white py-2.5'>
            <div className={`animate-ticker items-center ${isRTL ? 'ticker-rtl' : 'ticker-ltr'}`}>
                <div className='flex items-center gap-12 px-6'>
                  <span className='text-xs md:text-sm font-black tracking-wider'>
                    {currentLang.ticker1}
                  </span>
                  <span className='text-xs md:text-sm font-black tracking-wider'>
                    {currentLang.ticker2}
                  </span>
                </div>
                <div className='flex items-center gap-12 px-6'>
                  <span className='text-xs md:text-sm font-black tracking-wider'>
                    {currentLang.ticker1}
                  </span>
                  <span className='text-xs md:text-sm font-black tracking-wider'>
                    {currentLang.ticker2}
                  </span>
                </div>
            </div>
        </div>

      <main className='flex flex-col px-4 md:px-8 pb-8 pt-6 md:pt-8 max-w-[1600px] mx-auto'>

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
         activeTab={activeTab}
          onTabChange={handleTabChange}

          isLoggedIn={isLoggedIn}
          onNavigate={(path) => navigate(path)}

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
            handlSearchClick
          }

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
          markers={showRooms ? roomsToMarkers(rooms) : filteredMarkers}
          cameraProps={cameraProps}
          apiKey={googleMapsApiKey}
          onCameraChanged= {setCameraProps}
          onMarkerClick={
            showRooms ? handleRoomMarkerClick : handleMarkerClick
          }
          currencyLabel={currentLang.currency}
        />

      {showRooms && (
        <RoommateResults lang={lang} rooms={rooms} hasError={hasRoomsError} onSelect={setActiveRoom} />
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
        onContact={handlContactListing}
      />

      </main>
      </div>
    );

};
