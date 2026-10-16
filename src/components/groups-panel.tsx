"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LogOut, UserPlus, UserX, Users } from "lucide-react";
import { PilotMark } from "@/components/pilot-mark";
import {
  addGroupMember,
  createGroup,
  loadGroups,
  removeGroupMember,
} from "@/lib/groups";
import type { Group, Pilot } from "@/lib/social-wire";

/**
 * Los grupos, en la pantalla de amigos.
 *
 * Aquí es donde se crean y donde se gestiona quién está dentro, y no
 * en el chat: el chat es para hablar, y aquí lo que hay es una lista
 * de gente. Un grupo es exactamente eso —una lista de gente con un
 * nombre—, así que la pantalla que ya sabe hacer listas de gente es la
 * que debe hacerlo, y no una segunda pantalla con las mismas reglas.
 *
 * ── POR QUÉ NO HAY SOLICITUDES ─────────────────────────────────
 * Porque en el backend no las hay: `POST /api/groups/:id/members` mete
 * a alguien dentro y ya está, y no hay nada que aceptar. Si esto
 * guardara un estado de «invitado, esperando», ese estado no
 * existiría en ninguna parte más y sería mentira en cuanto se
 * recargara la página.
 *
 * ── POR QUÉ SOLO SE INVITA A AMIGOS ────────────────────────────
 * Porque son los que ya se conocen por su nombre y por su cara. El
 * backend admite cualquier UUID —y no exige amistad, solo coincidir en
 * el grupo—, así que esta pantalla es más conservadora que él: aquí no
 * hay forma de buscar a alguien a quien no eres amigo. No es una
 * limitación del backend, es que el buscador de arriba es el de la
 * amistad, y usarlo para algo distinto promete una cosa que no es.
 */

const MAX_NAME = 50;
const MAX_MEMBERS = 50;

const quietButton =
  "hud cursor-pointer border border-vector-line px-3 py-1.5 text-vector-dim " +
  "transition-colors hover:border-alert/60 hover:text-alert " +
  "disabled:cursor-not-allowed disabled:border-vector-line disabled:text-vector-off";

/* Como `quietButton` pero sin el borde de alarma: es lo mismo que hace
   un amigo —quitar a alguien de una lista— y no lo que hace el
   botón de «salir», que sí saca a alguien de algo. Dos botones con el
   mismo color y distinto peligro son dos botones que no se distinguen
   hasta que es tarde. */
const softButton =
  "hud cursor-pointer border border-vector-line px-3 py-1.5 text-vector-dim " +
  "transition-colors hover:border-neon/60 hover:text-neon " +
  "disabled:cursor-not-allowed disabled:border-vector-line disabled:text-vector-off";

const primaryButton =
  "hud cursor-pointer border border-neon px-3 py-1.5 text-neon transition-colors " +
  "hover:bg-neon hover:text-void disabled:cursor-not-allowed " +
  "disabled:border-vector-line disabled:text-vector-off";

const linkButton =
  "hud border border-vector-line px-3 py-1.5 text-vector-dim transition-colors " +
  "hover:border-neon/60 hover:text-neon";

export function GroupsPanel({ friends, me }: { friends: Pilot[]; me: string | null }) {
  /* `null` mientras no hay respuesta, como en el resto del proyecto:
     una lista vacía es «no tienes grupos» y esto es «todavía no lo
     sé». */
  const [groups, setGroups] = useState<Group[] | null>(null);

  /* Un fallo de red, que no es lo mismo que una lista vacía. Vive
     aparte porque son dos estados distintos: la lista puede estar bien
     y el aviso ser de hace un minuto. */
  const [problem, setProblem] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set());

  /* De qué grupo está abierta la lista de invitados. Uno solo, y no un
     `Set`: abrir dos a la vez en una columna estrecha mete dos listas
     de seis nombres encima la una de la otra, y nadie las lee. */
  const [inviting, setInviting] = useState<string | null>(null);

  const refresh = useCallback(() => {
    void loadGroups().then(
      setGroups,
      () => {
        setGroups([]);
        setProblem("Groups could not be loaded. Reload to try again.");
      },
    );
  }, []);

  useEffect(refresh, [refresh]);

  /* Los que ya están en marcha. Son DOS cosas y por eso hay dos
     estructuras: el `Set` del `ref` es el que decide —se escribe en el
     acto, así que un segundo clic ve que ya hay una en marcha— y el del
     estado es el que se pinta. Igual que en la pantalla de amigos. */
  const inflight = useRef<Set<string>>(new Set());
  const [busy, setBusy] = useState<ReadonlySet<string>>(() => new Set());

  const run = useCallback(
    async (key: string, action: () => Promise<unknown>) => {
      if (inflight.current.has(key)) return;

      inflight.current.add(key);
      setBusy(new Set(inflight.current));
      setProblem(null);

      try {
        await action();
        refresh();
      } catch (error) {
        setProblem(
          error instanceof Error && error.message ? error.message : "Something went wrong",
        );
      } finally {
        inflight.current.delete(key);
        setBusy(new Set(inflight.current));
      }
    },
    [refresh],
  );

  /* Un grupo se puede quitar a alguien que no es amigo, así que quien
     se puede invitar NO sale de la lista de amigos: el backend acepta
     cualquier UUID. Sale de la lista de AMIGOS porque es lo que esta
     pantalla tiene, y por eso un piloto que entra por un enlace y no
     es amigo se puede quitar pero no añadir con esta pantalla. */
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

  const submit = (event: React.FormEvent) => {
    event.preventDefault();

    if (!ready) return;

    void run("create", async () => {
      await createGroup(trimmed, [...picked]);

      /* El formulario se vacía SOLO si el alta ha funcionado: `run`
         escribe el aviso si falla, y dejar el nombre escrito y los
         pilotos elegidos al lado del error es lo que deja volver a
         pulsar sin tener que reconstruirlo. */
      setName("");
      setPicked(new Set());
    });
  };

  return (
    <section className="wire p-5 sm:p-6">
      <div className="mb-4 flex items-baseline justify-between border-b border-vector-line pb-3">
        <h2 className="hud text-vector">GROUPS</h2>
        <span className="hud text-vector-mid">{groups ? String(groups.length).padStart(2, "0") : "··"}</span>
      </div>

      {problem && (
        <p
          role="alert"
          className="hud mb-4 border border-alert/50 bg-alert/10 px-3 py-2.5 text-alert-soft"
        >
          {problem}
        </p>
      )}

      {/* ── crear ────────────────────────────────────────────── */}
      <form onSubmit={submit} className="mb-5 border border-vector-line p-4">
        <label className="sr-only" htmlFor="group-name">
          Group name
        </label>
        <input
          id="group-name"
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Group name"
          autoComplete="off"
          /* El mismo tope que `createGroupSchema`. Con esto el nombre no
             llega nunca a ser rechazado por el backend, y el campo no
             enseña un texto que luego no se guarda. */
          maxLength={MAX_NAME}
          aria-describedby="group-name-count"
          className="pixel-case w-full border border-vector-line bg-transparent px-3 py-2.5 text-vector normal-case outline-none placeholder:text-vector-off focus:border-neon/60"
        />

        <p
          id="group-name-count"
          className="hud mt-1.5 flex items-baseline justify-between text-[0.5625rem] text-vector-mid"
        >
          <span>
            {friends.length === 0
              ? "YOU NEED A FRIEND FIRST — A GROUP IS AT LEAST TWO PILOTS"
              : "PICK WHO JOINS"}
          </span>
          {name.trim().length > MAX_NAME - 12 && (
            <span className={name.trim().length >= MAX_NAME ? "text-alert" : undefined}>
              {name.trim().length} / {MAX_NAME}
            </span>
          )}
        </p>

        {friends.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-1.5">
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
                    <PilotMark avatar={pilot.avatar} hue={pilot.hue} size={18} />
                    {pilot.name}
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <button
          type="submit"
          disabled={!ready || busy.has("create")}
          className={`${primaryButton} mt-3 flex items-center gap-1.5`}
        >
          <Users size={13} strokeWidth={2} aria-hidden />
          {busy.has("create") ? "CREATING…" : "CREATE GROUP"}
        </button>
      </form>

      {/* ── los grupos ───────────────────────────────────────── */}
      {groups === null ? (
        <ul aria-busy="true">
          {[0, 1].map((row) => (
            <li key={row} className="flex items-center gap-3 py-3">
              <span className="pilot-mark-skeleton" />
              <span className="flex-1 space-y-2">
                <span className="chat-line-skeleton w-32" />
                <span className="chat-line-skeleton w-48" />
              </span>
            </li>
          ))}
        </ul>
      ) : groups.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-10 text-center">
          <Users size={26} className="text-vector-off" aria-hidden />
          <p className="hud text-vector-dim">NO GROUPS YET</p>
          <p className="pixel-case font-normal normal-case leading-relaxed tracking-normal text-vector-mid">
            A group is a channel for a few pilots at once. Name it above, pick who joins and
            it shows up in the chat.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-vector-line">
          {groups.map((group) => (
            <GroupRow
              key={group.id}
              group={group}
              me={me}
              candidates={friends.filter((pilot) => !group.members.some((m) => m.id === pilot.id))}
              busy={busy}
              inviting={inviting === group.id}
              onToggleInvite={() => setInviting((all) => (all === group.id ? null : group.id))}
              onAdd={(userId) =>
                run(`add:${group.id}:${userId}`, () => addGroupMember(group.id, userId))
              }
              onRemove={(userId) =>
                run(`rm:${group.id}:${userId}`, () => removeGroupMember(group.id, userId))
              }
            />
          ))}
        </ul>
      )}
    </section>
  );
}

/** Un grupo: quién está dentro, y lo que se puede hacer con esa lista. */
function GroupRow({
  group,
  me,
  candidates,
  busy,
  inviting,
  onToggleInvite,
  onAdd,
  onRemove,
}: {
  group: Group;
  me: string | null;
  /** Los amigos que NO están dentro. */
  candidates: Pilot[];
  busy: ReadonlySet<string>;
  inviting: boolean;
  onToggleInvite: () => void;
  onAdd: (userId: string) => void;
  onRemove: (userId: string) => void;
}) {
  const full = group.members.length >= MAX_MEMBERS;

  return (
    <li className="py-3">
      <div className="flex items-center gap-3">
        <span className="group-mark" style={{ "--pilot": "38px" } as React.CSSProperties} aria-hidden>
          <Users size={19} strokeWidth={1.75} />
        </span>

        <div className="min-w-0 flex-1">
          <p className="pixel-case truncate text-vector">{group.name}</p>
          <p className="hud mt-0.5 text-[0.625rem] text-vector-mid">
            {group.members.length} {group.members.length === 1 ? "PILOT" : "PILOTS"}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {/* Un enlace de verdad y no un `router.push`: con el botón
              derecho se abre en otra pestaña, que es lo que se espera
              de algo que lleva a otra pantalla. El `?with=` es el mismo
              para un grupo que para un piloto —un id de la lista—, así
              que no hace falta un parámetro aparte. */}
          <a href={`/chat?with=${encodeURIComponent(group.id)}`} className={linkButton}>
            CHAT
          </a>

          <button
            type="button"
            onClick={onToggleInvite}
            disabled={candidates.length === 0 || full}
            className={softButton}
            aria-expanded={inviting}
            aria-label={
              candidates.length === 0
                ? `Everyone you can invite is already in ${group.name}`
                : `Invite another pilot to ${group.name}`
            }
          >
            <UserPlus size={13} strokeWidth={2} aria-hidden />
          </button>

          {/* Salir es la misma acción que sacar a alguien —«quitar a
              alguien del grupo», con el UUID propio—, y por eso el
              rótulo lo dice: un piloto que quiere dejar de participar
              no debería tener que buscar «salir» entre botones que
              dicen «sacar». */}
          <button
            type="button"
            onClick={() => me && onRemove(me)}
            disabled={!me || busy.has(`rm:${group.id}:${me ?? ""}`)}
            className={quietButton}
            aria-label={`Leave ${group.name}`}
          >
            <LogOut size={13} strokeWidth={2} aria-hidden />
          </button>
        </div>
      </div>

      {/* Los miembros con su salida. Cada uno es una fila entera —el
          nombre, la cara y la X— y no una etiqueta con una cruz dentro:
          un botón dentro de un botón no se puede pulsar con el
          teclado ni con el dedo sin pelearse con el de fuera. */}
      <ul className="mt-2 flex flex-wrap gap-1.5 pl-0">
        {group.members.map((pilot) => {
          const key = `rm:${group.id}:${pilot.id}`;

          return (
            <li key={pilot.id} className="flex items-center gap-1.5 border border-vector-line py-1 pr-1 pl-2">
              <PilotMark avatar={pilot.avatar} hue={pilot.hue} size={18} />
              <span className="pixel-case max-w-32 truncate text-[0.625rem] text-vector-mid">
                {pilot.id === me ? "YOU" : pilot.name}
              </span>
              <button
                type="button"
                onClick={() => onRemove(pilot.id)}
                disabled={busy.has(key)}
                className="hud cursor-pointer p-1 text-vector-off transition-colors hover:text-alert disabled:cursor-not-allowed disabled:text-vector-off"
                aria-label={`Take ${pilot.id === me ? "yourself" : pilot.name} out of ${group.name}`}
              >
                <UserX size={11} strokeWidth={2} aria-hidden />
              </button>
            </li>
          );
        })}
      </ul>

      {inviting && (
        <ul className="mt-2 flex flex-wrap gap-1.5 border border-vector-line p-3">
          {candidates.map((pilot) => {
            const key = `add:${group.id}:${pilot.id}`;

            return (
              <li key={pilot.id}>
                <button
                  type="button"
                  onClick={() => onAdd(pilot.id)}
                  disabled={busy.has(key)}
                  className="hud flex cursor-pointer items-center gap-1.5 border border-vector-line px-2 py-1.5 text-[0.625rem] text-vector-dim transition-colors hover:border-neon/60 hover:text-neon disabled:cursor-not-allowed disabled:text-vector-off"
                >
                  <PilotMark avatar={pilot.avatar} hue={pilot.hue} size={18} />
                  {pilot.name}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}