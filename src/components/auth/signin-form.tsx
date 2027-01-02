"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Eye, EyeOff, type LucideIcon } from "lucide-react";
import {
  lookupAccountAction,
  registerAction,
  signInAction,
  type SignInState,
} from "@/app/actions/auth";
import { GoogleSignInButton } from "@/components/auth/google-signin-button";
import { EMAIL_MAX_LENGTH } from "@/lib/input-validation";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PASSWORD_PATTERN,
  PASSWORD_RULES,
  satisfiesRule,
} from "@/lib/password";
import { useLanguage } from "@/components/i18n/language-provider";
import type { DictKey } from "@/lib/i18n";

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
 * Va por pasos, como los logins de Google o Apple: primero solo se
 * pide el correo (o el nombre) y CONTINUE pregunta al backend si hay
 * cuenta (`lookupAccountAction`). Con cuenta, se despliega la
 * contraseña y el botón pasa a SIGN IN. Sin cuenta y con un correo, se
 * despliega el alta entera (nombre, contraseña y confirmación) y se
 * pliegan Google y PLAY AS GUEST, que ahí ya no pintan nada. Cambiar
 * el correo vuelve al primer paso. Todo en la misma caja (`Slide`).
 * Quien ya sabe que no tiene cuenta puede saltarse la comprobación
 * con el atajo «¿TODAVÍA NO TIENES CUENTA?», que abre el alta
 * directamente; la autodetección sigue para quien pulsa CONTINUAR.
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

/**
 * En qué paso está la caja: escribir el correo, poner la contraseña de
 * una cuenta que existe, o crear la cuenta.
 */
type Step = "identify" | "password" | "register";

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
      inert={!open}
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
  const { t } = useLanguage();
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
      title={shown ? t("auth.hidePassword") : t("auth.showPassword")}
      className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center text-vector-dim transition-colors hover:text-neon focus-visible:text-neon"
    >
      <Icon size={18} strokeWidth={2} aria-hidden />
      <span className="sr-only">{shown ? t("auth.hidePassword") : t("auth.showPassword")}</span>
    </button>
  );
}

export function SignInForm({ next }: { next: string }) {
  const { t, tm } = useLanguage();
  const [step, setStep] = useState<Step>("identify");
  const register = step === "register";
  const identifying = step === "identify";
  /* Mientras se pregunta al backend si hay cuenta, y lo que haya
     fallado al preguntar (servidor dormido, límite de intentos…). */
  const [checking, setChecking] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [showPasswordIssues, setShowPasswordIssues] = useState(false);
  /* Copia de la contraseña tomada solo al intentar enviar un formulario
     inválido. No se actualiza mientras se escribe, para que los avisos
     cambien únicamente al pulsar Enter o el botón de envío. */
  const [password, setPassword] = useState("");
  /* Un booleano por campo y no uno compartido: son dos contraseñas
     distintas, y quien escribe la primera para copiarla en la segunda
     necesita poder tapar una y ver la otra al mismo tiempo. */
  const [shown, setShown] = useState({ password: false, confirm: false });
  /* Una sola Action para entrar y crear cuenta, que mira el `intent`
     del propio formulario al enviarlo. Si se le pasa al hook la del
     paso a la vista (`register ? registerAction : signInAction`), React
     se queda a veces con la anterior y SIGN IN acaba mandando un alta.
     Los avisos se enseñan solo cuando `state.intent` es el del paso a
     la vista. */
  const [state, formAction, pending] = useActionState<SignInState, FormData>(
    (previous, formData) =>
      formData.get("intent") === "register"
        ? registerAction(previous, formData)
        : signInAction(previous, formData),
    IDLE,
  );
  const intent = register ? "register" : "signin";
  const mine = !identifying && state.intent === intent;
  const busy = pending || checking;
  const invalidPasswordRules = showPasswordIssues
    ? PASSWORD_RULES.filter((rule) => !satisfiesRule(rule, password))
    : [];
  const passwordInvalid = register && invalidPasswordRules.length > 0;

  /* Al cambiar de paso, el cursor va al campo que toca escribir. Al
     cargar la página NO: en el móvil sacaría el teclado sin que nadie lo
     pida y taparía media caja. */
  const identifierRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    const target =
      step === "password" ? passwordRef : step === "register" ? nameRef : identifierRef;
    target.current?.focus({ preventScroll: true });
  }, [step]);

  /* La contraseña era de la cuenta de antes: al volver al primer paso se
     borra, para que no pase escrita al alta de otro correo. */
  const forgetPassword = () => {
    if (passwordRef.current) passwordRef.current.value = "";
  };

  const goTo = (target: Step) => {
    if (target === "identify") forgetPassword();
    moved.current = true;
    setStep(target);
    setShowPasswordIssues(false);
    setPassword("");
  };

  /* Atajo al alta: quien ya sabe que no tiene cuenta no tiene por
     qué pasar la comprobación de existencia. Si en el primer campo
     escribió un nombre (sin «@»), se limpia antes de cambiar de
     paso: en el alta ese campo es el correo y arrastrar el nombre
     solo daría un error de formato. La autodetección de siempre
     sigue intacta para quien pulsa CONTINUAR. */
  const goToRegister = () => {
    const input = identifierRef.current;
    if (input && !input.value.includes("@")) input.value = "";
    setLookupError(null);
    goTo("register");
  };

  /* Primer paso: ¿hay cuenta? Con cuenta, contraseña; sin cuenta y con
     un correo, alta; sin cuenta y con un nombre no hay a dónde ir (el
     alta necesita un correo), así que se dice. */
  const lookUp = async (identifier: string) => {
    setChecking(true);
    setLookupError(null);
    let result: Awaited<ReturnType<typeof lookupAccountAction>>;
    try {
      result = await lookupAccountAction(identifier);
    } catch {
      result = { exists: null, error: "The authentication service is unavailable" };
    } finally {
      setChecking(false);
    }

    if (result.error !== null) {
      setLookupError(result.error);
      return;
    }

    if (result.exists) goTo("password");
    else if (identifier.includes("@")) goTo("register");
    else setLookupError("No pilot with that name — try your email");
  };

  return (
    <div className="wire bg-void p-5 sm:p-8">
      <h1 className="login-heading hud glow-text w-full text-center !text-[1rem]">
        LUNAR LANDER
      </h1>

      <form
        className="pt-3"
        action={formAction}
        autoComplete="on"
        onInvalidCapture={(event) => {
          if (!register) return;
          const submittedPassword = new FormData(event.currentTarget).get("password");
          setPassword(typeof submittedPassword === "string" ? submittedPassword : "");
          setShowPasswordIssues(true);
        }}
        /* Se envía a mano y no con `action`: en el primer paso no hay
           nada que enviar, solo preguntar si hay cuenta; y en los demás,
           con `action` React vaciaba el formulario tras cada envío y una
           contraseña mal obligaba a escribir otra vez el usuario. */
        onSubmit={(event) => {
          event.preventDefault();
          const formData = new FormData(event.currentTarget);

          if (identifying) {
            void lookUp(String(formData.get("identifier") ?? "").trim());
            return;
          }

          setShowPasswordIssues(false);
          startTransition(() => formAction(formData));
        }}
      >
      <input type="hidden" name="next" value={next} />
      <input type="hidden" name="intent" value={intent} />

      <label className="mt-5 block space-y-2">
        <span className="hud text-vector-dim !text-[0.7rem]">
          {register ? t("auth.email") : t("auth.userOrEmail")}
        </span>
        <input
          ref={identifierRef}
          id={register ? "email" : "username"}
          name={register ? "email" : "identifier"}
          required
          type={register ? "email" : "text"}
          maxLength={register ? EMAIL_MAX_LENGTH : 254}
          autoComplete={register ? "email" : "username webauthn"}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          /* Cambiar el correo es empezar otra vez: lo que se sabía de la
             cuenta era del correo de antes. */
          onChange={() => {
            setLookupError(null);
            if (!identifying) {
              forgetPassword();
              setStep("identify");
            }
          }}
          className={inputClass}
        />
      </label>

      {/* El orden del alta es el que se lee de arriba abajo: correo (ya
          escrito), nombre, contraseña y su confirmación. */}
      <Slide open={register}>
        {/* El backend guarda este campo como `name`. */}
        <label className="mt-5 block space-y-2">
          <span className="hud text-vector-dim !text-[0.7rem]">{t("auth.username")}</span>
          <input
            name="name"
            type="text"
            required={register}
            maxLength={50}
            autoComplete="nickname"
            ref={nameRef}
            disabled={!register}
            className={inputClass}
          />
        </label>
      </Slide>

      <Slide open={!identifying}>
      {/* Rejilla y no fila: FORGOT? se ve al lado de PASSWORD pero va
          DESPUÉS del campo en el código, para que el tabulador pase del
          usuario a la contraseña y no se pare antes en el enlace. */}
      <div className="mt-5 grid grid-cols-[1fr_auto] items-baseline gap-x-3 gap-y-2">
        <label htmlFor="password" className="hud block text-vector-dim !text-[0.7rem]">
          {t("auth.password")}
        </label>
        {/* El `relative` y el `pr-11` son para el ojito: el input se
            estira, el botón va encima con `absolute`, y el padding extra
            evita que el texto se meta debajo del icono. */}
        <div className="relative col-span-2">
          <input
            ref={passwordRef}
            id="password"
            name="password"
            /* `type` en vez de `password` fijo: es lo único que decide si
               el navegador pinta los puntos o el texto. Cambiarlo no
               borra el valor ni lo manda en el FormData, así que se puede
               alternar en caliente sin que la Action se entere. */
            type={shown.password ? "text" : "password"}
            /* Plegado (primer paso) no es obligatorio: si no, el
               navegador no dejaría pulsar CONTINUE. No va `disabled`
               para que el gestor de contraseñas lo pueda rellenar. */
            required={!identifying}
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
               reglas existieran. */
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
            {t("auth.forgot")}
          </Link>
        )}

        {passwordInvalid && (
          <ul id="password-issues" aria-live="polite" className="col-span-2 space-y-1 pt-1">
            {invalidPasswordRules.map((rule) => (
              <li key={rule.id} className="flex items-center gap-2 text-[0.6875rem] uppercase tracking-[0.18em] text-alert-soft">
                <span aria-hidden className="inline-block h-1 w-1 shrink-0 bg-current" />
                {t(`auth.pw.${rule.id}` as DictKey)}
              </li>
            ))}
          </ul>
        )}
      </div>
      </Slide>

      <Slide open={register}>
        <div className="mt-5 space-y-2">
          <label htmlFor="confirmPassword" className="hud block text-vector-dim !text-[0.7rem]">
            {t("auth.confirmPassword")}
          </label>
          <div className="relative">
            <input
              id="confirmPassword"
              name="confirmPassword"
              type={shown.confirm ? "text" : "password"}
              required={register}
              maxLength={PASSWORD_MAX_LENGTH}
              autoComplete="new-password"
              disabled={!register}
              className={`${inputClass} pr-11`}
            />
            <RevealToggle
              inputId="confirmPassword"
              shown={shown.confirm}
              disabled={!register}
              onToggle={() =>
                setShown((current) => ({ ...current, confirm: !current.confirm }))
              }
            />
          </div>
        </div>
      </Slide>

      {identifying && lookupError && (
        <p
          role="alert"
          className="hud mt-5 border border-alert/50 bg-alert/10 px-3 py-2.5 text-alert-soft"
        >
          {tm(lookupError)}
        </p>
      )}

      {mine && state.error && (
        <p
          role="alert"
          className="hud mt-5 border border-alert/50 bg-alert/10 px-3 py-2.5 text-alert-soft"
        >
          {tm(state.error)}
        </p>
      )}

      {mine && state.notice && (
        <p
          role="status"
          className="hud mt-5 border border-neon/50 bg-neon/10 px-3 py-2.5 text-neon-soft"
        >
          {tm(state.notice)}
        </p>
      )}

      <button
        type="submit"
        disabled={busy}
        className={`${primaryClass} mt-6`}
      >
        {checking
          ? t("auth.checking")
          : pending
            ? register
              ? t("auth.creating")
              : t("auth.signingIn")
            : identifying
              ? t("auth.continue")
              : register
                ? t("auth.createAccount")
                : t("auth.signIn")}
      </button>

      {/* Atajo al alta desde el primer paso: saltarse la
          comprobación de existencia cuando ya se sabe que no hay
          cuenta (la autodetección sigue para quien pulsa
          CONTINUAR). */}
      {identifying && (
        <p className="hud mt-4 flex items-center justify-center gap-2 !text-[0.7rem] text-vector-dim">
          {t("auth.noAccountYet")}
          <button
            type="button"
            disabled={busy}
            onClick={goToRegister}
            className={`${linkClass} !text-[0.7rem] text-neon`}
          >
            {t("auth.createAccount")}
          </button>
        </p>
      )}

      {/* Volver al correo: en el alta es la única salida, porque Google
          y el invitado se han plegado. */}
      <Slide open={!identifying}>
        <button
          type="button"
          disabled={busy}
          onClick={() => goTo("identify")}
          className={`${linkClass} mt-5 inline-flex items-center gap-2 !text-[0.7rem]`}
        >
          <ArrowLeft size={14} strokeWidth={2} aria-hidden />
          {register ? t("auth.useAnother") : t("auth.notYou")}
        </button>
      </Slide>
      </form>

      {/* Las otras dos formas de entrar. En el alta se pliegan: quien
          está creando su cuenta ya ha elegido. GIS pinta su propio botón
          y su callback no es un submit, así que va fuera del `<form>`. */}
      <Slide open={!register}>
        <div className="mt-6 flex items-center gap-3">
          <span className="h-px flex-1 bg-vector-line" />
          <span className="hud text-vector-dim !text-[0.7rem]">{t("auth.or")}</span>
          <span className="h-px flex-1 bg-vector-line" />
        </div>

        <GoogleSignInButton next={next} />

        <Link
          href="/game"
          className="hud mt-3 block w-full border border-vector-line py-3 text-center text-vector transition-colors hover:border-neon hover:text-neon"
        >
          {t("auth.playGuest")}
        </Link>
      </Slide>
    </div>
  );
}
