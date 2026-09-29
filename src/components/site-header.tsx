import { MagnifyingDock } from "@/components/magnifying-dock";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 py-4">
      <div className="mx-auto flex w-full max-w-6xl justify-center px-5 sm:px-8">
        <MagnifyingDock />
      </div>
    </header>
  );
}
