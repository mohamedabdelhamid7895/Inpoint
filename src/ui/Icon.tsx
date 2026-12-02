import type { SVGProps } from 'react';

/** A small hand-drawn icon set: 16px, 1.5px stroke, inherits the text colour. */
const paths = {
  undo: <path d="M6 4 3 7l3 3M3 7h6.5a3.5 3.5 0 0 1 0 7H8" />,
  redo: <path d="m10 4 3 3-3 3M13 7H6.5a3.5 3.5 0 0 0 0 7H8" />,
  // Scissors: cut the clip in two.
  split: (
    <>
      <circle cx="4.5" cy="11.5" r="2" />
      <circle cx="11.5" cy="11.5" r="2" />
      <path d="M5.8 10 12 2.5M10.2 10 4 2.5" />
    </>
  ),
  trash: <path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5" />,
  zoomIn: (
    <>
      <circle cx="7" cy="7" r="4.5" />
      <path d="M10.5 10.5 14 14M5 7h4M7 5v4" />
    </>
  ),
  zoomOut: (
    <>
      <circle cx="7" cy="7" r="4.5" />
      <path d="M10.5 10.5 14 14M5 7h4" />
    </>
  ),
  // Export saves the finished video to your device: a download.
  export: <path d="M8 2.5V10M5 7l3 3 3-3M3 9.5V13h10V9.5" />,
  // Import sends your files into the editor: an upload.
  import: <path d="M8 10V2.5M5 5.5l3-3 3 3M3 9.5V13h10V9.5" />,
  image: (
    <>
      <rect x="2.5" y="3" width="11" height="10" rx="1.5" />
      <circle cx="6" cy="6.5" r="1.2" />
      <path d="m2.5 11.5 3-3 2 2 2.5-2.5 3.5 3.5" />
    </>
  ),
  video: (
    <>
      <rect x="2" y="4" width="9" height="8" rx="1.5" />
      <path d="m11 7 3-2v6l-3-2" />
    </>
  ),
  audio: <path d="M3 9.5v-3M5.5 11V5M8 13V3M10.5 11V5M13 9.5v-3" />,
  text: <path d="M3.5 4V3h9v1M8 3v10M6 13h4" />,
  // Captions: a screen with two lines of text.
  captions: (
    <>
      <rect x="1.75" y="3" width="12.5" height="10" rx="2" />
      <path d="M4.5 8.5h4M10 8.5h1.5M4.5 10.75h2M8 10.75h3.5" />
    </>
  ),
  // A video camera with a spark: make a clip with AI.
  aiVideo: (
    <>
      <rect x="1.5" y="6" width="8.5" height="7" rx="1.5" />
      <path d="m10 8.5 3-1.8v5.6l-3-1.8" />
      <path d="M12 1.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z" fill="currentColor" strokeWidth="0.8" />
    </>
  ),
  scene: (
    <>
      <rect x="2.5" y="3" width="11" height="10" rx="1.5" />
      <path d="m2.5 11 3.5-3.5 2.5 2.5 2-2 3 3" />
      <circle cx="10.5" cy="5.8" r="1" />
    </>
  ),
  // A face mid-sentence: a talking character.
  character: (
    <>
      <circle cx="8" cy="8" r="5.5" />
      <path d="M6 6.3v.6M10 6.3v.6" />
      <path d="M6.2 9.3h3.6a1.8 1.8 0 0 1-3.6 0Z" fill="currentColor" />
    </>
  ),
  sun: (
    <>
      <circle cx="8" cy="8" r="2.75" />
      <path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1" />
    </>
  ),
  moon: <path d="M13 9.5A5.5 5.5 0 0 1 6.5 3a5.5 5.5 0 1 0 6.5 6.5Z" />,
  play: <path d="M5 3.5v9l7.5-4.5z" fill="currentColor" />,
  pause: <path d="M5 3.5v9M11 3.5v9" strokeWidth="2.5" />,
  skipStart: <path d="M4 3.5v9M12 3.5v9L6 8z" />,
  stepBack: <path d="M10.5 4 6.5 8l4 4" />,
  stepForward: <path d="m5.5 4 4 4-4 4" />,
  newFile: <path d="M4 2.5h5l3 3v8H4zM9 2.5v3h3M8 8v4M6 10h4" />,
  transition: (
    <>
      <rect x="1.5" y="4" width="8" height="8" rx="1" />
      <rect x="6.5" y="4" width="8" height="8" rx="1" strokeDasharray="2 1.5" />
    </>
  ),
  mute: (
    <>
      <path d="M2.5 6h2.5l3.5-3v10L5 10H2.5z" />
      <path d="M11 6l3.5 3.5M14.5 6L11 9.5" />
    </>
  ),
  sound: (
    <>
      <path d="M2.5 6h2.5l3.5-3v10L5 10H2.5z" />
      <path d="M11 5.5a3.5 3.5 0 0 1 0 5M12.75 3.5a6 6 0 0 1 0 9" />
    </>
  ),
  panelLeft: (
    <>
      <rect x="1.75" y="2.75" width="12.5" height="10.5" rx="1.5" />
      <path d="M6 2.75v10.5" />
    </>
  ),
  panelRight: (
    <>
      <rect x="1.75" y="2.75" width="12.5" height="10.5" rx="1.5" />
      <path d="M10 2.75v10.5" />
    </>
  ),
  frame: (
    <>
      <rect x="1.75" y="3.25" width="12.5" height="9.5" rx="1.5" />
      <rect x="5" y="5.75" width="6" height="4.5" rx="0.75" />
      <path d="M1.75 3.25 5 5.75M14.25 12.75 11 10.25" />
    </>
  ),
  mic: (
    <>
      <rect x="5.75" y="1.75" width="4.5" height="8" rx="2.25" />
      <path d="M3.5 7.5a4.5 4.5 0 0 0 9 0M8 12v2.5" />
    </>
  ),
  keyboard: (
    <>
      <rect x="1.5" y="4" width="13" height="8" rx="1.5" />
      <path d="M4 7h.01M6.5 7h.01M9 7h.01M11.5 7h.01M5 9.5h6" />
    </>
  ),
} as const;

export type IconName = keyof typeof paths;

export function Icon({ name, ...props }: { name: IconName } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {paths[name]}
    </svg>
  );
}
