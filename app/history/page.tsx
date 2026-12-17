"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import {
  History,
  Play,
  Pause,
  ChevronLeft,
  ChevronRight,
  Compass,
  Loader2,
  Trash2,
} from "lucide-react";
import { Track } from "@/types/track";
import { useAudioStore } from "@/stores/useAudioStore";
import { TrackTable } from "@/components/TrackTable";
import { ThemeToggle } from "@/components/ThemeToggle";
import { InstallPrompt } from "@/components/InstallPrompt";
import { toast } from "sonner";

const HISTORY_STORAGE_KEY = "beatsync_recently_played_v1";

function formatTotalDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return "0 min";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSecs = seconds % 60;

  if (hours > 0) {
    return `${hours} hr ${minutes} min`;
  }
  return `${minutes} min ${remainingSecs} sec`;
}

function readHistoryFromStorage(): Track[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed: Track[] = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function HistoryPage() {
  const [mounted, setMounted] = useState(false);
  const [tracks, setTracks] = useState<Track[]>([]);
  const { currentTrack, isPlaying, setQueue, togglePlay } = useAudioStore();

  const loadHistory = useCallback(() => {
    setTracks(readHistoryFromStorage());
  }, []);

  useEffect(() => {
    setMounted(true);
    loadHistory();

    const handleHistoryUpdate = () => loadHistory();
    window.addEventListener("beatsync-history-updated", handleHistoryUpdate);
    window.addEventListener("storage", handleHistoryUpdate);

    return () => {
      window.removeEventListener("beatsync-history-updated", handleHistoryUpdate);
      window.removeEventListener("storage", handleHistoryUpdate);
    };
  }, [loadHistory]);

  const isCurrentTrackInHistory = Boolean(
    currentTrack && tracks.some((t) => t.id === currentTrack.id)
  );

  const totalDuration = useMemo(() => {
    return tracks.reduce((acc, t) => acc + (t.duration || 0), 0);
  }, [tracks]);

  const handlePlayAll = () => {
    if (tracks.length === 0) return;

    if (isCurrentTrackInHistory) {
      togglePlay();
    } else {
      setQueue(tracks, 0);
    }
  };

  const handleClearHistory = () => {
    try {
      localStorage.removeItem(HISTORY_STORAGE_KEY);
      setTracks([]);
      window.dispatchEvent(new Event("beatsync-history-updated"));
      toast.success("Listening history cleared");
    } catch {
      toast.error("Failed to clear listening history");
    }
  };

  return (
    <div className="flex flex-col min-h-full select-none">
      {/* Sticky Top Bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between px-3.5 py-3 sm:px-6 sm:py-4 bg-[var(--bg-surface)]/90 backdrop-blur-md shadow-raised-sm sm:rounded-b-2xl select-none">
        <div className="flex items-center gap-2">
          <button
            onClick={() => window.history.back()}
            aria-label="Go back"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-surface)] shadow-raised-sm active:shadow-sunken-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            onClick={() => window.history.forward()}
            aria-label="Go forward"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-surface)] shadow-raised-sm active:shadow-sunken-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all cursor-pointer"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        <div className="flex items-center gap-3">
          <InstallPrompt />
          <ThemeToggle />
          <Link
            href="/search"
            className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] px-3.5 py-1.5 rounded-full bg-[var(--bg-surface)] shadow-raised-sm active:shadow-sunken-sm transition-all flex items-center gap-1.5 shrink-0"
          >
            <Compass className="h-4 w-4 text-[#E07A5F]" />
            <span>Find Music</span>
          </Link>
        </div>
      </header>

      {/* Neomorphic Hero Header */}
      <section className="relative px-4 sm:px-8 pt-6 sm:pt-8 pb-6 sm:pb-8">
        <div className="flex flex-col sm:flex-row items-center sm:items-end gap-6 sm:gap-8">
          <div className="flex h-32 w-32 sm:h-44 sm:w-44 shrink-0 items-center justify-center rounded-3xl bg-[var(--bg-surface)] shadow-sunken text-[#E07A5F] transition-transform duration-300 hover:scale-[1.02]">
            <History className="h-16 w-16 sm:h-20 sm:w-20" />
          </div>

          <div className="flex-1 text-center sm:text-left min-w-0">
            <span className="text-xs font-bold uppercase tracking-widest text-[var(--text-secondary)]">
              Recently Played
            </span>
            <h1 className="mt-1 text-3xl sm:text-5xl lg:text-6xl font-black text-[var(--text-primary)] tracking-tight">
              History
            </h1>
            <p className="mt-3 text-sm text-[var(--text-secondary)] flex flex-wrap items-center justify-center sm:justify-start gap-1.5">
              <span className="font-bold text-[var(--text-primary)]">
                BeatSync User
              </span>
              <span>•</span>
              <span className="font-medium">
                {!mounted
                  ? "Loading..."
                  : `${tracks.length} ${tracks.length === 1 ? "song" : "songs"}`}
              </span>
              {mounted && tracks.length > 0 && (
                <>
                  <span>•</span>
                  <span>{formatTotalDuration(totalDuration)}</span>
                </>
              )}
            </p>
          </div>
        </div>
      </section>

      {/* Content Area */}
      <div className="px-4 sm:px-8 py-4 sm:py-6 space-y-6 flex-1">
        {/* Action Bar */}
        {mounted && tracks.length > 0 && (
          <div className="flex items-center justify-between gap-4">
            <button
              onClick={handlePlayAll}
              aria-label={
                isCurrentTrackInHistory && isPlaying
                  ? "Pause listening history"
                  : "Play all listening history"
              }
              title={
                isCurrentTrackInHistory && isPlaying
                  ? "Pause listening history"
                  : "Play all listening history"
              }
              className={`flex h-14 w-14 items-center justify-center rounded-full bg-[var(--bg-surface)] text-[var(--text-primary)] transition-all cursor-pointer ${
                isCurrentTrackInHistory && isPlaying
                  ? "shadow-sunken"
                  : "shadow-raised hover:scale-105 active:shadow-sunken"
              }`}
            >
              {isCurrentTrackInHistory && isPlaying ? (
                <Pause className="h-6 w-6 fill-current" />
              ) : (
                <Play className="h-6 w-6 fill-current ml-0.5" />
              )}
            </button>

            <button
              onClick={handleClearHistory}
              type="button"
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-surface)] shadow-raised-sm active:shadow-sunken-sm px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[#E07A5F] transition-all cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear History</span>
            </button>
          </div>
        )}

        {/* Tracks List / Table */}
        {!mounted ? (
          <div className="flex h-56 flex-col items-center justify-center gap-3 text-[var(--text-secondary)]">
            <Loader2 className="h-7 w-7 animate-spin text-[var(--text-primary)]" />
            <span className="text-sm font-medium">Loading your listening history...</span>
          </div>
        ) : tracks.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-[var(--bg-surface)] shadow-sunken-sm text-[var(--text-secondary)] mb-5">
              <History className="h-9 w-9 text-[#E07A5F]" />
            </div>
            <h3 className="text-2xl font-bold text-[var(--text-primary)]">
              No listening history yet
            </h3>
            <p className="text-sm text-[var(--text-secondary)] mt-2 max-w-sm">
              Songs you play will appear here automatically so you can jump back in anytime.
            </p>
            <Link
              href="/"
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-[var(--bg-surface)] px-7 py-3 text-sm font-bold text-[var(--text-primary)] shadow-raised-sm active:shadow-sunken-sm hover:scale-105 transition-all cursor-pointer"
            >
              <Compass className="h-4 w-4 text-[#E07A5F]" />
              <span>Discover Music</span>
            </Link>
          </div>
        ) : (
          <TrackTable
            tracks={tracks}
            allTracks={tracks}
            onPlay={(_, index) => setQueue(tracks, index)}
          />
        )}
      </div>
    </div>
  );
}
