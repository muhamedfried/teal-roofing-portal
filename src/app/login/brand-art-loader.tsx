"use client";

import dynamic from "next/dynamic";

// Loaded separately so the art never ships inside the app pages or delays the form.
export const BrandArtLoader = dynamic(() => import("./brand-art"), { ssr: false });
