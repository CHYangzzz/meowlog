import React from 'react';

export const GenderIcon: React.FC<{ gender: 'boy' | 'girl'; className?: string }> = ({
  gender,
  className = 'h-3 w-3 shrink-0',
}) => {
  if (gender === 'boy') {
    return (
      <svg
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        aria-hidden="true"
      >
        <circle cx="6.5" cy="9.5" r="3.8" />
        <path d="M9.3 6.7 L13.5 2.5 M10 2.5 H13.5 V6" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="8" cy="6" r="3.8" />
      <path d="M8 9.8 V14.2 M5.8 12.2 H10.2" />
    </svg>
  );
};
