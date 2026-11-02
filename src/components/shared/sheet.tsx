"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";

/**
 * El panel que se abre encima del chat.
 *
 * Un solo panel para crear un grupo y para gestionar uno, porque son lo
 * mismo —una lista de pilotos que se nombra o se toca— y porque las dos
 * cosas tienen el mismo cierre: un Escape, una pulsación fuera y una X.
 * Sin un componente aparte, cada panel llevaría su propio Escape y uno
 * de los dos se olvidaría, y entonces un Escape que a veces cierra y a
 * veces no es peor que no tenerlo.
 *
 * El fondo es el propio negro de la página con algo de velo, y no una
 * capa nueva: un modal que tapa el chat entero tiene que decir que el
 * chat sigue ahí detrás, y el velo es lo que lo dice.
 */
export function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closingRef = useRef(false);
  const [isClosing, setIsClosing] = useState(false);

  const closeAndRestoreFocus = useCallback(() => {
    if (closingRef.current) return;

    closingRef.current = true;
    setIsClosing(true);
    closeTimerRef.current = setTimeout(() => {
      onClose();
      previousFocusRef.current?.focus();
    }, 360);
  }, [onClose]);

  /* Escape cierra, igual que en el widget. Un panel que no se puede
     cerrar con el teclado no es un panel, es una pantalla. */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeAndRestoreFocus();
        return;
      }

      if (event.key !== "Tab") return;

      const nodes = panelRef.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (!nodes?.length) return;

      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    previousFocusRef.current = document.activeElement as HTMLElement | null;
    closeButtonRef.current?.focus();
    document.addEventListener("keydown", onKey);

    return () => {
      document.removeEventListener("keydown", onKey);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, [closeAndRestoreFocus]);

  return (
    <div
      className={`achievement-overlay fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto p-4 sm:p-6 ${
        isClosing ? "achievement-overlay-closing" : ""
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheet-title"
      /* Pulsar en el fondo —que es el `div` de fuera, no el panel—
         cierra. Comparar `target` con `currentTarget` es lo que
         distingue «pulsé el velo» de «pulsé dentro del panel» sin
         tener que parar la propagación en cada cosa de dentro. */
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) closeAndRestoreFocus();
      }}
    >
      <div
        ref={panelRef}
        className="achievement-dialog wire relative my-auto max-h-[min(82svh,48rem)] w-full max-w-md overflow-y-auto overscroll-contain p-5"
      >
        <div className="mb-4 flex items-baseline justify-between border-b border-vector-line pb-3">
          <h2 id="sheet-title" className="pixel-case truncate text-vector">{title}</h2>

          <button
            type="button"
            ref={closeButtonRef}
            onClick={closeAndRestoreFocus}
            className="hud -mr-1 shrink-0 cursor-pointer p-1 text-vector-dim transition-colors hover:text-neon"
            aria-label={`Close ${title}`}
          >
            <X size={14} strokeWidth={2} aria-hidden />
          </button>
        </div>

        {children}
      </div>
    </div>
  );
}
