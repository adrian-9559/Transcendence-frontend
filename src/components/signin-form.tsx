"use client";

import { useActionState, useState, type ReactNode } from "react";
import { Check, Eye, EyeOff, type LucideIcon } from "lucide-react";
import { registerAction, signInAction, type SignInState } from "@/app/actions/auth";
import { EMAIL_MAX_LENGTH } from "@/lib/input-validation";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PASSWORD_PATTERN,
  PASSWORD_REQUIREMENTS,
  PASSWORD_RULES,
  passwordHint,
  satisfiesRule,
} from "@/lib/password";

/**
 * El formulario de entrada y de alta, en la misma pantalla.
 *
 * Es un Client Component porque usa `useActionState`: de ahí salen las
 * dos cosas que el enunciado pide —el estado de carga, que es el tercer
 * valor que devuelve el hook y viene gratis con `pending`, y el error,
 * que la Action devuelve como estado en vez de lanzar. Ninguna de las
 * dos necesita que el componente lleve la cuenta por su cuenta.
 *
 * Un solo componente y no dos con un `if` en la página porque las dos
 * pestañas comparten casi todo: mismo correo, misma contraseña, mismo
 * aviso de error. Duplicarlo daría dos sitios donde arreglar el mismo
 * problema, y el inevitable síntoma de esa clase de error es un
 * registro arreglado que sigue fallando al entrar.
 *
 * La página que lo contiene es un Server Component y le pasa `next`
 * desde la query string. Leerla aquí con `useSearchParams` obligaría a
 * envolver el formulario en `<Suspense>` solo para no romper el
 * prerenderizado, y no compensa por un parámetro.
 */

/* La cara de `hud` —tamaño, interletraje, peso— pero NO su mayúscula
   forzada. `hud` lleva `text-transform: uppercase`, y dentro de un campo
   eso no decora: borra la caja. Se escribe `Luna` y se ve `LUNA`, se
   escribe `luna` y se ve exactamente lo mismo, así que la mayúscula de la
   contraseña deja de poder comprobarse justo donde hay que comprobarla.
   El `text-transform` no altera el valor que se envía —solo lo pintado—,
   pero lo que se ve es lo único que tiene quien está escribiendo para
   saber qué ha escrito.

   Es el mismo waiver que ya se concede al compositor del chat
   (`composerClass`, en chat.tsx): allí el mensaje son palabras de otro,
   y aquí son las tuyas. Un correo escrito en minúscula tiene que seguir
   pareciendo escrito en minúscula. */
const inputClass =
  "pixel-case w-full normal-case border border-vector-line bg-transparent px-3 py-2.5 text-vector outline-none transition-colors focus:border-neon/70 disabled:opacity-50";

/* El estado inicial de `useActionState`. Va aquí y no en el archivo de
   la Action porque ese archivo es "use server", y un "use server" solo
   puede exportar funciones async: un objeto—even este— rompe la
   compilación. */
const IDLE: SignInState = { intent: "signin", error: null, notice: null };

/**
 * El contenedor con el que se abre y se cierra un bloque de campos del
 * alta.
 *
 * Se montan siempre y se animan con `grid-template-rows`, en vez de
 * aparecer y desaparecer de la función de componentes. La alternativa
 * —`{register && ...}`— desmonta el input al cambiar de pestaña, y eso
 * tira lo que el navegador tenía autocompletado: quien viene de escribir
 * su nombre y se equivoca de botón lo pierde. `disabled` en los campos
 * mantiene lo plegado fuera del envío y fuera del tab order, que es lo
 * que evita que un login se lleve por delante un `name` a medio escribir.
 */
function Slide({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <div
      className={`grid transition-[grid-template-rows] duration-500 ease-out ${
        open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
      }`}
    >
      <div className="overflow-hidden">
        <div
          className={`transition-all duration-500 ease-out ${
            open ? "translate-y-0 opacity-100" : "-translate-y-2 opacity-0"
          }`}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

/**
 * El ojito que destapa la contraseña.
 *
 * Sin `type="button"` esto sería un `submit` que no lo parece: el valor
 * por defecto de un `<button>` dentro de un `<form>` es `submit`, así que
 * el primer pinchazo en el ojito mandaría el formulario entero —con la
 * contraseña a medio escribir— al backend. De ahí el `type` explícito.
 *
 * Va dentro del mismo `<label>` que el input, pero como hermano y no
 * anidado: dentro del label el clic en cualquier punto se traduce en
 * "enfoca el control", y un `<button>` no es un control etiquetable, así
 * que anidarlo rompe la asociación y el navegador avisa por consola.
 * Como hermano, el `htmlFor` del label sigue apuntando al input y el
 * ojito recibe su propio clic sin ambigüedad.
 */
function RevealToggle({
  shown,
  onToggle,
  inputId,
  tabIndex,
  disabled,
}: {
  shown: boolean;
  onToggle: () => void;
  inputId: string;
  /** Igual que el input al que acompaña: `-1` mientras el bloque está plegado. */
  tabIndex?: number;
  /** El input de confirmación queda `disabled` al entrar, y su botón también. */
  disabled?: boolean;
}) {
  const Icon: LucideIcon = shown ? EyeOff : Eye;

  return (
    <button
      type="button"
      onClick={onToggle}
      tabIndex={tabIndex ?? 0}
      disabled={disabled}
      /* `aria-pressed` y no un `aria-label` que ya lo diga todo: es el
         mismo control en los dos estados, así que lo que cambia es si
         está pulsado, no qué botón es. El `title` sí cambia, porque el
         tooltip es lo único que se lee al llegar con el ratón. */
      aria-pressed={shown}
      aria-controls={inputId}
      title={shown ? "Hide password" : "Show password"}
      className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center text-vector-dim transition-colors hover:text-neon focus-visible:text-neon"
    >
      <Icon size={18} strokeWidth={2} aria-hidden />
      <span className="sr-only">{shown ? "Hide password" : "Show password"}</span>
    </button>
  );
}

export function SignInForm({ next }: { next: string }) {
  const [register, setRegister] = useState(false);
  /* Lo que hay escrito en la contraseña, solo para pintar los requisitos.
     El campo no es controlado —no lleva `value`— a propósito: el DOM es
     el dueño del valor y esto es su espejo. Un input controlado pelea con
     los gestores de contraseñas, que escriben en el campo por su cuenta y
     no siempre pasan por el estado de React; el síntoma sería un
     formulario que se queda en "Password is required" con el campo
     claramente lleno. */
  const [password, setPassword] = useState("");
  /* Un booleano por campo y no uno compartido: son dos contraseñas
     distintas, y quien escribe la primera para copiarla en la segunda
     necesita poder tapar una y ver la otra al mismo tiempo. */
  const [shown, setShown] = useState({ password: false, confirm: false });
  /* La Action que corresponde a la pestaña activa. El hook la recibe en
     cada render, así que cambiar de pestaña cambia la que se ejecuta;
     el estado que dejó la anterior se queda ahí —no hay forma de
     resetearlo—, y por eso los avisos se enseñan solo cuando
     `state.intent` es el de la pestaña a la vista. */
  const [state, formAction, pending] = useActionState<SignInState, FormData>(
    register ? registerAction : signInAction,
    IDLE,
  );
  const intent = register ? "register" : "signin";
  const mine = state.intent === intent;

  return (
    <>
      <h1 className="hud glow-text">
        {register ? "CREATE ACCOUNT" : "SIGN IN"}
      </h1>
      <p className="hud mt-2 text-vector-mid">
        {register ? "NEW PILOT ACCOUNT" : "PILOT ACCOUNT"}
      </p>

      <form className="mt-6" action={formAction} autoComplete="on">
      <input type="hidden" name="next" value={next} />

      {/* El orden es el que se lee de arriba abajo: nombre, correo,
          contraseña y su confirmación. La confirmación va debajo de la
          contraseña y no en un bloque aparte por encima porque es la que
          se escribe mirando la de al lado. */}
      <Slide open={register}>
        {/* El backend guarda este campo como `name`; `username` era
            el nombre del input, que no es el del contrato, y por eso
            la Action nunca encontraba el valor. */}
        <label className="mt-5 block space-y-2">
          <span className="hud text-vector-dim">USERNAME</span>
          <input
            name="name"
            type="text"
            required={register}
            maxLength={50}
            autoComplete="nickname"
            tabIndex={register ? 0 : -1}
            disabled={!register}
            className={inputClass}
          />
        </label>
      </Slide>

      <label className="mt-5 block space-y-2">
        <span className="hud text-vector-dim">EMAIL</span>
        <input
          name="email"
          type="email"
          required
          maxLength={EMAIL_MAX_LENGTH}
          autoComplete={register ? "email" : "username"}
          autoCapitalize="none"
          spellCheck={false}
          className={inputClass}
        />
      </label>

      <div className="mt-5 space-y-2">
        <label htmlFor="password" className="hud block text-vector-dim">
          PASSWORD
        </label>
        {/* El `relative` y el `pr-11` son la mitad de la mitad de este
            bloque: el input es el que se estira, el botón va encima con
            `absolute`, y el padding extra es para que el texto no se
            meta debajo del icono en vez de parar antes. */}
        {/* El ojito no lleva `tabIndex` porque este campo nunca se pliega:
            está en las dos pestañas, así que siempre es alcanzable con el
            teclado. */}
        <div className="relative">
          <input
            id="password"
            name="password"
            /* `type` en vez de `password` fijo: es lo único que decide si
               el navegador pinta los puntos o el texto. Cambiarlo no
               borra el valor ni lo manda en el FormData, así que se puede
               alternar en caliente sin que la Action se entere. */
            type={shown.password ? "text" : "password"}
            required
            maxLength={PASSWORD_MAX_LENGTH}
            onChange={(event) => setPassword(event.target.value)}
            /* `new-password` en el alta y `current-password` al entrar no
               es un detalle: el gestor de contraseñas no ofrece guardar
               una contraseña "nueva" si el campo dice lo contrario, y el
               que se ofrece al entrar hace que al pasar por el alta
               rellene la cuenta con una clave inventada. */
            autoComplete={register ? "new-password" : "current-password"}
            /* El `pattern` y la lista de abajo son la misma política —la de
               `lib/password`, de donde salen los dos—, y la Action la
               vuelve a aplicar por si alguien salta la validación del
               navegador. Al entrar no se pone ninguno de los dos: quien ya
               tiene cuenta puede tener una contraseña de antes de que estas
               reglas existieran, y un aviso de "falta una mayúscula" sobre
               un campo que sí es el suyo no ayuda a entrar. */
            pattern={register ? PASSWORD_PATTERN : undefined}
            title={register ? PASSWORD_REQUIREMENTS : undefined}
            minLength={register ? PASSWORD_MIN_LENGTH : undefined}
            className={`${inputClass} pr-11`}
          />
          <RevealToggle
            inputId="password"
            shown={shown.password}
            onToggle={() =>
              setShown((current) => ({ ...current, password: !current.password }))
            }
          />
        </div>

        {/* Los requisitos, a la vista siempre que se está dando de alta, y
            marcados en cuanto se cumplen. Sin ellos, las reglas solo
            aparecen cuando el navegador bloquea el envío con un texto
            suyo, y quien está escribiendo no sabe qué le falta hasta
            entonces; con ellos se ve la falta mientras se corrige, que es
            lo que hace el aviso por regla superada. */}
        {register && (
          <ul className="space-y-1 pt-1">
            {PASSWORD_RULES.map((rule) => {
              const met = satisfiesRule(rule, password);

              return (
                <li
                  key={rule.id}
                  /* El acento del tema para lo cumplido y el gris de
                     reposo para lo que falta. Nunca `alert`, que en esta
                     paleta está reservado a "esto es un error": un campo
                     vacío con cuatro requisitos rojos se lee como un
                     formulario roto en vez de como uno que aún no ha
                     empezado. */
                  className={`flex items-center gap-2 text-[0.6875rem] uppercase tracking-[0.18em] transition-colors ${
                    met ? "text-neon-soft" : "text-vector-off"
                  }`}
                >
                  {met ? (
                    <Check size={12} strokeWidth={3} aria-hidden className="shrink-0" />
                  ) : (
                    <span aria-hidden className="inline-block h-1 w-1 shrink-0 bg-current" />
                  )}
                  {passwordHint(rule)}
                  {/* El estado también en texto, no solo en el color y el
                      icono, para que se lea con un lector de pantalla y no
                      dependa de distinguir un cian de un gris. */}
                  <span className="sr-only">{met ? " — done" : " — pending"}</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <Slide open={register}>
        <div className="mt-5 space-y-2">
          <label htmlFor="confirmPassword" className="hud block text-vector-dim">
            CONFIRM PASSWORD
          </label>
          <div className="relative">
            <input
              id="confirmPassword"
              name="confirmPassword"
              type={shown.confirm ? "text" : "password"}
              required={register}
              maxLength={PASSWORD_MAX_LENGTH}
              autoComplete="new-password"
              tabIndex={register ? 0 : -1}
              disabled={!register}
              className={`${inputClass} pr-11`}
            />
            <RevealToggle
              inputId="confirmPassword"
              shown={shown.confirm}
              tabIndex={register ? 0 : -1}
              disabled={!register}
              onToggle={() =>
                setShown((current) => ({ ...current, confirm: !current.confirm }))
              }
            />
          </div>
        </div>
      </Slide>

      {mine && state.error && (
        <p
          role="alert"
          className="hud mt-5 border border-alert/50 bg-alert/10 px-3 py-2.5 text-alert-soft"
        >
          {state.error}
        </p>
      )}

      {mine && state.notice && (
        <p
          role="status"
          className="hud mt-5 border border-neon/50 bg-neon/10 px-3 py-2.5 text-neon-soft"
        >
          {state.notice}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="hud mt-7 w-full cursor-pointer border-2 border-neon bg-neon py-3 font-semibold text-void shadow-[0_0_22px_var(--glow-mid)] transition-colors duration-300 hover:bg-void hover:text-neon disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-neon disabled:hover:text-void"
      >
        {pending
          ? register
            ? "CREATING ACCOUNT…"
            : "SIGNING IN…"
          : register
            ? "CREATE ACCOUNT"
            : "SIGN IN"}
      </button>

      <div className="mt-6 border-t border-vector-line pt-5 text-center">
        <button
          type="button"
          disabled={pending}
          onClick={() => setRegister((value) => !value)}
          className="hud cursor-pointer text-vector-dim underline-offset-4 transition-colors hover:text-neon hover:underline disabled:cursor-not-allowed disabled:opacity-50"
        >
          {register ? "HAVE AN ACCOUNT? SIGN IN" : "NO ACCOUNT? REGISTER"}
        </button>
      </div>
      </form>
    </>
  );
}
