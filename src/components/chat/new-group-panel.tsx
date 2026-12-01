"use client";

import { useEffect, useState } from "react";
import { Users } from "lucide-react";
import { PilotMark } from "@/components/profile/pilot-mark";
import { Sheet } from "@/components/shared/sheet";
import { createGroup } from "@/lib/groups";
import { loadCircle } from "@/lib/friends";
import type { Pilot } from "@/lib/social-wire";

/**
 * Crear un grupo, desde el chat.
 *
 * Vive aquí y no en la pantalla de amigos porque el sitio donde se
 * empieza una conversación es el chat —es donde se mira la lista de
 * conversaciones y donde se echa de menos un grupo que no existe— y no
 * la pantalla de amigos, que es para amistades de dos.
 *
 * El flujo es el de WhatsApp y no el de la pantalla vieja: se elige la
 * gente y se le pone nombre, y al crear el grupo la conversación se
 * abre sola. No hay lista de grupos que administrar aquí; eso vive en
 * el panel del grupo, al que se llega desde su propia cabecera.
 */

const MAX_NAME = 50;

const primaryButton =
  "hud cursor-pointer border border-neon px-3 py-1.5 text-neon transition-colors " +
  "hover:bg-neon hover:text-void disabled:cursor-not-allowed " +
  "disabled:border-vector-line disabled:text-vector-off";

export function NewGroupPanel({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  /** Se llama con el id del grupo recién creado, para abrir su hilo. */
  onCreated: (groupId: string) => void;
}) {
  /* `null` mientras no hay respuesta: una lista vacía es «no tienes
     amigos» y esto es «todavía no lo sé». La misma distinción de la
     pantalla de amigos. */
  const [friends, setFriends] = useState<Pilot[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;

    void loadCircle().then(
      (circle) => {
        if (live) setFriends(circle.friends);
      },
      () => {
        if (live) setFriends([]);
      },
    );

    return () => {
      live = false;
    };
  }, []);

  const toggle = (id: string) => {
    setPicked((all) => {
      const next = new Set(all);

      if (next.has(id)) next.delete(id);
      else next.add(id);

      return next;
    });
  };

  const trimmed = name.trim();
  const ready = trimmed.length > 0 && trimmed.length <= MAX_NAME && picked.size > 0;

  const submit = async () => {
    if (!ready || busy) return;

    setBusy(true);
    setProblem(null);

    try {
      const group = await createGroup(trimmed, [...picked]);

      /* Un `null` es «el backend no confirmó el grupo»: no se abre nada
         y se deja el formulario lleno para reintentar. */
      if (!group) {
        setProblem("The group could not be created");
        setBusy(false);
        return;
      }

      onCreated(group.id);
    } catch (error) {
      setProblem(
        error instanceof Error && error.message ? error.message : "Something went wrong",
      );
      setBusy(false);
    }
  };

  return (
    <Sheet title="NEW GROUP" onClose={onClose}>
      {problem && (
        <p
          role="alert"
          className="hud mb-4 border border-alert/50 bg-alert/10 px-3 py-2.5 text-alert-soft"
        >
          {problem}
        </p>
      )}

      <label className="sr-only" htmlFor="new-group-name">
        Group name
      </label>
      <input
        id="new-group-name"
        type="text"
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder="Group name"
        autoComplete="off"
        /* El mismo tope que `createGroupSchema`. Con esto el nombre no
           llega nunca a ser rechazado por el backend, y el campo no
           enseña un texto que luego no se guarda. */
        maxLength={MAX_NAME}
        aria-describedby="new-group-count"
        className="pixel-case w-full border border-vector-line bg-transparent px-3 py-2.5 text-vector normal-case outline-none placeholder:text-vector-off focus:border-neon/60"
      />

      <p
        id="new-group-count"
        className="hud mt-1.5 flex items-baseline justify-between text-[0.5625rem] text-vector-mid"
      >
        <span>
          {friends === null
            ? "LOADING PILOTS…"
            : friends.length === 0
              ? "YOU NEED A FRIEND FIRST — A GROUP IS AT LEAST TWO PILOTS"
              : "WHO JOINS"}
        </span>
        {name.trim().length > MAX_NAME - 12 && (
          <span className={name.trim().length >= MAX_NAME ? "text-alert" : undefined}>
            {name.trim().length} / {MAX_NAME}
          </span>
        )}
      </p>

      {friends !== null && friends.length > 0 && (
        <ul className="mt-2 flex max-h-56 flex-wrap gap-1.5 overflow-y-auto">
          {friends.map((pilot) => {
            const on = picked.has(pilot.id);

            return (
              <li key={pilot.id}>
                <button
                  type="button"
                  onClick={() => toggle(pilot.id)}
                  aria-pressed={on}
                  className={`hud flex cursor-pointer items-center gap-1.5 border px-2 py-1.5 text-[0.625rem] transition-colors ${
                    on
                      ? "border-neon bg-neon text-void"
                      : "border-vector-line text-vector-dim hover:border-neon/60 hover:text-neon"
                  }`}
                >
                  <PilotMark avatar={pilot.avatar} avatarUrl={pilot.avatarUrl} hue={pilot.hue} size={18} />
                  {pilot.name}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <button
        type="button"
        onClick={submit}
        disabled={!ready || busy}
        className={`${primaryButton} mt-4 flex items-center gap-1.5`}
      >
        <Users size={13} strokeWidth={2} aria-hidden />
        {busy ? "CREATING…" : "CREATE GROUP"}
      </button>
    </Sheet>
  );
}
