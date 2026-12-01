import { NextRequest, NextResponse } from "next/server";
import { Track } from "@/types/track";
import { MOCK_TRACKS } from "@/lib/mock-tracks";
import { getRelatedYouTubeTracks, searchYouTubeTracks } from "@/lib/youtube";
import { isMusicTrack } from "@/lib/music-filter";

export interface HomeSection {
  id: string;
  title: string;
  subtitle: string;
  iconType: "sparkles" | "flame" | "disc" | "headphones" | "compass";
  tracks: Track[];
  layout: "carousel" | "grid";
}

export interface HomeFeedResponse {
  mode: "personalized" | "discovery";
  quickTracks: Track[];
  sections: HomeSection[];
}

interface InterestSeed {
  id: string;
  seedVideoId: string;
  fallbackQuery: string;
  title: string;
  subtitle: string;
  iconType: HomeSection["iconType"];
  layout: HomeSection["layout"];
}

// Curated real-music seeds spanning distinct listener tastes (no generic category cards)
const DISCOVERY_SEEDS: InterestSeed[] = [
  {
    id: "global-wave",
    seedVideoId: "J7p4bzqLvCw", // Blinding Lights - The Weeknd
    fallbackQuery: "The Weeknd Dua Lipa Bruno Mars",
    title: "After Hours & Global Hits",
    subtitle: "Charting anthems, modern synth & late-night favorites",
    iconType: "flame",
    layout: "carousel",
  },
  {
    id: "hiphop-soul",
    seedVideoId: "9jdLnFYQh4s", // All The Stars - Kendrick Lamar & SZA
    fallbackQuery: "Kendrick Lamar SZA Frank Ocean",
    title: "Hip-Hop, Soul & R&B",
    subtitle: "Smooth hooks, modern classics & rhythmic grooves",
    iconType: "sparkles",
    layout: "carousel",
  },
  {
    id: "indie-alt",
    seedVideoId: "pqrUQrAcfo4", // Do I Wanna Know? - Arctic Monkeys
    fallbackQuery: "Arctic Monkeys Tame Impala The Neighbourhood",
    title: "Indie, Alt & Guitar Cuts",
    subtitle: "Alternative riffs, atmospheric rock & indie essentials",
    iconType: "disc",
    layout: "carousel",
  },
  {
    id: "chill-focus",
    seedVideoId: "0_M2JX-Olv8", // Feather - Nujabes
    fallbackQuery: "Nujabes Khruangbin lo-fi chill beats",
    title: "Chill Beats & Focus",
    subtitle: "Warm jazz-hop instrumentals, lo-fi & mellow sessions",
    iconType: "headphones",
    layout: "grid",
  },
];

const PIPED_INSTANCES = [
  "https://pipedapi.ducks.party",
  "https://api.piped.private.coffee",
  "https://pipedapi.kavin.rocks",
  "https://api.piped.privacydev.net",
];

interface PipedItem {
  url?: string;
  type?: string;
  title?: string;
  thumbnail?: string;
  uploaderName?: string;
  duration?: number;
  isShort?: boolean;
}

function extractVideoId(url?: string): string {
  if (!url) return "";
  const match = url.match(/[?&]v=([^&]+)/);
  if (match) return match[1];
  if (url.startsWith("/watch?v=")) return url.slice(9);
  return url.replace(/^\//, "");
}

async function fetchPipedTracks(
  query: string,
  limit = 10,
  timeoutMs = 2000
): Promise<Track[]> {
  try {
    return await Promise.any(
      PIPED_INSTANCES.map(async (instance) => {
        const res = await fetch(
          `${instance}/search?q=${encodeURIComponent(query)}&filter=music_songs`,
          {
            headers: {
              "User-Agent": "Mozilla/5.0 (compatible; BeatSync/1.0)",
              Accept: "application/json",
            },
            signal: AbortSignal.timeout(timeoutMs),
          }
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const items: PipedItem[] = data.items || [];
        const tracks: Track[] = [];
        for (const item of items) {
          if (!item.url || item.isShort) continue;
          const videoId = extractVideoId(item.url);
          if (!videoId) continue;
          const duration =
            typeof item.duration === "number" && item.duration > 0
              ? item.duration
              : 0;
          if (!isMusicTrack({ title: item.title, duration })) continue;
          tracks.push({
            id: videoId,
            title: item.title || "Unknown Title",
            artist: item.uploaderName || "Unknown Artist",
            album: "YouTube Music",
            duration,
            cover_url: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            audio_url: `/api/stream?id=${encodeURIComponent(videoId)}`,
          });
          if (tracks.length >= limit) break;
        }
        if (tracks.length === 0) throw new Error("0 valid tracks");
        return tracks;
      })
    );
  } catch {
    return [];
  }
}

async function fetchSeedTracks(seed: InterestSeed, limit = 10): Promise<Track[]> {
  const related = await getRelatedYouTubeTracks(seed.seedVideoId, limit);
  if (related.length > 0) return related;

  const searched = await searchYouTubeTracks(seed.fallbackQuery, limit);
  if (searched.length > 0) return searched;

  return fetchPipedTracks(seed.fallbackQuery, limit);
}

function normalizeTitleKey(title: string, artist?: string): string {
  let clean = (title || "").toLowerCase();
  // Strip common YouTube video/audio tags
  clean = clean.replace(
    /[\(\[]\s*(official\s*(music\s*)?(video|audio|lyric\s*video|visualizer)|lyrics?|audio|hd|4k|hq)\s*[\)\]]/gi,
    ""
  );
  // Strip leading "Artist - " prefix when search returns full video titles
  if (artist) {
    const artistPrefix = artist.toLowerCase().replace(/^official\s+/, "").trim();
    if (artistPrefix && clean.startsWith(`${artistPrefix} - `)) {
      clean = clean.slice(artistPrefix.length + 3);
    }
  }
  const dashIdx = clean.indexOf(" - ");
  if (dashIdx > 0 && dashIdx < 32) {
    clean = clean.slice(dashIdx + 3);
  }
  return clean.replace(/[^a-z0-9]+/g, " ").trim();
}

function takeUniqueTracks(
  candidates: Track[],
  seenIds: Set<string>,
  maxCount: number,
  seenTitles?: Set<string>
): Track[] {
  const result: Track[] = [];
  for (const track of candidates) {
    if (!track?.id || seenIds.has(track.id) || !isMusicTrack(track)) continue;
    const titleKey = normalizeTitleKey(track.title, track.artist);
    if (seenTitles && titleKey && seenTitles.has(titleKey)) continue;

    seenIds.add(track.id);
    if (seenTitles && titleKey) seenTitles.add(titleKey);
    result.push(track);
    if (result.length >= maxCount) break;
  }
  return result;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const lastId = searchParams.get("lastId")?.trim() || "";
    const lastTitle = searchParams.get("lastTitle")?.trim() || "";
    const lastArtist = searchParams.get("lastArtist")?.trim() || "";

    // PERSONALIZED MODE: Adapts homepage dynamically to the user's last played song
    if (lastId) {
      const seenIds = new Set<string>([lastId]);
      const seenTitles = new Set<string>();
      if (lastTitle) {
        const key = normalizeTitleKey(lastTitle, lastArtist);
        if (key) seenTitles.add(key);
      }
      const isMockId = MOCK_TRACKS.some((t) => t.id === lastId);

      // Prime client with primary related tracks first, then fan out artist + contrasting interests
      let primaryTracks: Track[] = [];
      if (!isMockId) {
        primaryTracks = await getRelatedYouTubeTracks(lastId, 16);
      }
      if (primaryTracks.length === 0 && (lastArtist || lastTitle)) {
        const fallbackQuery = [lastArtist, lastTitle].filter(Boolean).join(" ");
        primaryTracks = await searchYouTubeTracks(fallbackQuery, 14);
        if (primaryTracks.length === 0) {
          primaryTracks = await fetchPipedTracks(fallbackQuery, 14);
        }
      }

      // Parallel fetch: artist catalog tracks + 2 contrasting interest feeds for variety
      const hasValidArtist =
        Boolean(lastArtist) &&
        !["unknown artist", "related artist", "youtube music"].includes(
          lastArtist.toLowerCase()
        );

      // Pick 2 discovery seeds deterministically rotated by lastId so explore section stays fresh
      const seedOffset =
        lastId.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0) %
        DISCOVERY_SEEDS.length;
      const exploreSeedA = DISCOVERY_SEEDS[seedOffset];
      const exploreSeedB =
        DISCOVERY_SEEDS[(seedOffset + 2) % DISCOVERY_SEEDS.length];

      const [artistResults, exploreAResults, exploreBResults] = await Promise.all([
        hasValidArtist ? searchYouTubeTracks(lastArtist, 12) : Promise.resolve([]),
        fetchSeedTracks(exploreSeedA, 8),
        fetchSeedTracks(exploreSeedB, 8),
      ]);

      const inspiredTracks = takeUniqueTracks(primaryTracks, seenIds, 10, seenTitles);

      // Artist / deep-cut section
      const cleanArtistLower = lastArtist.toLowerCase();
      const artistMatched = hasValidArtist
        ? artistResults.filter(
            (t) =>
              t.artist.toLowerCase().includes(cleanArtistLower) ||
              t.title.toLowerCase().includes(cleanArtistLower)
          )
        : [];
      const moreArtistTracks = takeUniqueTracks(
        artistMatched.length >= 3 ? artistMatched : artistResults,
        seenIds,
        10,
        seenTitles
      );

      // If artist search yielded too few unique tracks, top up with remaining related tracks
      const section2Tracks =
        moreArtistTracks.length >= 3
          ? moreArtistTracks
          : [
              ...moreArtistTracks,
              ...takeUniqueTracks(
                primaryTracks,
                seenIds,
                10 - moreArtistTracks.length,
                seenTitles
              ),
            ];

      // Interleave contrasting real-music interest tracks for the bottom discovery grid
      const interleavedExplore: Track[] = [];
      const maxLen = Math.max(exploreAResults.length, exploreBResults.length);
      for (let i = 0; i < maxLen; i++) {
        if (exploreAResults[i]) interleavedExplore.push(exploreAResults[i]);
        if (exploreBResults[i]) interleavedExplore.push(exploreBResults[i]);
      }
      const exploreTracks = takeUniqueTracks(interleavedExplore, seenIds, 12, seenTitles);

      const sections: HomeSection[] = [];

      if (inspiredTracks.length > 0) {
        sections.push({
          id: "inspired-by-last",
          title: lastTitle ? `Inspired by "${lastTitle}"` : "Inspired by Your Last Play",
          subtitle: lastArtist
            ? `Real-time picks matching the vibe of ${lastArtist}`
            : "Hand-picked tracks matching your recent listen",
          iconType: "sparkles",
          tracks: inspiredTracks,
          layout: "carousel",
        });
      }

      if (section2Tracks.length > 0) {
        const isArtistSection = moreArtistTracks.length >= 3 && hasValidArtist;
        sections.push({
          id: "artist-or-deep-cuts",
          title: isArtistSection ? `More from ${lastArtist}` : "Deeper in This Sound",
          subtitle: isArtistSection
            ? `Essential cuts, collaborations & tracks featuring ${lastArtist}`
            : "Secondary recommendations and adjacent artists to explore",
          iconType: "disc",
          tracks: section2Tracks,
          layout: "carousel",
        });
      }

      if (exploreTracks.length > 0) {
        sections.push({
          id: "explore-other-interests",
          title: "Explore Different Interests",
          subtitle: `Branch out with ${exploreSeedA.title.toLowerCase()} & ${exploreSeedB.title.toLowerCase()}`,
          iconType: "compass",
          tracks: exploreTracks,
          layout: "grid",
        });
      }

      // If upstream returned nothing at all, gracefully provide mock catalog
      if (sections.length === 0) {
        return NextResponse.json(
          {
            mode: "discovery",
            quickTracks: MOCK_TRACKS.slice(0, 5),
            sections: [
              {
                id: "fallback-picks",
                title: "Featured Selection",
                subtitle: "Curated listening selection",
                iconType: "sparkles",
                tracks: MOCK_TRACKS,
                layout: "grid",
              },
            ],
          } satisfies HomeFeedResponse,
          { status: 200 }
        );
      }

      const quickTracks = [
        ...inspiredTracks.slice(0, 3),
        ...exploreTracks.slice(0, 2),
      ].slice(0, 5);

      return NextResponse.json(
        {
          mode: "personalized",
          quickTracks,
          sections,
        } satisfies HomeFeedResponse,
        {
          status: 200,
          headers: { "Cache-Control": "private, max-age=120" },
        }
      );
    }

    // DISCOVERY MODE (First-Time User): Real music across diverse listener interests
    // Prime first seed so Innertube visitorData is initialized before parallel fetches
    const firstTracks = await fetchSeedTracks(DISCOVERY_SEEDS[0], 10);
    const restTracks = await Promise.all(
      DISCOVERY_SEEDS.slice(1).map((seed) => fetchSeedTracks(seed, 10))
    );
    const rawFeeds = [firstTracks, ...restTracks];

    const seenIds = new Set<string>();
    const seenTitles = new Set<string>();
    const sections: HomeSection[] = [];
    const dedupedFeeds: Track[][] = [];

    DISCOVERY_SEEDS.forEach((seed, idx) => {
      const unique = takeUniqueTracks(
        rawFeeds[idx] || [],
        seenIds,
        seed.layout === "grid" ? 12 : 10,
        seenTitles
      );
      dedupedFeeds.push(unique);
      if (unique.length > 0) {
        sections.push({
          id: seed.id,
          title: seed.title,
          subtitle: seed.subtitle,
          iconType: seed.iconType,
          tracks: unique,
          layout: seed.layout,
        });
      }
    });

    // Interleave 5 diverse real tracks from across all interest feeds for top quick tiles
    const quickTracks: Track[] = [];
    const quickSeen = new Set<string>();
    for (let round = 0; round < 3 && quickTracks.length < 5; round++) {
      for (const feed of dedupedFeeds) {
        const candidate = feed[round];
        if (candidate && !quickSeen.has(candidate.id)) {
          quickSeen.add(candidate.id);
          quickTracks.push(candidate);
          if (quickTracks.length === 5) break;
        }
      }
    }

    // Fallback safety only if all external sources failed
    if (sections.length === 0) {
      return NextResponse.json(
        {
          mode: "discovery",
          quickTracks: MOCK_TRACKS.slice(0, 5),
          sections: [
            {
              id: "featured-catalog",
              title: "Curated Listening",
              subtitle: "Instant playback selection",
              iconType: "sparkles",
              tracks: MOCK_TRACKS,
              layout: "grid",
            },
          ],
        } satisfies HomeFeedResponse,
        { status: 200 }
      );
    }

    return NextResponse.json(
      {
        mode: "discovery",
        quickTracks,
        sections,
      } satisfies HomeFeedResponse,
      {
        status: 200,
        headers: {
          "Cache-Control": "public, s-maxage=600, stale-while-revalidate=1200",
        },
      }
    );
  } catch (error) {
    console.error("[BeatSync Home API] Unexpected error:", error);
    return NextResponse.json(
      {
        mode: "discovery",
        quickTracks: MOCK_TRACKS.slice(0, 5),
        sections: [
          {
            id: "featured-catalog",
            title: "Curated Listening",
            subtitle: "Instant playback selection",
            iconType: "sparkles",
            tracks: MOCK_TRACKS,
            layout: "grid",
          },
        ],
      } satisfies HomeFeedResponse,
      { status: 200 }
    );
  }
}
