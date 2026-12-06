import { useState } from 'react';
import type React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { createListing, uploadFile } from '../api/myListings';
import { ApiError } from '../api/apiError';
import { LocationPicker, type Position } from '../Components/listings/LocationPicker';
import { CITIES, isInCity } from '../data/cities';
import { translations } from '../translations';
import type { Language } from '../types';

interface NewListingPageProps {
  lang: Language;
}

const MAX_IMAGES = 8;
const MAX_FILE_SIZE = 45 * 1024 * 1024;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const VIDEO_TYPE = 'video/mp4';
const MOROCCO_CENTER: Position = { lat: 31.7917, lng: -7.0926 };
const PROPERTY_TYPES = ['apartment', 'house', 'studio', 'riad', 'villa'] as const;

const INPUT_STYLE = 'w-full bg-gray-50 rounded-2xl border px-4 py-3 text-sm font-bold outline-none';
const LABEL_STYLE = 'block text-sm font-bold text-gray-700 mb-1';
const ERROR_STYLE = 'block text-sm text-red-600 mt-1';

export const NewListingPage: React.FC<NewListingPageProps> = ({ lang }) => {
  const t = translations[lang].newListing;
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<string>(PROPERTY_TYPES[0]);
  const [cityName, setCityName] = useState('');
  const [district, setDistrict] = useState('');
  const [price, setPrice] = useState('');
  const [bedrooms, setBedrooms] = useState('');
  const [hasWifi, setHasWifi] = useState(false);
  const [images, setImages] = useState<File[]>([]);
  const [video, setVideo] = useState<File | null>(null);
  const [position, setPosition] = useState<Position | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const city = CITIES.find((item) => item.en === cityName);

  const findErrors = () => {
    const errors = {
      title: '',
      description: '',
      city: '',
      district: '',
      price: '',
      bedrooms: '',
      images: '',
      video: '',
      position: '',
    };
    const priceNumber = Number(price);
    const bedroomsNumber = Number(bedrooms);

    if (title.trim().length < 3) errors.title = t.titleTooShort;
    if (description.trim().length < 10) errors.description = t.descriptionTooShort;
    if (!city) errors.city = t.missingCity;
    if (district.trim().length < 2) errors.district = t.districtTooShort;

    if (!Number.isInteger(priceNumber) || priceNumber < 1 || priceNumber > 10000000) errors.price = t.wrongPrice;

    if (bedrooms.trim() === '' || !Number.isInteger(bedroomsNumber) || bedroomsNumber < 0 || bedroomsNumber > 50) {
      errors.bedrooms = t.wrongBedrooms;
    }

    if (images.length === 0) errors.images = t.missingImage;
    else if (images.length > MAX_IMAGES) errors.images = t.tooManyImages;
    else if (images.some((image) => !IMAGE_TYPES.includes(image.type))) errors.images = t.wrongImageType;
    else if (images.some((image) => image.size > MAX_FILE_SIZE)) errors.images = t.fileTooBig;

    if (video && video.type !== VIDEO_TYPE) errors.video = t.wrongVideoType;
    else if (video && video.size > MAX_FILE_SIZE) errors.video = t.fileTooBig;

    if (!position) errors.position = t.missingPosition;
    else if (city && !isInCity(city, position)) errors.position = t.outsideCity;

    return errors;
  };

  const errors = findErrors();
  const hasErrors = Object.values(errors).some((message) => message !== '');

  const inputStyle = (message: string) => {
    if (showErrors && message) return `${INPUT_STYLE} border-red-500`;
    return `${INPUT_STYLE} border-gray-200`;
  };

  const errorFor = (message: string) => {
    if (!showErrors || !message) return null;
    return <span className={ERROR_STYLE}>{message}</span>;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setShowErrors(true);

    if (hasErrors || !city || !position) return;

    setIsSaving(true);
    setErrorMessage('');

    try {
      const imageUrls = await Promise.all(images.map((image) => uploadFile(image)));
      let videoUrl: string | undefined;
      if (video) {
        videoUrl = await uploadFile(video);
      }

      await createListing({
        title: title.trim(),
        description: description.trim(),
        type,
        cityAr: city.ar,
        cityFr: city.fr,
        cityEn: city.en,
        district: district.trim(),
        price: Number(price),
        bedrooms: Number(bedrooms),
        hasWifi,
        images: imageUrls,
        video: videoUrl,
        lat: position.lat,
        lng: position.lng,
      });

      if (searchParams.get('from') === 'roommate') {
        navigate('/?tab=roommate');
      } else {
        navigate('/');
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setErrorMessage(t.signInAgain);
      } else if (error instanceof ApiError && error.status === 429) {
        setErrorMessage(t.uploadLimit);
      } else {
        setErrorMessage(t.saveError);
      }
      setIsSaving(false);
    }
  };

  return (
    <main className="max-w-2xl mx-auto px-4 py-10">
      <h1 className="text-2xl font-black text-gray-900 mb-6">{t.pageTitle}</h1>

      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        <label className="block">
          <span className={LABEL_STYLE}>{t.title}</span>
          <input maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} className={inputStyle(errors.title)} />
          {errorFor(errors.title)}
        </label>

        <label className="block">
          <span className={LABEL_STYLE}>{t.description}</span>
          <textarea maxLength={2000} rows={4} value={description} onChange={(event) => setDescription(event.target.value)} className={inputStyle(errors.description)} />
          {errorFor(errors.description)}
        </label>

        <label className="block">
          <span className={LABEL_STYLE}>{t.type}</span>
          <select value={type} onChange={(event) => setType(event.target.value)} className={inputStyle('')}>
            {PROPERTY_TYPES.map((item) => (
              <option key={item} value={item}>{t.types[item]}</option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className={LABEL_STYLE}>{t.city}</span>
          <select
            value={cityName}
            onChange={(event) => {
              setCityName(event.target.value);
              setPosition(null);
            }}
            className={inputStyle(errors.city)}
          >
            <option value="">{t.chooseCity}</option>
            {[...CITIES].sort((a, b) => a[lang].localeCompare(b[lang], lang)).map((item) => (
              <option key={item.en} value={item.en}>{item[lang]}</option>
            ))}
          </select>
          {errorFor(errors.city)}
        </label>

        <label className="block">
          <span className={LABEL_STYLE}>{t.district}</span>
          <input maxLength={80} value={district} onChange={(event) => setDistrict(event.target.value)} className={inputStyle(errors.district)} />
          {errorFor(errors.district)}
        </label>

        <div className="flex gap-4">
          <label className="block flex-1">
            <span className={LABEL_STYLE}>{t.price}</span>
            <input type="number" min="1" max="10000000" value={price} onChange={(event) => setPrice(event.target.value)} className={inputStyle(errors.price)} />
            {errorFor(errors.price)}
          </label>
          <label className="block flex-1">
            <span className={LABEL_STYLE}>{t.bedrooms}</span>
            <input type="number" min="0" max="50" value={bedrooms} onChange={(event) => setBedrooms(event.target.value)} className={inputStyle(errors.bedrooms)} />
            {errorFor(errors.bedrooms)}
          </label>
        </div>

        <label className="flex items-center gap-2 text-sm font-bold text-gray-700">
          <input type="checkbox" checked={hasWifi} onChange={(event) => setHasWifi(event.target.checked)} />
          {t.wifi}
        </label>

        <label className="block">
          <span className={LABEL_STYLE}>{t.images}</span>
          <input
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            onChange={(event) => setImages(Array.from(event.target.files ?? []))}
            className={inputStyle(errors.images)}
          />
          {errorFor(errors.images)}
        </label>

        <label className="block">
          <span className={LABEL_STYLE}>{t.video}</span>
          <input
            type="file"
            accept="video/mp4"
            onChange={(event) => setVideo(event.target.files?.[0] ?? null)}
            className={inputStyle(errors.video)}
          />
          {errorFor(errors.video)}
        </label>

        <div>
          <span className={LABEL_STYLE}>{t.mapHint}</span>
          <LocationPicker
            center={city ? { lat: city.lat, lng: city.lng } : MOROCCO_CENTER}
            zoom={city ? 13 : 5.5}
            position={position}
            onPick={setPosition}
          />
          {errorFor(errors.position)}
        </div>

        {showErrors && hasErrors && <p className="text-sm text-red-600">{t.checkFields}</p>}
        {errorMessage && <p className="text-sm text-red-600">{errorMessage}</p>}

        <button
          type="submit"
          disabled={isSaving}
          className="w-full bg-(--color-accent) text-white font-black py-3 rounded-2xl cursor-pointer disabled:opacity-40"
        >
          {isSaving ? t.saving : t.save}
        </button>
      </form>
    </main>
  );
};
