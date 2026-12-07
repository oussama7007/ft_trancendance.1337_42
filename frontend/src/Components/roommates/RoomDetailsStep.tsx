import { useState } from 'react';
import type React from 'react';
import type { Language } from '../../types';
import type { GenderChoice } from '../../types/roommate';
import { translations } from '../../translations';

export interface RoomDetails {
  monthlyShare: string;
  peopleWanted: string;
  genderPreference: GenderChoice;
}

interface RoomDetailsStepProps {
  lang: Language;
  details: RoomDetails;
  onChange: (details: RoomDetails) => void;
  onBack: () => void;
  onNext: () => void;
}

const INPUT_STYLE = 'w-full bg-gray-50 rounded-2xl border px-4 py-3 text-sm font-bold outline-none';
const LABEL_STYLE = 'block text-sm font-bold text-gray-700 mb-1';
const ERROR_STYLE = 'block text-sm text-red-600 mt-1';

export const RoomDetailsStep: React.FC<RoomDetailsStepProps> = ({ lang, details, onChange, onBack, onNext }) => {
  const t = translations[lang].roommates;
  const [showErrors, setShowErrors] = useState(false);

  const share = Number(details.monthlyShare);
  const people = Number(details.peopleWanted);
  const errors = { monthlyShare: '', peopleWanted: '' };

  if (!Number.isInteger(share) || share < 1 || share > 1000000) errors.monthlyShare = t.wrongShare;
  if (!Number.isInteger(people) || people < 1 || people > 20) errors.peopleWanted = t.wrongPeople;

  const inputStyle = (message: string) => {
    if (showErrors && message) return `${INPUT_STYLE} border-red-500`;
    return `${INPUT_STYLE} border-gray-200`;
  };

  const errorFor = (message: string) => {
    if (!showErrors || !message) return null;
    return <span className={ERROR_STYLE}>{message}</span>;
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setShowErrors(true);

    if (errors.monthlyShare || errors.peopleWanted) return;
    onNext();
  };

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-4">
      <label className="block">
        <span className={LABEL_STYLE}>{t.monthlyShare}</span>
        <input
          type="number"
          min="1"
          max="1000000"
          value={details.monthlyShare}
          onChange={(event) => onChange({ ...details, monthlyShare: event.target.value })}
          className={inputStyle(errors.monthlyShare)}
        />
        {errorFor(errors.monthlyShare)}
      </label>

      <label className="block">
        <span className={LABEL_STYLE}>{t.peopleWanted}</span>
        <input
          type="number"
          min="1"
          max="20"
          value={details.peopleWanted}
          onChange={(event) => onChange({ ...details, peopleWanted: event.target.value })}
          className={inputStyle(errors.peopleWanted)}
        />
        {errorFor(errors.peopleWanted)}
      </label>

      <label className="block">
        <span className={LABEL_STYLE}>{t.whoCanJoin}</span>
        <select
          value={details.genderPreference}
          onChange={(event) => onChange({ ...details, genderPreference: event.target.value as GenderChoice })}
          className={inputStyle('')}
        >
          <option value="any">{t.anyone}</option>
          <option value="male">{t.men}</option>
          <option value="female">{t.women}</option>
        </select>
      </label>

      <div className="flex gap-3">
        <button
          type="button"
          onClick={onBack}
          className="flex-1 border border-gray-200 font-black text-sm py-3 rounded-2xl cursor-pointer"
        >
          {t.back}
        </button>
        <button
          type="submit"
          className="flex-1 bg-(--color-accent) text-white font-black text-sm py-3 rounded-2xl cursor-pointer"
        >
          {t.next}
        </button>
      </div>
    </form>
  );
};
