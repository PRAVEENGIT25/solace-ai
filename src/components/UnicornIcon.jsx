import React from 'react';

export default function UnicornIcon({ size = 20 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M35.5 11.5L31.5 22.5L39 24.5L35.5 11.5Z"
        fill="#E8D8C3"
        stroke="#7C6F8E"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path
        d="M27 21C22 22 18.5 26 18 32C17.6 36.5 19.5 40 21 43"
        stroke="#8C829E"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M27 21.5C31 20 36 21.5 39.5 25L46.5 31.5C48.2 33 48.2 35.6 46.5 37.2C44.8 38.8 42.3 39.2 40 38.5L35 37C33.5 40.5 32.8 44.5 33 49H22.5C22.5 42 23.5 35.5 25.5 30"
        fill="#FAF9F6"
        stroke="#5B7C6D"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M27.5 21.5L25 16L30.5 19.5"
        fill="#FAF9F6"
        stroke="#5B7C6D"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M35 28.5C36 29.7 37.6 29.7 38.6 28.5"
        stroke="#5B7C6D"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}
