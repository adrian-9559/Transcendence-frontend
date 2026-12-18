"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Menu, X } from "lucide-react";
import {
  FriendsIcon,
  GamepadIcon,
  PersonIcon,
  SlidersIcon,
  TrophyIcon,
} from "@/components/shared/pixel-icons";
import { useAuth } from "@/components/auth/auth-provider";
import { Watcher } from "@/components/shared/eye-tracker";
import { useSettings } from "@/components/settings/settings-provider";
import { useLanguage } from "@/components/i18n/language-provider";

type Item = { key: string; label: string; href: string; icon: ReactNode };

/* El toque de cada marca en RGB: apagadas van en blanco y negro y se
   encienden al ACERCARSE, no solo encima —con la misma caída que la
   lupa, para que el color llegue con el cursor—. La sección activa
   arde entera. El ojo no toca: sus colores son la cara de la cuenta.
   Mando naranja fuego, copa oro pickup, social verde en línea,
   ajustes violeta sistema. */
const MARK_TOUCH: Record<string, [number, number, number]> = {
  game: [0xff, 0x7a, 0x1a],
  leaderboard: [0xff, 0xd2, 0x1f],
  social: [0x4d, 0xff, 0x4d],
  settings: [0x9d, 0x4d, 0xff],
};

/* El blanco apagado del que parten: el texto del cuerpo, que es lo
   que hereda el glyph sin tocarlo nadie. */
const MARK_BASE: [number, number, number] = [0xf2, 0xfe, 0xff];

/** Mezcla el blanco base hacia el toque de la marca según `glow`
    (0 apagado, 1 encendido). Sin marca o sin luz no hay estilo que
    poner, y se devuelve nada para no pisar la hoja. */

/** Pages that hang off the profile: the dock marks them as YOU. */
const PROFILE_PAGES = ["/matches", "/achievements"];

function touchOf(key: string, glow: number): string | undefined {
  const mark = MARK_TOUCH[key];
  if (!mark || glow <= 0) return undefined;
  const t = Math.min(1, glow);
  const at = (i: number) =>
    Math.round(MARK_BASE[i] + (mark[i] - MARK_BASE[i]) * t);
  return `rgb(${at(0)}, ${at(1)}, ${at(2)})`;
}

/* ══ the marks ═════════════════════════════════════════════
   Built inside the component rather than at module scope: the
   account's mark is the eye tracker, and that reads shape and
   eyes out of the settings store, which is not available at
   module level. */
function useDockItems(): Item[] {
  const { t } = useLanguage();
  const { eyeShape, eyeLook, avatarColor } = useSettings();
  /* `isSignedIn`, no `user`: lo que decide aquí es qué marca se dibuja,
     y para eso basta con saber si hay sesión. Además es el valor
     optimista —la pista de la cookie—, así que el icono ya es el
     correcto en el primer fotograma y no cambia al llegar la
     confirmación del servidor. */
  const { isSignedIn } = useAuth();

  return [
    { key: "game", label: t("nav.game"), href: "/game", icon: <GamepadIcon size={20} /> },
    { key: "leaderboard", label: t("nav.ranking"), href: "/leaderboard", icon: <TrophyIcon size={20} /> },
    {
      key: "you",
      label: t("nav.you"),
      href: isSignedIn ? "/profile" : "/signin",
      /* Two marks for one item, and the split is the session. With
         one open the account is the eye tracker; with none, it is
         the plain person every other app uses — a face that
         follows the cursor is a reward for having signed in, and
         having nothing to sign in with should not look like a
         reward.

         `within` names the region the tracker reacts to — the
         header — because the default would be its own 34px frame,
         where the eyes would only move when the cursor was already
         touching it.

         `reach` is that mark's own, for the same reason and then
         some. Measured off the header it comes out at sixty pixels
         — the header is tall enough to be a bar and not a box —
         and sixty pixels is a hard snap: the eyes are at full
         deflection before the cursor has cleared the next item
         along, so a sweep across the dock reads as the face
         flicking to each side rather than following you. Five
         hundred and twenty spreads the whole turn across the bar's
         width, so the gaze arrives gradually and is aimed at you
         by the time you reach either end. */
      icon: isSignedIn ? (
        <div data-theme={avatarColor} className="grid place-items-center">
          <Watcher size={26} frameSize={34} shape={eyeShape} eyes={eyeLook} within="header" reach={520} />
        </div>
      ) : (
        <PersonIcon size={20} />
      ),
    },
    ...(isSignedIn
      ? [
          /* Los amigos y el chat eran dos marcas; ahora son una. La
             pantalla es la misma para los dos —la lista de
             conversaciones a la izquierda, el panel a la derecha— y
             lo que cambia es qué hay en ese panel: el hilo de una
             conversación, o la gestión de amistades desde la entrada
             fija de la lista. Un enlace a cada cosa desde el dock
             hacía falta cuando eran dos páginas; ya no lo es. */
          { key: "social" as const, label: t("nav.social"), href: "/chat", icon: <FriendsIcon size={20} /> },
        ]
      : []),
    { key: "settings", label: t("nav.settings"), href: "/settings", icon: <SlidersIcon size={20} /> },
  ];
}

function MobileNavigation({
  items,
  activeKey,
  pathname,
}: {
  items: Item[];
  activeKey: string;
  pathname: string;
}) {
  const { t } = useLanguage();
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  const open = openedOn === pathname;
  const trigger = useRef<HTMLButtonElement | null>(null);
  const panel = useRef<HTMLElement | null>(null);
  const closeButton = useRef<HTMLButtonElement | null>(null);

  const close = useCallback((restoreFocus = true) => {
    setOpenedOn(null);
    if (restoreFocus) trigger.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButton.current?.focus();
    const desktop = window.matchMedia("(min-width: 640px)");
    const onBreakpoint = (event: MediaQueryListEvent) => {
      if (event.matches) close(false);
    };
    desktop.addEventListener("change", onBreakpoint);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        close();
        return;
      }

      if (event.key !== "Tab") return;

      const focusable = panel.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      );
      if (!focusable?.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
      desktop.removeEventListener("change", onBreakpoint);
    };
  }, [open, close]);

  const dialog = open && typeof document !== "undefined"
    ? createPortal(
        <div
          className="mobile-nav-overlay"
          role="presentation"
          onPointerDown={(event) => {
            if (event.target === event.currentTarget) close(false);
          }}
        >
          <aside
            id="mobile-navigation-panel"
            ref={panel}
            className="mobile-nav-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mobile-navigation-title"
          >
            <div className="mb-6 flex items-center justify-between border-b border-vector-line pb-4">
              <div>
                <p className="hud-chip text-neon">VECTOR ARCADE</p>
                <h2 id="mobile-navigation-title" className="hud mt-2 text-vector">
                  {t("nav.navigation")}
                </h2>
              </div>
              <button
                ref={closeButton}
                type="button"
                onClick={(event) => close(event.detail === 0)}
                aria-label={t("nav.closeMenu")}
                className="flex size-11 shrink-0 items-center justify-center border border-vector-line text-vector transition-colors hover:border-neon hover:text-neon"
              >
                <X size={19} aria-hidden="true" />
              </button>
            </div>

            <nav aria-label={t("nav.main")} className="flex flex-col gap-2">
              {items.filter((item) => item.key !== "you").map(({ key, label, icon, href }) => {
                const active = key === activeKey;
                return (
                  <Link
                    key={key}
                    href={href}
                    aria-current={active ? "page" : undefined}
                    onClick={(event) => {
                      if (active) close(event.detail === 0);
                    }}
                    className={`mobile-nav-link ${active ? "mobile-nav-link-active" : ""}`}
                  >
                    <span className="mobile-nav-icon" aria-hidden="true">
                      {icon}
                    </span>
                    <span className="hud">{label}</span>
                  </Link>
                );
              })}
            </nav>
          </aside>
        </div>,
        document.body,
      )
    : null;
  const profileItem = items.find((item) => item.key === "you");
  const pageTitle: string = {
    "/game": t("nav.page.game"),
    "/leaderboard": t("nav.page.ranking"),
    "/profile": t("nav.page.profile"),
    "/matches": t("nav.page.matches"),
    "/signin": t("nav.page.signin"),
    "/chat": t("nav.page.chat"),
    "/settings": t("nav.page.settings"),
    "/achievements": t("nav.page.achievements"),
    "/friends": t("nav.page.friends"),
  }[pathname] ?? t("nav.page.game");
  return (
    <>
      <div className="mobile-nav-actions">
        <button
          ref={trigger}
          type="button"
          className="mobile-nav-toggle"
          aria-label={open ? t("nav.closeMenu") : t("nav.openMenu")}
          aria-expanded={open}
          onClick={() => (open ? close() : setOpenedOn(pathname))}
        >
          {open ? <X size={19} aria-hidden="true" /> : <Menu size={19} aria-hidden="true" />}
        </button>
        <span className="mobile-nav-page-title hud-chip">{pageTitle}</span>
        {profileItem && pathname !== "/profile" && (
          <Link
            href={profileItem.href}
            className={`mobile-profile-button ${activeKey === "you" ? "mobile-profile-button-active" : ""}`}
            aria-label={profileItem.href === "/signin" ? t("nav.openSignin") : t("nav.openProfile")}
            aria-current={activeKey === "you" ? "page" : undefined}
          >
            <span aria-hidden="true">{profileItem.icon}</span>
          </Link>
        )}
      </div>
      {dialog}
    </>
  );
}

/* ══ dock, distance based magnification ═══════════════════
   Scale falls off with distance from the cursor rather than
   applying only to the hovered item, which is what stops it
   reading as a row of buttons that happen to grow. */

export function MagnifyingDock({
  /* what the glyph under the cursor grows to */
  magnify = 1.32,
  /* how many neighbours either side feel it. This is the knob
     that decides whether the dock reads as a row of buttons
     that happen to grow or as a sheet being pushed up from
     underneath — at 0 it is the former, and no amount of
     magnification rescues it. One is where the swell stops
     reading as a crowd: the item under the cursor does the
     work and the one either side only leans in. */
  spread = 1,
  /* how far the nearest glyph rises out of the bar */
  lift = 8,
  /* the name that appears over whatever is under the cursor */
  labels = true,
}: {
  magnify?: number;
  spread?: number;
  lift?: number;
  labels?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { reduceMotion } = useSettings();
  const DOCK = useDockItems();
  const [hover, setHover] = useState<number | null>(null);

  /* Al cambiar de página se suelta lo que hubiera debajo del cursor:
     el layout persiste y con él este estado, así que sin esto la lupa
     se quedaba encendida en la marca vieja hasta mover un píxel el
     ratón —y con dos marcas encendidas (la vieja magnificada y la
     nueva activa) parecía que la selección no había cambiado—. Sin
     evento no se sabe dónde está el puntero, así que null es la
     verdad hasta el próximo movimiento. Diferido un fotograma porque
     el setState no va síncrono en el cuerpo. */
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setHover(null);
    });

    return () => cancelAnimationFrame(id);
  }, [pathname]);

  /* The magnification is an inline transform this component writes
     from JS, so no stylesheet rule can switch it off — it has to
     read the same setting the rest of the page does and flatten
     itself instead. */
  const zoom = reduceMotion ? 1 : magnify;
  const rise = reduceMotion ? 0 : lift;

  /* Which item is marked active is read off the URL rather than kept
     in state. The dock does the routing, so the pathname is already
     the truth; holding a copy of it would leave the dot pointing at
     the old page after a back button or a link typed by hand, and it
     would need an effect to stay in step. GAME's href carries a hash
     and so has no pathname to match — it is the fallback, which is
     the same item the dock opens on.

     `/matches` and `/achievements` live under the profile (VIEW ALL
     opens them, «← PROFILE» goes back), so they mark YOU too. */
  const active = PROFILE_PAGES.some((page) => pathname.startsWith(page))
    ? "you"
    : DOCK.find((item) => {
      const base = item.href.split("#")[0];
      return base !== "/" && pathname.startsWith(base);
    })?.key ?? DOCK[0].key;

  /* ── THE BAR READS THE POINTER, THE ITEMS DO NOT ─────────
     Each item used to carry its own onMouseEnter, which fails
     on a touch screen twice over. A mouse event is the smaller
     half of it — the real problem is that a touch is captured
     to whatever it started on, so sliding a finger along the
     dock keeps sending every event to the first icon you
     landed on and nothing else ever learns the finger arrived.

     One handler on the bar, and the index comes from where the
     pointer is: the nearest item centre to the pointer's x.
     Measured rather than derived from the index, because the
     items are not all the same width once one of them is
     magnified — the geometry moves as you sweep, which is
     exactly what makes a dock a dock, and an arithmetic guess
     would lag it. */
  const bar = useRef<HTMLElement | null>(null);
  const down = useRef(false);
  /* set when a finger has already chosen on lift, so the click
     the browser sends afterwards — aimed at whichever item the
     touch STARTED on, which is not the one it ended over — does
     not undo the choice. A mouse never sets it. */
  const chose = useRef(false);

  /* ── a pinch is not a pointer ─────────────────────────────
     Chrome and Firefox report a trackpad pinch as wheel events
     with ctrlKey set, precisely so a page can tell it from a
     scroll. Safari does not: it sends its own non-standard
     gesture events and moves the pointer while the gesture runs.
     Either way the magnification has to stand down, because
     during a pinch the pointer's reported position is not where
     the cursor is — and `at` takes the nearest item, so bad
     coordinates do not produce no hover, they produce a confident
     hover on whichever edge item they happen to be closest to.
     That is the fan popping out on the wrong cell, and it is why
     it only ever showed up in Safari. */
  const zooming = useRef(false);

  const at = (clientX: number, clientY: number) => {
    const el = bar.current;
    const items = el?.querySelectorAll(".gdock-item");
    if (!el || !items?.length) return null;

    const frame = el.getBoundingClientRect();
    const slack = 8;

    /* off the bar vertically, there is nothing to magnify */
    if (clientY < frame.top - slack || clientY > frame.bottom + slack) {
      return null;
    }

    /* and off either end of the row. Without this the loop below
       always returns an answer: the nearest centre to a point
       beyond the last item is the last item, so a pointer that is
       not over the dock at all still lights it up — confidently,
       and on the wrong cell. */
    const first = items[0].getBoundingClientRect();
    const last = items[items.length - 1].getBoundingClientRect();
    if (clientX < first.left - slack || clientX > last.right + slack) {
      return null;
    }

    let best = 0;
    let gap = Infinity;
    items.forEach((node, i) => {
      const b = node.getBoundingClientRect();
      const d = Math.abs(clientX - (b.left + b.width / 2));
      if (d < gap) { gap = d; best = i; }
    });
    return best;
  };

  /* Crossing onto a glyph, not hovering one: a sound on hover
     fires on every pixel of a sweep. Quiet, floored, and
     pitched by position so running along the dock is a scale. */
  const to = (i: number | null) => {
    setHover(i);
  };

  const choose = (i: number) => {
    const item = DOCK[i];
    if (item.key === active) return;
    router.push(item.href);
  };

  const track = (e: React.PointerEvent) => {
    if (zooming.current) return;
    /* a mouse magnifies on hover, the way it always did; a
       finger has to be down, or the bar would answer a scroll
       passing over it */
    if (e.pointerType !== "mouse" && !down.current) return;
    to(at(e.clientX, e.clientY));
  };

  /* ── stand down while a pinch is running ───────────────────
     Two signals for one gesture, because no single one covers
     both engines. `wheel` with ctrlKey is the documented way
     Chrome and Firefox mark a trackpad pinch. Safari does not
     use it: it sends its own `gesturestart`/`gestureend`, which
     are in no standard, hence the augmentation at the foot of
     this file. A gesture that never reports its end — the hand
     coming off the trackpad mid-pinch — is released by the quiet
     timer instead, so the dock cannot get stuck disarmed. */
  useEffect(() => {
    let quiet: ReturnType<typeof setTimeout> | undefined;

    const suspend = () => {
      zooming.current = true;
      setHover(null);
    };

    const pinch = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      suspend();
      clearTimeout(quiet);
      quiet = setTimeout(() => {
        zooming.current = false;
      }, 160);
    };

    const begin = () => suspend();
    const finish = () => {
      clearTimeout(quiet);
      zooming.current = false;
    };

    window.addEventListener("wheel", pinch, { passive: true });
    window.addEventListener("gesturestart", begin);
    window.addEventListener("gestureend", finish);

    return () => {
      clearTimeout(quiet);
      window.removeEventListener("wheel", pinch);
      window.removeEventListener("gesturestart", begin);
      window.removeEventListener("gestureend", finish);
    };
  }, []);

  return (
    <>
      <MobileNavigation items={DOCK} activeKey={active} pathname={pathname} />
      <nav
        className="gdock inline-flex relative items-end gap-1.5 px-2.5 pt-2.5 pb-4 text-vector [touch-action:pan-y] sm:gap-3 sm:px-[18px]"
        aria-label="Dock"
        ref={bar}
      /* ── CAPTURE PHASE, and no pointer capture ───────────
         Two different things with confusingly similar names.

         The phase is capture because each item stops
         pointerdown propagating — it has to, or the wall card
         behind it treats a press on the dock as a press on the
         card. Bubbling handlers here never ran: measured, the
         magnification sat on item 0 through a full sweep.
         Capture runs top-down, before the child can stop it.

         What this does NOT do is call setPointerCapture. The
         touch is already captured to the item it began on
         whether we ask or not, and those events reach here
         with their real coordinates, which is all this needs.
         Capturing on the bar as well would retarget the click
         and take it from the item — breaking the mouse to fix
         the finger. */
        onPointerDownCapture={(e) => {
          down.current = true;
        /* ── disarmed HERE, not by the click ────────────────
           `chose` used to be cleared by the click it was meant
           to swallow, which assumes a click always follows a
           touch. It does not: a finger that lands on one item
           and lifts over another is a drag, and a browser is
           entitled to send no click at all. Measured — the flag
           stayed armed and ate the next real mouse click, so
           the dock ignored the first thing you pressed after
           any touch sweep. Cleared at the start of the next
           gesture instead, which is true whatever the browser
           decided to do with the last one. */
          chose.current = false;
          if (!zooming.current) to(at(e.clientX, e.clientY));
        }}
        onPointerMoveCapture={track}
      /* ── and the touch has to CHOOSE something ────────────
         With the bar holding the capture the button underneath
         never gets its click, so the lift is where a finger
         picks: whichever item it came to rest over. A mouse is
         untouched by this — it still clicks the button. */
        onPointerUpCapture={(e) => {
          if (down.current && e.pointerType !== "mouse") {
            const i = zooming.current ? null : at(e.clientX, e.clientY);
            if (i !== null) {
              chose.current = true;
              choose(i);
            }
          }
          down.current = false;
          if (e.pointerType !== "mouse") to(null);
        }}
        onPointerCancelCapture={() => { down.current = false; to(null); }}
        onPointerLeave={() => { if (!down.current) to(null); }}
      >
        {DOCK.map(({ key, label, icon }, i) => {
        const d = hover === null ? 99 : Math.abs(i - hover);
        /* A raised cosine over the reach, rather than the three
           hand-picked steps this used to carry. Those could not
           be made adjustable without also picking every
           intermediate value by hand, and a curve is what the
           effect was always imitating: 1 under the cursor,
           easing to 0 at the edge of the reach, and flat zero
           past it. */
        const f =
          d > spread ? 0 : (1 + Math.cos((Math.PI * d) / (spread + 1))) / 2;
        const scale = 1 + (zoom - 1) * f;
        /* La luz es la cercanía o estar en casa: la activa arde entera
           aunque el ratón ande lejos. */
        const glow = active === key ? 1 : f;
        const lit = touchOf(key, glow);
          return (
            <button
            key={key}
            type="button"
            className="gdock-item"
            aria-label={label}
            aria-current={active === key ? "page" : undefined}
            data-near={d <= 1 ? d : undefined}
            data-active={active === key}
            /* Crossing onto a glyph, not hovering one: a sound
               on hover fires on every pixel of a mouse sweep.
               Quiet, floored, and pitched by position so
               running along the dock is a scale. */
            onClick={() => {
              /* the lift already chose — see `chose` */
              if (chose.current) return;
              choose(i);
            }}
            onPointerDown={(e) => e.stopPropagation()}
            >
            {/* the glyph magnifies, not the button. Scaling the
                whole item dragged the dot and the label along
                with it — the label ended up 15px further from
                the bar purely as a side effect of the zoom.

                The label carries the same transform, so the word
                rises with the mark instead of being left behind
                under it. Measured, that costs nothing: the glyph
                box is 34px around a 26px ball, which leaves the
                label 13px of daylight under the mark, and the
                glyph's own lift gives it more rather than less.

                What it must NOT do is scale about its bottom edge,
                which is the origin the glyph uses — that would
                push the word down into the row the dots sit in. It
                grows about its own middle instead, so the two
                come forward together without either dragging the
                bar. */}
            <span
              className="gdock-glyph"
              style={{
                transform: `translateY(${-rise * f}px) scale(${scale})`,
                ...(lit ? { color: lit } : null),
              }}
            >
              {icon}
            </span>
            <span className="gdock-dot" data-on={active === key} />
            {labels && (
              <span
                className="gdock-label"
                data-on={hover === i}
                style={{ transform: `translateY(${-rise * f}px) scale(${scale})` }}
              >
                {label}
              </span>
            )}
            </button>
          );
        })}
      </nav>
    </>
  );
}

/* WebKit's pinch gestures. Not in any standard and not in
   lib.dom, so the three names the dock listens for are declared
   here rather than cast at each call site. */
declare global {
  interface WindowEventMap {
    gesturestart: Event;
    gesturechange: Event;
    gestureend: Event;
  }
}
