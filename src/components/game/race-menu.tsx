"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { PilotMark } from "@/components/profile/pilot-mark";
import {
  connectRacePresence,
  createRace,
  getRaceGuestName,
  getRaceSnapshot,
  joinRace,
  leaveRace,
  queueRace,
  refreshGuestIdentity,
  setRaceGuestName,
  spectateRace,
  useRace,
} from "@/lib/race";

/* ══ Menú de la carrera ══════════════════════════════════════
   Vive DENTRO de la caja del juego (la misma `game-screen__crt` que
   el canvas) y la sustituye mientras no haya `start`: sin Unity
   montado no hay carga que enseñar, y el flujo —CON AMIGOS/ALEATORIO,
   código, lobby— es cosa de la web.

   Los estados de espera (CREANDO, BUSCANDO RIVAL, lobby) los pinta
   el servidor por frames; aquí solo se reflejan. El arranque es
   automático: cuando el servidor manda `start`, `unity-game` monta
   Unity y este menú desaparece solo.

   Estilo: tema neon del proyecto (`hud`, `text-neon`,
   `border-neon/50`), mismos botones que la pausa del juego. La caja
   es cuadrada en móvil vertical (`game-immersive.css`), así que el
   contenido va centrado, apilado y con `overflow-y-auto` de red. */

/** Errores que este cliente conoce de sobra (el 401 del token). */
const ERROR_TEXT: Record<string, string> = {
  UNAUTHORIZED: "SIN SESIÓN — ENTRA PARA JUGAR",
  unauthorized: "SIN SESIÓN — ENTRA PARA JUGAR",
  "rival-left": "EL RIVAL HA SALIDO DE LA SALA",
  "already-in-room": "YA ESTÁS EN UNA SALA O EN COLA",
  "invalid-code": "CÓDIGO NO VÁLIDO (6 CARACTERES)",
  "room-not-found": "NO EXISTE ESA SALA",
  "room-full": "ESA SALA YA ESTÁ LLENA",
  "not-in-room": "LA SALA YA NO EXISTE — VUELVE AL MENÚ",
  "bad-frame": "MENSAJE NO VÁLIDO",
  "server-error": "ERROR DEL SERVIDOR — INTÉNTALO DE NUEVO",
};

const PRIMARY =
  "hud w-full cursor-pointer border-2 border-neon bg-neon px-4 py-4 text-base font-semibold tracking-widest text-void transition-colors hover:bg-void hover:text-neon disabled:cursor-not-allowed disabled:opacity-50";

const SECONDARY =
  "hud w-full cursor-pointer border border-vector-line px-4 py-4 text-base tracking-widest text-vector transition-colors hover:border-neon hover:text-neon disabled:cursor-not-allowed disabled:opacity-50";

const QUIET =
  "hud w-full cursor-pointer border border-vector-line py-2.5 text-[0.75rem] tracking-widest text-vector-dim transition-colors hover:border-neon hover:text-neon";

export function RaceMenu() {
  const race = useRace();
  const { user, status: authStatus } = useAuth();

  /* Sub-vista propia del menú: root (los dos botones) y friends
     (crear/unirse). Vive aquí y no en el estado de la carrera porque
     es navegación local —un error del servidor no debería patearte
     del formulario que estabas rellenando—. */
  const [view, setView] = useState<"root" | "friends">("root");
  const [joinCode, setJoinCode] = useState("");
  const [copied, setCopied] = useState(false);
  /* Sin cuenta se juega como invitado: este nombre es el que ve el
     rival en el lobby. Se guarda al teclear (lo lee la conexión). */
  const [guestName, setGuestName] = useState(() => getRaceGuestName());

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1500);
    return () => window.clearTimeout(timer);
  }, [copied]);

  /* Presencia para el conteo de aleatorio: al abrir el menú el socket
     cuenta en línea (y recibe queue-status) sin entrar en cola. Al
     desmontar solo se cierra si seguimos en idle: en lobby/carrera el
     socket es el de la partida y lo gobierna unity-game. */
  useEffect(() => {
    connectRacePresence();
    return () => {
      const phase = getRaceSnapshot().phase;
      if (phase === "idle") leaveRace();
    };
  }, []);

  const inEntry =
    race.phase === "creating" ||
    race.phase === "joining" ||
    race.phase === "queueing";

  const status = race.connecting
    ? "CONECTANDO…"
    : race.phase === "creating"
      ? "CREANDO SALA…"
      : race.phase === "joining"
        ? race.spectating
          ? "ESPECTANDO…"
          : "UNIÉNDOSE…"
        : "BUSCANDO RIVAL…";

  const cancel = () => {
    leaveRace();
    /* Sin reabrir presencia, ALEATORIO quedaría muerto en este menú
       (el socket de presencia se cerró con la sala). */
    connectRacePresence();
    setView("root");
    setJoinCode("");
  };

  const copy = () => {
    if (!race.code || !navigator.clipboard) return;

    void navigator.clipboard
      .writeText(race.code)
      .then(() => setCopied(true))
      .catch(() => {
        // Sin portapapeles: el código se queda a la vista para teclearlo.
      });
  };

  return (
    <div className="absolute inset-0 z-[4] flex flex-col items-center justify-center gap-4 overflow-y-auto bg-void px-4 py-5 text-center">
      <div className="space-y-1">
        <p className="hud text-[0.55rem] tracking-widest text-vector-dim">
          2 PILOTS · SAME SURFACE
        </p>
        <h2 className="hud glow-text text-lg text-vector sm:text-2xl">
          MULTIPLAYER RACE
        </h2>
      </div>

      {race.error && (
        <p
          role="alert"
          className="hud text-[0.65rem] leading-relaxed tracking-widest text-[#ff3b52]"
        >
          {ERROR_TEXT[race.error] ?? `ERROR — ${race.error}`}
        </p>
      )}

      {/* ── ESTADOS ──────────────────────────────────────────── */}
      {race.phase === "lobby" ? (
        /* Sala creada o unida: los dos pilotos y el código. El
           arranque es automático —en cuanto el servidor tenga los
           dos manda `start` y aquí no se pulsa nada—. */
        <div className="flex w-full max-w-sm flex-col gap-3">
          <div className="grid grid-cols-2 gap-2 sm:gap-3">
            <PlayerCard
              label={race.spectating ? "PILOTO 1" : "TÚ"}
              name={
                race.spectating
                  ? (race.opponent?.name ?? "—")
                  : (user?.name ??
                    (guestName.trim() || race.you?.name || "PILOTO"))
              }
              avatar={race.spectating ? race.opponent?.avatar : user?.avatar}
              avatarUrl={
                race.spectating
                  ? (race.opponent?.avatarUrl ?? null)
                  : (user?.avatarUrl ?? null)
              }
            />
            {!race.spectating && race.opponent ? (
              <PlayerCard
                label="RIVAL"
                name={race.opponent.name}
                avatar={race.opponent.avatar}
                avatarUrl={race.opponent.avatarUrl}
              />
            ) : (
              <div className="flex flex-col items-center justify-center gap-2 border border-dashed border-vector-line px-2 py-3">
                <p className="hud text-[0.55rem] tracking-widest text-vector-dim">
                  {race.spectating ? "PILOTO 2" : "RIVAL"}
                </p>
                <p className="hud blink text-[0.7rem] tracking-widest text-vector-mid">
                  ESPERANDO…
                </p>
              </div>
            )}
          </div>

          {race.code && (
            <div className="border border-neon/50 bg-void/60 px-3 py-2.5">
              <p className="hud text-[0.55rem] tracking-widest text-vector-mid">
                CÓDIGO DE SALA
              </p>
              <div className="mt-1.5 flex items-center justify-center gap-3">
                <span className="hud glow-text text-xl tracking-[0.35em] text-neon sm:text-2xl">
                  {race.code}
                </span>
                <button
                  type="button"
                  onClick={copy}
                  className="hud-chip min-w-[4.5rem] cursor-pointer border border-vector-line px-2 py-1.5 text-[0.6rem] transition-colors hover:border-neon hover:text-neon"
                >
                  {copied ? "COPIADO ✓" : "COPIAR"}
                </button>
              </div>
            </div>
          )}

          <p
            aria-live="polite"
            className="hud text-[0.6rem] leading-relaxed tracking-widest text-vector-mid"
          >
            {race.spectating
              ? "ESPECTANDO EL LOBBY…"
              : race.opponent
                ? "PREPARADOS…"
                : "COMPARTÍE EL CÓDIGO PARA EMPEZAR"}
          </p>

          <button type="button" onClick={cancel} className={QUIET}>
            CANCELAR
          </button>
        </div>
      ) : inEntry ? (
        /* Creando / uniéndose / buscando rival: el servidor manda
           `created`/`joined`/`queued`/`start` y el menú sigue solo. */
        <div className="flex flex-col items-center gap-4" aria-live="polite">
          <p className="hud text-sm tracking-widest text-neon">{status}</p>
          <div aria-hidden className="flex gap-2">
            {[0, 1, 2, 3].map((i) => (
              <span
                key={i}
                className="blink block h-1.5 w-1.5 bg-neon"
                style={{ animationDelay: `${i * 0.22}s` }}
              />
            ))}
          </div>
          <p className="hud max-w-[30ch] text-[0.6rem] leading-relaxed tracking-widest text-vector-mid">
            {race.phase === "queueing"
              ? "EL TERRENO SE SORTEA AL EMPAREJAR"
              : "ABRIENDO CANAL CON EL SERVIDOR"}
          </p>
          <button type="button" onClick={cancel} className={QUIET}>
            CANCELAR
          </button>
        </div>
      ) : view === "root" ? (
        /* Los dos caminos, como botones grandes. */
        <div className="flex w-full max-w-xs flex-col gap-3">
          {!user && authStatus === "unauthenticated" && (
            <div className="flex flex-col gap-2">
              <label
                htmlFor="race-guest-name"
                className="hud text-[0.6rem] tracking-widest text-vector-mid"
              >
                TU NOMBRE DE PILOTO (SIN CUENTA)
              </label>
              <input
                id="race-guest-name"
                value={guestName}
                onChange={(event) => {
                  const value = event.target.value.slice(0, 24);
                  setGuestName(value);
                  setRaceGuestName(value);
                }}
                onBlur={() => refreshGuestIdentity()}
                maxLength={24}
                autoComplete="off"
                spellCheck={false}
                placeholder="PILOTO"
                className="hud w-full border border-vector-line bg-void px-3 py-2.5 text-center text-base tracking-widest text-neon outline-none placeholder:text-vector-dim focus:border-neon"
              />
            </div>
          )}
          <button
            type="button"
            onClick={() => setView("friends")}
            className={PRIMARY}
          >
            CON AMIGOS
          </button>
          <button
            type="button"
            disabled={race.queueOnline < 1}
            onClick={() => {
              setView("root");
              queueRace();
            }}
            className={SECONDARY}
          >
            ALEATORIO
          </button>
          <p className="hud text-[0.6rem] leading-relaxed tracking-widest text-vector-mid">
            {race.queueOnline < 1
              ? "SIN PILOTOS EN LÍNEA — NO SE PUEDE BUSCAR PARTIDA"
              : race.queueOnline < 2
                ? "SOLO TÚ EN LÍNEA — ESPERARÁS EN COLA HASTA QUE ENTRE UN RIVAL"
                : `${race.queueOnline} EN LÍNEA · ${race.queueWaiting} EN COLA`}
          </p>
          <p className="hud text-[0.6rem] leading-relaxed tracking-widest text-vector-mid">
            SAME TERRAIN · LAND CLEAN TO SCORE · ONE CRASH ENDS IT
          </p>
        </div>
      ) : (
        /* CREAR SALA o UNIRSE con código. */
        <div className="flex w-full max-w-xs flex-col gap-3">
          <button
            type="button"
            onClick={() => createRace()}
            className={PRIMARY}
          >
            CREAR SALA
          </button>

          <div className="flex items-center gap-3">
            <span aria-hidden className="h-px flex-1 bg-vector-line" />
            <span className="hud text-[0.6rem] tracking-widest text-vector-dim">
              O
            </span>
            <span aria-hidden className="h-px flex-1 bg-vector-line" />
          </div>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              joinRace(joinCode);
            }}
            className="flex flex-col gap-2"
          >
            <label
              htmlFor="race-code"
              className="hud text-[0.6rem] tracking-widest text-vector-mid"
            >
              CÓDIGO DE SALA
            </label>
            <input
              id="race-code"
              value={joinCode}
              onChange={(event) =>
                setJoinCode(
                  event.target.value
                    .toUpperCase()
                    .replace(/[^A-Z0-9]/g, "")
                    .slice(0, 6),
                )
              }
              maxLength={6}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="······"
              className="hud w-full border border-vector-line bg-void px-3 py-2.5 text-center text-lg tracking-[0.35em] text-neon outline-none placeholder:text-vector-dim focus:border-neon"
            />
            <button
              type="submit"
              disabled={joinCode.length < 6}
              className={SECONDARY}
            >
              UNIRSE
            </button>
            <button
              type="button"
              disabled={joinCode.length < 6}
              onClick={() => spectateRace(joinCode)}
              className={SECONDARY}
            >
              VER COMO ESPECTADOR
            </button>
          </form>

          <button
            type="button"
            onClick={() => setView("root")}
            className={QUIET}
          >
            VOLVER
          </button>
        </div>
      )}
    </div>
  );
}

/** Retrato de un piloto en el lobby: avatar (o foto) y nombre. */
function PlayerCard({
  label,
  name,
  avatar,
  avatarUrl,
}: {
  label: string;
  name: string;
  avatar: unknown;
  avatarUrl: string | null;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2.5 border border-neon/50 bg-void/60 px-2.5 py-3 text-left">
      <PilotMark avatar={avatar} avatarUrl={avatarUrl} size={40} />
      <div className="min-w-0">
        <p className="hud text-[0.5rem] tracking-widest text-vector-dim">
          {label}
        </p>
        <p className="hud truncate text-[0.8rem] tracking-widest text-neon">
          {name}
        </p>
      </div>
    </div>
  );
}
