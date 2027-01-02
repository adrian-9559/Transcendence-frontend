"use client";
import { useLanguage } from "@/components/i18n/language-provider";

import { useCallback, useEffect, useRef, useState } from "react";
import { LogOut, Trash2, UserX } from "lucide-react";
import { PilotMark } from "@/components/profile/pilot-mark";
import { Sheet } from "@/components/shared/sheet";
import {
  addGroupMember,
  deleteGroup,
  loadGroups,
  removeGroupMember,
} from "@/lib/groups";
import { loadCircle } from "@/lib/friends";
import type { Group, Pilot } from "@/lib/social-wire";

/**
 * Gestionar UN grupo, desde la cabecera de su hilo.
 *
 * Es el panel de «info del grupo» de WhatsApp: quién está dentro, a
 * quién se puede echar y cómo se sale. Vive en el chat porque el grupo
 * es una conversación y no una fila de la pantalla de amigos —que es
 * donde estaba antes—.
 *
 * ── QUIÉN PUEDE QUÉ ────────────────────────────────────────────
 * Solo el creador —`adminId`— puede expulsar y borrar. El backend es
 * quien decide de verdad; aquí solo se OCULTA lo que no toca, y se
 * oculta por el único dato que hay: el `adminId` que manda el grupo.
 * Si el backend no lo manda, nadie parece admin y esos botones no
 * salen. Ver `docs/BACKEND-PEDIDO.md` §2.
 */

const MAX_MEMBERS = 50;

const quietButton =
  "hud cursor-pointer border border-vector-line px-3 py-1.5 text-vector-dim " +
  "transition-colors hover:border-alert/60 hover:text-alert " +
  "disabled:cursor-not-allowed disabled:border-vector-line disabled:text-vector-off";

const softButton =
  "hud cursor-pointer border border-vector-line px-3 py-1.5 text-vector-dim " +
  "transition-colors hover:border-neon/60 hover:text-neon " +
  "disabled:cursor-not-allowed disabled:border-vector-line disabled:text-vector-off";

const dangerButton =
  "hud cursor-pointer border border-alert px-3 py-1.5 text-alert transition-colors " +
  "hover:bg-alert hover:text-void disabled:cursor-not-allowed " +
  "disabled:border-vector-line disabled:text-vector-off";

export function GroupPanel({
  groupId,
  me,
  onClose,
  onChanged,
  onGone,
}: {
  groupId: string;
  me: string | null;
  onClose: () => void;
  /** Lo que pasa en la lista del chat: alguien entró o salió. */
  onChanged: () => void;
  /** El grupo ya no es tuyo —lo has dejado o lo has borrado—: hay que
      quitarlo de la lista y dejar de tenerlo abierto. */
  onGone: () => void;
}) {
  const { t, tm } = useLanguage();
  const [group, setGroup] = useState<Group | null>(null);
  const [friends, setFriends] = useState<Pilot[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  /* Los que ya están en marcha, con el mismo ref+estado de siempre: el
     `ref` decide y el estado se pinta. */
  const inflight = useRef<Set<string>>(new Set());
  const [busy, setBusy] = useState<ReadonlySet<string>>(() => new Set());

  const refresh = useCallback(() => {
    void loadGroups().then(
      (all) => setGroup(all.find((found) => found.id === groupId) ?? null),
      () => setGroup(null),
    );
  }, [groupId]);

  useEffect(refresh, [refresh]);

  useEffect(() => {
    void loadCircle().then(
      (circle) => setFriends(circle.friends),
      () => setFriends([]),
    );
  }, []);

  /* Si el grupo desaparece después de haberse cargado —lo has dejado,
     o lo han borrado— el panel ya no tiene sentido y se cierra. Sin
     esto, salir del grupo desde su propio panel dejaría un «LOADING…»
     colgado para siempre, que es peor que no tener panel. */
  const seenGroup = useRef(false);

  useEffect(() => {
    if (group !== null) {
      seenGroup.current = true;
    } else if (seenGroup.current) {
      onClose();
    }
  }, [group, onClose]);

  const run = useCallback(
    async (key: string, action: () => Promise<unknown>) => {
      if (inflight.current.has(key)) return;

      inflight.current.add(key);
      setBusy(new Set(inflight.current));
      setProblem(null);

      try {
        await action();
        refresh();
        onChanged();
      } catch (error) {
        setProblem(
          error instanceof Error && error.message ? error.message : t("api.somethingWrong"),
        );
      } finally {
        inflight.current.delete(key);
        setBusy(new Set(inflight.current));
      }
    },
    [refresh, onChanged, t],
  );

  /* Mientras no llega el grupo no hay nada que gestionar. Se enseña el
     rótulo y no un panel vacío, porque un panel sin nombre no dice si
     está cargando o si el grupo ha desaparecido. */
  if (!group) {
    return (
      <Sheet title={t("chat.group")} onClose={onClose}>
        <p className="hud text-vector-mid">{t("chat.loading")}</p>
      </Sheet>
    );
  }

  const isAdmin = me !== null && group.adminId === me;
  const candidates = (friends ?? []).filter(
    (pilot) => !group.members.some((member) => member.id === pilot.id),
  );
  const full = group.members.length >= MAX_MEMBERS;

  const remove = (userId: string) =>
    run(`rm:${groupId}:${userId}`, () => removeGroupMember(groupId, userId));

  /* Salir es, para quien sale, lo mismo que borrarlo: el grupo deja de
     estar en su lista. Por eso avisa igual que `destroy`; sin esto el
     chat seguía con el grupo elegido y en el móvil se quedaba en «NO
     CONVERSATION OPEN» sin forma de volver a la lista. */
  const leave = () =>
    me &&
    run(`leave:${groupId}`, async () => {
      await removeGroupMember(groupId, me);
      onGone();
    });

  const add = (userId: string) =>
    run(`add:${groupId}:${userId}`, () => addGroupMember(groupId, userId));

  const destroy = () =>
    run(`del:${groupId}`, async () => {
      await deleteGroup(groupId);
      onGone();
    });

  return (
    <Sheet title={group.name} onClose={onClose}>
      {problem && (
        <p
          role="alert"
          className="hud mb-4 border border-alert/50 bg-alert/10 px-3 py-2.5 text-alert-soft"
        >
          {tm(problem)}
        </p>
      )}

      <p className="hud mb-2 text-[0.625rem] text-vector-mid">
        {t("chat.members", { n: group.members.length })}
      </p>

      <ul className="flex flex-col gap-1.5">
        {group.members.map((pilot) => {
          const owner = pilot.id === group.adminId;
          const kick = isAdmin && pilot.id !== me;
          const key = `rm:${groupId}:${pilot.id}`;

          return (
            <li
              key={pilot.id}
              className="flex items-center gap-2.5 border border-vector-line px-2.5 py-1.5"
            >
              <PilotMark avatar={pilot.avatar} avatarUrl={pilot.avatarUrl} hue={pilot.hue} size={24} />
              <span className="pixel-case min-w-0 flex-1 truncate text-[0.6875rem] text-vector">
                {pilot.id === me ? t("chat.you") : pilot.name}
              </span>

              {owner && (
                <span className="hud-chip shrink-0 border border-neon/40 px-1.5 py-0.5 text-neon">
                  {t("chat.admin")}
                </span>
              )}

              {kick && (
                <button
                  type="button"
                  onClick={() => remove(pilot.id)}
                  disabled={busy.has(key)}
                  className="hud cursor-pointer p-1 text-vector-off transition-colors hover:text-alert disabled:cursor-not-allowed disabled:text-vector-off"
                  aria-label={t("chat.removeFromGroup", { name: pilot.name, group: group.name })}
                >
                  <UserX size={12} strokeWidth={2} aria-hidden />
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {/* Invitar: los amigos que todavía no están dentro. */}
      {full ? (
        <p className="hud mt-4 text-[0.625rem] text-vector-mid">
          {t("chat.groupFull", { n: MAX_MEMBERS })}
        </p>
      ) : candidates.length > 0 ? (
        <div className="mt-4">
          <p className="hud mb-2 text-[0.625rem] text-vector-mid">{t("chat.addMember")}</p>
          <ul className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
            {candidates.map((pilot) => {
              const key = `add:${groupId}:${pilot.id}`;

              return (
                <li key={pilot.id}>
                  <button
                    type="button"
                    onClick={() => add(pilot.id)}
                    disabled={busy.has(key)}
                    className="hud flex cursor-pointer items-center gap-1.5 border border-vector-line px-2 py-1.5 text-[0.625rem] text-vector-dim transition-colors hover:border-neon/60 hover:text-neon disabled:cursor-not-allowed disabled:text-vector-off"
                  >
                    <PilotMark avatar={pilot.avatar} avatarUrl={pilot.avatarUrl} hue={pilot.hue} size={18} />
                    {pilot.name}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <p className="hud mt-4 text-[0.625rem] text-vector-mid">
          {t("chat.everyoneIn")}
        </p>
      )}

      {/* Salir y borrar. Salir es de cualquiera que esté dentro; borrar
          es del creador, y pide confirmación porque no tiene vuelta. */}
      <div className="mt-4 flex flex-col gap-2 border-t border-vector-line pt-3">
        {isAdmin && (
          confirming ? (
            <div className="flex flex-wrap items-center gap-2">
              <p className="hud min-w-0 flex-1 text-[0.625rem] text-alert">
                {t("chat.deleteGroupConfirm")}
              </p>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                className={softButton}
              >
                {t("race.cancel")}
              </button>
              <button
                type="button"
                onClick={destroy}
                disabled={busy.has(`del:${groupId}`)}
                className={`${dangerButton} flex items-center gap-1.5`}
              >
                <Trash2 size={13} strokeWidth={2} aria-hidden />
                {busy.has(`del:${groupId}`) ? t("chat.deleting") : t("chat.delete")}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className={`${quietButton} flex items-center justify-center gap-1.5`}
            >
              <Trash2 size={13} strokeWidth={2} aria-hidden />
              {t("chat.deleteGroup")}
            </button>
          )
        )}

        <button
          type="button"
          onClick={leave}
          disabled={!me || busy.has(`leave:${groupId}`)}
          className={`${quietButton} flex items-center justify-center gap-1.5`}
        >
          <LogOut size={13} strokeWidth={2} aria-hidden />
          {t("chat.leaveGroup")}
        </button>
      </div>
    </Sheet>
  );
}
