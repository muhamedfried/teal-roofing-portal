/**
 * Sales videos in the setter portal's Library. Add a `url` (YouTube, Vimeo or a video file link)
 * when a video is ready; until then the card shows as "Coming soon".
 */
export type LibraryVideo = { title: string; description: string; url?: string };

export const LIBRARY_VIDEOS: LibraryVideo[] = [
  { title: "Sales video 1", description: "Title and video coming soon." },
  { title: "Sales video 2", description: "Title and video coming soon." },
];
