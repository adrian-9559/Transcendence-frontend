import { SettingsPanel } from "@/components/settings-panel";

export const metadata = {
  title: "SETTINGS — LUNAR LANDER",
  description:
    "Configure the neon accent color and motion preferences for the vector edition.",
};

export default function SettingsPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 pt-6 pb-10 sm:px-8 sm:pt-8 sm:pb-14">
      {/* El `LOCAL` que iba en la cabecera se ha ido: dónde viven estos
          ajustes ya no es una constante —depende de si hay sesión y de si
          el último cambio ha llegado ya al backend—, y esa respuesta la
          tiene el cliente. La fila STORAGE del panel es la que la dice, y
          duplicarla aquí sería tener dos etiquetas que pueden contradecirse. */}
      <div className="mb-8 flex items-baseline justify-between border-b border-vector-line pb-3">
        <h1 className="hud glow-text">SETTINGS</h1>
      </div>

      <SettingsPanel />
    </main>
  );
}
