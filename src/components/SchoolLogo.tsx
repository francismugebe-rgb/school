import { useState } from 'react';

interface SchoolLogoProps {
  logoUrl?: string;
  schoolName: string;
  size?: 'sm' | 'md' | 'lg';
  lightText?: boolean;
  showMotto?: string;
  onClick?: () => void;
}

export function FifcCrestSvg({ className = 'w-full h-full' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 100 104"
      className={className}
      fill="none"
      role="img"
      aria-label="Forward In Faith Christian College KAIZEN Crest"
    >
      {/* White shield with classic gold border */}
      <path
        d="M50 5 L84 18 V44 C84 65 69 79 50 86 C31 79 16 65 16 44 V18 Z"
        fill="#FFFFFF"
        stroke="#C69B33"
        strokeWidth="3.8"
        strokeLinejoin="round"
      />
      {/* Inner delicate gold accent line */}
      <path
        d="M50 9.5 L79.5 21 V43.5 C79.5 62 66 74.5 50 81 C34 74.5 20.5 62 20.5 43.5 V21 Z"
        fill="none"
        stroke="#C69B33"
        strokeWidth="0.9"
        strokeOpacity="0.45"
      />
      {/* Emerald green cross */}
      <rect x="47.6" y="8" width="4.8" height="74" rx="1" fill="#008A3D" />
      <rect x="19" y="38.5" width="62" height="4.6" rx="1" fill="#008A3D" />
      {/* Quadrant serif letters: F | I / F | C */}
      <text
        x="34"
        y="34"
        textAnchor="middle"
        fill="#008A3D"
        fontFamily="Lora, Georgia, serif"
        fontWeight="700"
        fontSize="16.5"
      >
        F
      </text>
      <text
        x="65.5"
        y="34"
        textAnchor="middle"
        fill="#008A3D"
        fontFamily="Lora, Georgia, serif"
        fontWeight="700"
        fontSize="16.5"
      >
        I
      </text>
      <text
        x="34"
        y="61"
        textAnchor="middle"
        fill="#008A3D"
        fontFamily="Lora, Georgia, serif"
        fontWeight="700"
        fontSize="16.5"
      >
        F
      </text>
      <text
        x="65.5"
        y="61"
        textAnchor="middle"
        fill="#008A3D"
        fontFamily="Lora, Georgia, serif"
        fontWeight="700"
        fontSize="16.5"
      >
        C
      </text>
      {/* Green notched KAIZEN ribbon */}
      <path
        d="M5 78 L19 72 L24 85 L12 91 L15 84 Z"
        fill="#007A33"
      />
      <path
        d="M95 78 L81 72 L76 85 L88 91 L85 84 Z"
        fill="#007A33"
      />
      <path
        d="M16 79 Q50 94 84 79 L80 92 Q50 104 20 92 Z"
        fill="#008A3D"
        stroke="#FFFFFF"
        strokeWidth="0.9"
      />
      <text
        x="50"
        y="94.5"
        textAnchor="middle"
        fill="#FFFFFF"
        fontFamily="Lora, Georgia, serif"
        fontWeight="700"
        fontSize="9.8"
        letterSpacing="1.2"
      >
        KAIZEN
      </text>
    </svg>
  );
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

  const useVectorCrest =
    !logoUrl || logoUrl === 'fifc-crest' || logoUrl.includes('school_crest_logo') || imgError;

  const dim =
    size === 'sm' ? 'w-10 h-10' : size === 'lg' ? 'w-16 h-16' : 'w-12 h-12';
  const titleClass =
    size === 'sm'
      ? 'text-[14px] sm:text-[15px]'
      : size === 'lg'
        ? 'text-xl sm:text-2xl'
        : 'text-[15px] sm:text-[17px]';

  const content = (
    <span className="flex items-center gap-3 min-w-0">
      <span
        className={`${dim} shrink-0 rounded-lg bg-white border border-[#D4E6DA] shadow-xs overflow-hidden flex items-center justify-center p-0.5`}
      >
        {useVectorCrest ? (
          <FifcCrestSvg className="w-full h-full" />
        ) : (
          <img
            src={logoUrl}
            alt={`${schoolName} crest`}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-contain"
          />
        )}
      </span>
      <span className="min-w-0 flex flex-col items-start text-left">
        <span
          className={`${titleClass} font-extrabold tracking-tight leading-tight truncate max-w-[195px] sm:max-w-[290px] lg:max-w-[350px] ${
            lightText ? 'text-white' : 'text-[#007A33]'
          }`}
        >
          {schoolName}
        </span>
        {showMotto && (
          <span
            className={`text-xs font-medium truncate max-w-[260px] ${
              lightText ? 'text-[#EBD8A2]' : 'text-[#9F7518]'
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
