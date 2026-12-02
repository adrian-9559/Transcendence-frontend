import type { ReactNode } from "react";

const pagePanelClasses = "wire p-4 sm:min-h-[32rem] sm:p-6";

export function PageShell({
  children,
  className = "",
  framed = true,
}: {
  children: ReactNode;
  className?: string;
  framed?: boolean;
}) {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className={`${framed ? "wire" : ""} mx-auto w-full max-w-6xl flex-none bg-void px-4 pt-3 pb-10 sm:px-8 sm:pt-4 sm:pb-14 ${className}`}
    >
      {children}
    </main>
  );
}

export function PagePanel({
  children,
  className = "",
  compact = false,
}: {
  children: ReactNode;
  className?: string;
  compact?: boolean;
}) {
  return (
    <section className={`${compact ? "wire p-4 sm:p-6" : pagePanelClasses} ${className}`}>
      {children}
    </section>
  );
}
