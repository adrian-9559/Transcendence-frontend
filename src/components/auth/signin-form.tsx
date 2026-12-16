"use client";

import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Eye, EyeOff, type LucideIcon } from "lucide-react";
import { registerAction, signInAction, type SignInState } from "@/app/actions/auth";
import { GoogleSignInButton } from "@/components/auth/google-signin-button";
import { EMAIL_MAX_LENGTH } from "@/lib/input-validation";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PASSWORD_PATTERN,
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
 * La pantalla va en dos pasos para enseñar poco texto de entrada:
 * primero se elige cómo entrar (EMAIL, Google o invitado) y el
 * formulario de email se abre en la misma caja, con BACK para volver.
 * Las dos vistas están siempre montadas (`View`), como los campos del
 * alta, para no perder lo que el navegador autocompletó.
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
  "pixel-case auth-input w-full normal-case bg-transparent px-3 py-2.5 !text-[0.75rem] text-vector disabled:opacity-50";

/* El estado inicial de `useActionState`. Va aquí y no en el archivo de
   la Action porque ese archivo es "use server", y un "use server" solo
   puede exportar funciones async: un objeto—even este— rompe la
   compilación. */
const IDLE: SignInState = { intent: "signin", error: null, notice: null };

const primaryClass =
  "hud block w-full cursor-pointer border-2 border-neon bg-neon py-3 text-center font-semibold text-void shadow-[0_0_22px_var(--glow-mid)] transition-colors duration-300 hover:bg-void hover:text-neon disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-neon disabled:hover:text-void";
const linkClass =
  "hud cursor-pointer text-vector-dim underline-offset-4 transition-colors hover:text-neon hover:underline disabled:cursor-not-allowed disabled:opacity-50";

/** Qué enseña la caja: elegir cómo entrar, o el formulario de email. */
type Step = "choose" | "signin" | "register";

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
 * Una de las dos vistas de la caja (elegir / formulario). Se abre y se
 * cierra como `Slide`, pero además:
 *
 *   - `inert` cuando está cerrada: lo plegado no se puede enfocar ni
 *     pulsar, ni con el teclado ni con un lector de pantalla.
 *   - el recorte llega hasta el borde de la caja (su padding): si no,
 *     el brillo de los botones sale cortado por los lados.
 */
function View({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <div
      inert={!open}
      className={`grid transition-[grid-template-rows] duration-500 ease-out ${
        open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
      }`}
    >
      <div className="-mx-6 overflow-hidden px-6 sm:-mx-8 sm:px-8">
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
  const [step, setStep] = useState<Step>("choose");
  const register = step === "register";
  const [showPasswordIssues, setShowPasswordIssues] = useState(false);
  /* Copia de la contraseña tomada solo al intentar enviar un formulario
     inválido. No se actualiza mientras se escribe, para que los avisos
     cambien únicamente al pulsar Enter o el botón de envío. */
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
  const invalidPasswordRules = showPasswordIssues
    ? PASSWORD_RULES.filter((rule) => !satisfiesRule(rule, password))
    : [];
  const passwordInvalid = register && invalidPasswordRules.length > 0;

  /* Al abrir el formulario, el cursor ya está en su primer campo: quien
     pulsa EMAIL o REGISTER va a escribir. */
  const nameRef = useRef<HTMLInputElement>(null);
  const identifierRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (step === "signin") identifierRef.current?.focus({ preventScroll: true });
    if (step === "register") nameRef.current?.focus({ preventScroll: true });
  }, [step]);

  const goTo = (target: Step) => {
    setStep(target);
    setShowPasswordIssues(false);
    setPassword("");
  };

  return (
    <div className="wire bg-void p-6 sm:p-8">
      <h1 className="login-heading hud glow-text w-full text-center !text-[1rem]">
        LUNAR LANDER
      </h1>

      <View open={step === "choose"}>
        <div className="pt-8">
          <button type="button" onClick={() => goTo("signin")} className={primaryClass}>
            SIGN IN WITH EMAIL
          </button>

          {/* GIS pinta su propio botón y su callback no es un submit, así
              que va fuera del `<form>`. Comparte el `next` ya saneado por
              la página: un `?next=https://otro-sitio` tampoco cuela. */}
          <GoogleSignInButton next={next} />

          <div className="mt-6 flex items-center gap-3">
            <span className="h-px flex-1 bg-vector-line" />
            <span className="hud text-vector-dim !text-[0.7rem]">OR</span>
            <span className="h-px flex-1 bg-vector-line" />
          </div>

          <Link
            href="/game"
            className="hud mt-6 block w-full border border-vector-line py-3 text-center text-vector transition-colors hover:border-neon hover:text-neon"
          >
            PLAY AS GUEST
          </Link>

          <p className="mt-6 text-center">
            <span className="hud text-vector-mid">NEW PILOT?</span>{" "}
            <button
              type="button"
              onClick={() => goTo("register")}
              className={`${linkClass} !text-vector`}
            >
              REGISTER
            </button>
          </p>
        </div>
      </View>

      <View open={step !== "choose"}>
      <form
        className="pt-2"
        action={formAction}
        autoComplete="on"
        onInvalidCapture={(event) => {
          if (!register) return;
          const submittedPassword = new FormData(event.currentTarget).get("password");
          setPassword(typeof submittedPassword === "string" ? submittedPassword : "");
          setShowPasswordIssues(true);
        }}
        onSubmit={() => setShowPasswordIssues(false)}
      >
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
          <span className="hud text-vector-dim !text-[0.7rem]">USERNAME</span>
          <input
            name="name"
            type="text"
            required={register}
            maxLength={50}
            autoComplete="nickname"
            ref={nameRef}
            tabIndex={register ? 0 : -1}
            disabled={!register}
            className={inputClass}
          />
        </label>
      </Slide>

      <label className="mt-5 block space-y-2">
        <span className="hud text-vector-dim !text-[0.7rem]">
          {register ? "EMAIL" : "USER OR EMAIL"}
        </span>
        <input
          ref={identifierRef}
          id={register ? "email" : "username"}
          name={register ? "email" : "identifier"}
          required
          type={register ? "email" : "text"}
          maxLength={register ? EMAIL_MAX_LENGTH : 50}
          autoComplete={register ? "email" : "username webauthn"}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className={inputClass}
        />
      </label>

      {/* Rejilla y no fila: FORGOT? se ve al lado de PASSWORD pero va
          DESPUÉS del campo en el código, para que el tabulador pase del
          usuario a la contraseña y no se pare antes en el enlace. */}
      <div className="mt-5 grid grid-cols-[1fr_auto] items-baseline gap-x-3 gap-y-2">
        <label htmlFor="password" className="hud block text-vector-dim !text-[0.7rem]">
          PASSWORD
        </label>
        {/* El `relative` y el `pr-11` son la mitad de la mitad de este
            bloque: el input es el que se estira, el botón va encima con
            `absolute`, y el padding extra es para que el texto no se
            meta debajo del icono en vez de parar antes. */}
        {/* El ojito no lleva `tabIndex` porque este campo nunca se pliega:
            está en las dos pestañas, así que siempre es alcanzable con el
            teclado. */}
        <div className="relative col-span-2">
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
            minLength={register ? PASSWORD_MIN_LENGTH : undefined}
            aria-invalid={passwordInvalid}
            aria-describedby={passwordInvalid ? "password-issues" : undefined}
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

        {!register && (
          <Link
            href="/forgot-password"
            className={`${linkClass} col-start-2 row-start-1 !text-[0.7rem]`}
          >
            FORGOT?
          </Link>
        )}

        {passwordInvalid && (
          <ul id="password-issues" aria-live="polite" className="col-span-2 space-y-1 pt-1">
            {invalidPasswordRules.map((rule) => (
              <li key={rule.id} className="flex items-center gap-2 text-[0.6875rem] uppercase tracking-[0.18em] text-alert-soft">
                <span aria-hidden className="inline-block h-1 w-1 shrink-0 bg-current" />
                {passwordHint(rule)}
              </li>
            ))}
          </ul>
        )}
      </div>

      <Slide open={register}>
        <div className="mt-5 space-y-2">
          <label htmlFor="confirmPassword" className="hud block text-vector-dim !text-[0.7rem]">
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
        className={`${primaryClass} mt-7`}
      >
        {pending
          ? register
            ? "CREATING ACCOUNT…"
            : "SIGNING IN…"
          : register
            ? "CREATE ACCOUNT"
            : "SIGN IN"}
      </button>

      <div className="mt-6 flex items-center justify-between">
        <button
          type="button"
          disabled={pending}
          onClick={() => goTo("choose")}
          className={`${linkClass} inline-flex items-center gap-2`}
        >
          <ArrowLeft size={14} strokeWidth={2} aria-hidden />
          BACK
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => goTo(register ? "signin" : "register")}
          className={linkClass}
        >
          {register ? "SIGN IN" : "REGISTER"}
        </button>
      </div>
      </form>
      </View>
    </div>
  );
}
