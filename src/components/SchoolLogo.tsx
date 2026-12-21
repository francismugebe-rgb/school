import { useState } from 'react';
import { SCHOOL_ASSETS } from '../lib/assets';

interface SchoolLogoProps {
  logoUrl?: string;
  schoolName: string;
  size?: 'sm' | 'md' | 'lg';
  lightText?: boolean;
  showMotto?: string;
  onClick?: () => void;
}

export function SchoolLogo({
  logoUrl,
  schoolName,
  size = 'md',
  lightText = false,
  showMotto,
  onClick,
}: SchoolLogoProps) {
  const [imgError, setImgError] = useState(false);

  const dim =
    size === 'sm' ? 'w-9 h-9' : size === 'lg' ? 'w-14 h-14' : 'w-10 h-10';
  const titleClass =
    size === 'sm'
      ? 'text-[15px] sm:text-base'
      : size === 'lg'
        ? 'text-xl sm:text-2xl'
        : 'text-base sm:text-lg';

  const content = (
    <span className="flex items-center gap-3 min-w-0">
      <span
        className={`${dim} shrink-0 rounded-lg bg-white border border-[#DCE6E0] overflow-hidden flex items-center justify-center p-0.5`}
      >
        {!imgError ? (
          <img
            src={logoUrl || SCHOOL_ASSETS.logo}
            alt={`${schoolName} crest`}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-contain"
          />
        ) : (
          <svg
            viewBox="0 0 36 36"
            className="w-full h-full text-[#0F5132]"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M18 3L5 8v10c0 7.4 5.5 13.4 13 15 7.5-1.6 13-7.6 13-15V8L18 3z"
              fill="#0F5132"
              stroke="#C9972C"
              strokeWidth="2"
            />
            <path d="M12 14h12v9H12z" fill="#FFFFFF" />
          </svg>
        )}
      </span>
      <span className="min-w-0 flex flex-col items-start text-left">
        <span
          className={`${titleClass} font-bold tracking-tight truncate max-w-[200px] sm:max-w-[280px] lg:max-w-[340px] ${
            lightText ? 'text-white' : 'text-[#0B3D2E]'
          }`}
        >
          {schoolName}
        </span>
        {showMotto && (
          <span
            className={`text-xs truncate max-w-[260px] ${
              lightText ? 'text-[#EBD8A2]' : 'text-[#7C5607]'
            }`}
          >
            {showMotto}
          </span>
        )}
      </span>
    </span>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="flex items-center min-w-0 cursor-pointer hover:opacity-90 transition-opacity"
      >
        {content}
      </button>
    );
  }

  return content;
}
