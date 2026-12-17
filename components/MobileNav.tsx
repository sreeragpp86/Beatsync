"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Search, History, Heart } from "lucide-react";
import { useLikesStore } from "@/stores/useLikesStore";

export function MobileNav() {
  const pathname = usePathname();
  const { likedTrackIds } = useLikesStore();

  const navItems = [
    {
      href: "/",
      label: "Home",
      icon: Home,
      isActive: pathname === "/",
    },
    {
      href: "/search",
      label: "Search",
      icon: Search,
      isActive: pathname === "/search",
    },
    {
      href: "/history",
      label: "History",
      icon: History,
      isActive: pathname === "/history",
    },
    {
      href: "/liked",
      label: "Liked",
      icon: Heart,
      isActive: pathname === "/liked",
      badgeCount: likedTrackIds.length,
    },
  ];

  return (
    <nav
      aria-label="Mobile Navigation"
      className="fixed bottom-0 left-0 right-0 z-40 flex md:hidden items-center justify-around bg-[var(--bg-surface)] shadow-raised px-4 py-2 select-none"
      style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
    >
      {navItems.map((item) => {
        const Icon = item.icon;
        const isActive = item.isActive;

        return (
          <Link
            key={item.href}
            href={item.href}
            className={`group relative flex flex-col items-center justify-center flex-1 py-1.5 rounded-xl transition-all duration-200 cursor-pointer ${
              isActive
                ? "shadow-sunken-sm text-[var(--text-primary)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <div className="relative">
              <Icon
                className={`h-5 w-5 transition-transform duration-200 group-hover:scale-110 ${
                  isActive ? "text-[var(--text-primary)] stroke-[2.5]" : ""
                }`}
              />
              {Boolean(item.badgeCount && item.badgeCount > 0) && (
                <span className="absolute -top-1.5 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#E07A5F] px-1 text-[10px] font-bold text-white shadow-sm">
                  {item.badgeCount}
                </span>
              )}
            </div>

            <span
              className={`text-[11px] font-semibold mt-1 tracking-tight ${
                isActive ? "text-[var(--text-primary)] font-bold" : "text-[var(--text-secondary)]"
              }`}
            >
              {item.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

export default MobileNav;
