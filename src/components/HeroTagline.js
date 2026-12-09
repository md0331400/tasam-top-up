"use client";

import { useSettings } from "@/context/SettingsContext";

/**
 * Hero tagline paragraph.
 *
 * Kept as a tiny client component so the live Firestore site settings
 * (admin can edit the tagline) still work exactly like before, while the
 * paragraph text itself is still present in the server HTML for Google.
 */
export default function HeroTagline({ suffix }) {
  const settings = useSettings();
  return (
    <p>
      {settings.tagline} {suffix}
    </p>
  );
}
