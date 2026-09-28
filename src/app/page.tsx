import { GameBoard } from "@/components/game-board";

export default function Home() {
  return (
    <main
      id="top"
      className="mx-auto w-full max-w-6xl flex-1 px-5 py-8 sm:px-8 sm:py-12"
    >
      <GameBoard />
    </main>
  );
}
