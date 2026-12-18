"use client";
import { useLanguage } from "@/components/i18n/language-provider";

import { useEffect, useState } from "react";
import { Check, MessageSquare, Search, Users } from "lucide-react";
import { PilotMark } from "@/components/profile/pilot-mark";
import { Sheet } from "@/components/shared/sheet";
import { createGroup } from "@/lib/groups";
import { loadCircle } from "@/lib/friends";
import type { Pilot } from "@/lib/social-wire";

/**
 * Mensaje nuevo, desde el «+» de MESSAGES.
 *
 * Una sola puerta para las dos cosas, como en Discord: se elige a quién
 * escribir, y lo que se elige decide qué se crea. Con UNA persona se abre
 * su chat —que ya existe en la lista, porque cada amigo tiene el suyo—;
 * con DOS o más, el botón pasa a «crear grupo» y aparece el nombre.
 *
 * El nombre es opcional: si se deja vacío, el grupo se llama como sus
 * miembros. El backend sí lo exige (de 1 a 50 letras), y por eso el
 * nombre por defecto se recorta al mismo tope.
 */

const MAX_NAME = 50;

const primaryButton =
  "hud cursor-pointer border border-neon bg-neon px-4 py-2.5 text-void transition-colors " +
  "hover:bg-transparent hover:text-neon disabled:cursor-not-allowed " +
  "disabled:border-vector-line disabled:bg-transparent disabled:text-vector-off";

/** «Bravo, Echo y Golf» → el nombre que lleva un grupo sin nombre. */
function defaultName(pilots: Pilot[]): string {
  const names = pilots.map((pilot) => pilot.name);
  const joined = names.join(", ");
  return joined.length <= MAX_NAME ? joined : `${joined.slice(0, MAX_NAME - 1)}…`;
}

export function NewMessagePanel({
  onClose,
  onOpen,
}: {
  onClose: () => void;
  /**
   * Abre la conversación elegida: la de un amigo (`isNew` falso) o la
   * del grupo recién creado (`isNew` verdadero, hay que recargar la lista).
   */
  onOpen: (id: string, isNew: boolean) => void;
}) {
  const { t, tm } = useLanguage();
  /* `null` mientras no hay respuesta: una lista vacía es «no tienes
     amigos» y esto es «todavía no lo sé». */
  const [friends, setFriends] = useState<Pilot[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [name, setName] = useState("");
  /* En el orden en que se eligieron: es el orden del nombre por defecto. */
  const [picked, setPicked] = useState<string[]>([]);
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
    setPicked((all) => (all.includes(id) ? all.filter((one) => one !== id) : [...all, id]));
  };

  const chosen = picked
    .map((id) => friends?.find((pilot) => pilot.id === id))
    .filter((pilot): pilot is Pilot => Boolean(pilot));
  const isGroup = chosen.length >= 2;

  const wanted = filter.trim().toLowerCase();
  const shown = (friends ?? []).filter(
    (pilot) => wanted.length === 0 || pilot.name.toLowerCase().includes(wanted),
  );

  const submit = async () => {
    if (chosen.length === 0 || busy) return;

    /* Una persona: su chat ya está en la lista, solo hay que abrirlo. */
    if (!isGroup) {
      onOpen(chosen[0].id, false);
      return;
    }

    setBusy(true);
    setProblem(null);

    try {
      const group = await createGroup(name.trim() || defaultName(chosen), picked);

      /* Un `null` es «el backend no confirmó el grupo»: no se abre nada
         y se deja la selección hecha para reintentar. */
      if (!group) {
        setProblem(t("api.groupNotCreated"));
        setBusy(false);
        return;
      }

      onOpen(group.id, true);
    } catch (error) {
      setProblem(
        error instanceof Error && error.message ? error.message : t("api.somethingWrong"),
      );
      setBusy(false);
    }
  };

  return (
    <Sheet title={t("chat.newMessageTitle")} onClose={onClose}>
      {problem && (
        <p
          role="alert"
          className="hud mb-4 border border-alert/50 bg-alert/10 px-3 py-2.5 text-alert-soft"
        >
          {tm(problem)}
        </p>
      )}

      {friends !== null && friends.length === 0 ? (
        <p className="pixel-case py-6 text-center font-normal normal-case leading-relaxed tracking-normal text-vector-mid">
          {t("chat.addFriendFirst")}
        </p>
      ) : (
        <>
          <label className="sr-only" htmlFor="new-message-filter">
            {t("chat.findFriend")}
          </label>
          <div className="relative">
            <Search
              size={15}
              strokeWidth={2}
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-vector-off"
            />
            <input
              id="new-message-filter"
              type="search"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder={t("chat.findFriend")}
              autoComplete="off"
              spellCheck={false}
              className="pixel-case w-full border border-vector-line bg-transparent py-2.5 pr-3 pl-9 text-vector normal-case outline-none placeholder:text-vector-off focus:border-neon/60"
            />
          </div>

          <ul
            className="mt-2 max-h-64 divide-y divide-vector-line overflow-y-auto"
            aria-busy={friends === null}
          >
            {friends === null
              ? [0, 1, 2].map((row) => (
                  <li key={row} className="flex items-center gap-3 py-2.5">
                    <span className="block size-[30px] shrink-0 bg-vector-line" />
                    <span className="block h-2 w-28 bg-vector-line" />
                  </li>
                ))
              : shown.map((pilot) => {
                  const on = picked.includes(pilot.id);

                  return (
                    <li key={pilot.id}>
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={on}
                        onClick={() => toggle(pilot.id)}
                        className={`flex w-full cursor-pointer items-center gap-3 px-1 py-2.5 text-left transition-colors hover:bg-neon/5 ${
                          on ? "bg-neon/10" : ""
                        }`}
                      >
                        <PilotMark
                          avatar={pilot.avatar}
                          avatarUrl={pilot.avatarUrl}
                          hue={pilot.hue}
                          size={30}
                        />
                        <span className="pixel-case min-w-0 flex-1 truncate text-vector">
                          {pilot.name}
                        </span>
                        <span
                          aria-hidden
                          className={`flex size-5 shrink-0 items-center justify-center border transition-colors ${
                            on ? "border-neon bg-neon text-void" : "border-vector-dim"
                          }`}
                        >
                          {on && <Check size={13} strokeWidth={3} />}
                        </span>
                      </button>
                    </li>
                  );
                })}
            {friends !== null && shown.length === 0 && (
              <li className="hud py-4 text-[0.625rem] text-vector-mid">{t("chat.nobodyName")}</li>
            )}
          </ul>

          {/* El nombre solo aparece cuando ya es un grupo: con una persona
              no hay nada que nombrar, y un campo de más es ruido. */}
          {isGroup && (
            <>
              <label className="sr-only" htmlFor="new-group-name">
                {t("chat.groupName")}
              </label>
              <input
                id="new-group-name"
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={t("chat.groupNameOptional")}
                autoComplete="off"
                maxLength={MAX_NAME}
                className="pixel-case mt-4 w-full border border-vector-line bg-transparent px-3 py-2.5 text-vector normal-case outline-none placeholder:text-vector-off focus:border-neon/60"
              />
            </>
          )}

          <button
            type="button"
            onClick={submit}
            disabled={chosen.length === 0 || busy}
            className={`${primaryButton} mt-4 flex w-full items-center justify-center gap-2`}
          >
            {isGroup ? (
              <>
                <Users size={14} strokeWidth={2} aria-hidden />
                {busy ? t("chat.creating") : t("chat.createGroup", { n: chosen.length + 1 })}
              </>
            ) : (
              <>
                <MessageSquare size={14} strokeWidth={2} aria-hidden />
                {t("chat.openChat")}
              </>
            )}
          </button>
        </>
      )}
    </Sheet>
  );
}
