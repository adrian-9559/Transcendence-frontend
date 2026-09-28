import Link from "next/link";

type NavLink = { href: string; label: string; external?: boolean };

const sections: NavLink[] = [
  { href: "/#game", label: "GAME" },
  { href: "/leaderboard", label: "LEADERBOARD" },
  { href: "/achievements", label: "ACHIEVEMENTS" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-vector-line bg-void/95 backdrop-blur">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
        <a href="#top" className="hud shrink-0 glow-text">
          LUNAR LANDER
        </a>

        <div className="flex min-w-0 items-center gap-4 sm:gap-7">
          <nav className="flex min-w-0 items-center gap-5 overflow-x-auto sm:gap-7">
            {sections.map((item) => (
              <a
                key={item.href}
                href={item.href}
                {...(item.external
                  ? { target: "_blank", rel: "noreferrer" }
                  : {})}
                className="hud shrink-0 whitespace-nowrap text-vector-dim transition-colors hover:text-neon"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <Link
            href="/signin"
            className="hud shrink-0 border border-vector-line px-3 py-1.5 text-vector transition-colors hover:border-neon/60 hover:text-neon"
          >
            SIGN IN
          </Link>
        </div>
      </div>
    </header>
  );
}
