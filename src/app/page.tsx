import { HomeScreen } from "@/components/home-screen";

export default function Home() {
  return (
    /* The hero is edge to edge — it is the viewport, not a panel in
       one — so the container that used to wrap everything now wraps
       only the board underneath it. */
    <main id="top" className="flex-1">
      <HomeScreen />
    </main>
  );
}
