"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { signOutAction } from "@/app/actions/auth";
import { EYE_LOOKS, EYE_SHAPES, type EyeLook, type EyeShape } from "@/data/eye";
import { EyeMark, ShapeMark, Watcher } from "@/components/shared/eye-tracker";
import { PilotAvatar } from "@/components/profile/pilot-avatar";
import { useSettings } from "@/components/settings/settings-provider";
import type { SessionUser } from "@/lib/session-keys";
import { isValidEmail } from "@/lib/input-validation";
import { themes, type ThemeId } from "@/data/themes";
import { useLanguage } from "@/components/i18n/language-provider";
import type { DictKey } from "@/lib/i18n";


/** El nombre recortado, o el motivo por el que no vale. Misma regla que
    el registro y que la ruta puente: el backend lo exige de 1 a 50 ya
    recortado. */
function checkName(value: string): DictKey | null {
  const name = value.trim();
  if (name.length === 0) return "profile.writeName";
  if (name.length > 50) return "profile.nameMax";
  return null;
}

function checkEmail(value: string): DictKey | null {
  if (!isValidEmail(value.trim().toLowerCase())) return "profile.validEmail";
  return null;
}

const secondaryButton =
  "hud cursor-pointer border border-vector-line px-3 py-1.5 text-vector-dim transition-colors hover:border-neon/60 hover:text-neon";

/** Vista previa de la foto elegida, o la URL que ya tiene la cuenta. */
function ProfilePhoto({ url, size }: { url: string; size: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt=""
      width={size}
      height={size}
      className="shrink-0 rounded-none border border-vector-line object-cover"
      style={{ width: size, height: size }}
    />
  );
}

function Picker<T extends string>({
  label,
  options,
  value,
  onChange,
  columns,
  mark,
  optionLabel,
}: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  columns: string;
  mark: (option: T) => React.ReactNode;
  optionLabel: (option: T) => string;
}) {
  return (
    <div className="space-y-2">
      <p className="hud hud-label">{label}</p>
      <div role="radiogroup" aria-label={label} className={`grid gap-2 ${columns}`}>
        {options.map((option) => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={option === value}
            data-state={option === value ? "selected" : undefined}
            onClick={() => onChange(option)}
            className="pick-card hud-chip flex cursor-pointer flex-col items-center gap-1.5 border px-1 py-2"
          >
            {mark(option)}
            {optionLabel(option)}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * La ficha de identidad del perfil, con su edición dentro.
 *
 * En reposo es lo que siempre fue: avatar, nombre, correo e ID. EDIT
 * abre el modo edición en el mismo sitio: el nombre se edita en un
 * campos con SAVE y CANCEL, y el avatar se elige por forma y ojos con
 * vista previa en vivo.
 *
 * Los dos guardados no funcionan igual y no se finge que sí. El avatar
 * usa el store de ajustes —se aplica al elegirlo y viaja al backend con
 * su debounce y su reintento, como en /settings—. El nombre va por su
 * propia ruta (`PATCH /api/auth/profile`) con SAVE explícito, porque los
 * campos de texto no se guardan solos a cada tecla. El backend decide si
 * el nuevo correo necesita confirmación.
 */
export function ProfileEditor({
  user,
  forceEditing = false,
}: {
  user: SessionUser;
  forceEditing?: boolean;
}) {
  const { t, tm } = useLanguage();
  const router = useRouter();
  const {
    eyeShape,
    eyeLook,
    avatarColor,
    setAvatarDraft,
    saveAvatarDraft,
    restoreAvatarDraft,
  } = useSettings();
  const [editing, setEditing] = useState(forceEditing);
  const [avatarEditing, setAvatarEditing] = useState(false);
  const [name, setName] = useState(user.name ?? "");
  const [email, setEmail] = useState(user.email);
  /* Foto de perfil: si hay URL (o vista previa local) se usa; si no, el
     avatar (blobatar). El guardado real va al backend cuando exista la
     ruta; por ahora la vista previa es solo local. */
  const [photoPreview, setPhotoPreview] = useState<string | null>(user.avatarUrl);
  const [shownPhoto, setShownPhoto] = useState<string | null>(user.avatarUrl);
  const fileInputRef = useRef<HTMLInputElement>(null);
  /* Lo que se enseña, que tras un SAVE ya no es la prop: la página es
     de servidor y su `user` no cambia hasta la siguiente navegación,
     así que el valor recién guardado vive aquí hasta entonces. */
  const [shownName, setShownName] = useState<string | null>(user.name);
  const [shownEmail, setShownEmail] = useState(user.email);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [shownAvatar, setShownAvatar] = useState({ shape: eyeShape, eyes: eyeLook });
  const [shownTheme, setShownTheme] = useState<ThemeId>(avatarColor);

  const title = shownName || user.email || t("profile.pilot");
  const hasUnsavedChanges =
    name.trim() !== (shownName ?? "") ||
    email.trim().toLowerCase() !== shownEmail ||
    photoPreview !== shownPhoto ||
    eyeShape !== shownAvatar.shape ||
    eyeLook !== shownAvatar.eyes ||
    avatarColor !== shownTheme;

  function openEditor() {
    setName(shownName ?? "");
    setEmail(shownEmail);
    setPhotoPreview(shownPhoto);
    setAvatarEditing(false);
    setStatus(null);
    setFailed(false);
    setEditing(true);
  }

  async function saveProfile() {
    const invalid = checkName(name) ?? checkEmail(email);

    if (invalid) {
      setStatus(t(invalid));
      setFailed(true);
      return;
    }

    const trimmed = name.trim();
    const normalizedEmail = email.trim().toLowerCase();
    const profileChanged =
      trimmed !== (shownName ?? "") || normalizedEmail !== shownEmail;
    const avatarChanged =
      eyeShape !== shownAvatar.shape ||
      eyeLook !== shownAvatar.eyes ||
      avatarColor !== shownTheme;

    if (!profileChanged && !avatarChanged && photoPreview === shownPhoto) {
      setStatus(null);
      setFailed(false);
      setAvatarEditing(false);
      return;
    }

    setSaving(true);
    setStatus(null);
    setFailed(false);

    try {
      if (profileChanged) {
        const response = await fetch("/api/auth/profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: trimmed, email: normalizedEmail }),
        });

        if (!response.ok) {
          const body = (await response.json().catch(() => null)) as {
            error?: unknown;
          } | null;
          throw new Error(
            typeof body?.error === "string" ? tm(body.error) : t("profile.notSaved"),
          );
        }

        setShownName(trimmed);
        setShownEmail(normalizedEmail);
      }

      setShownPhoto(photoPreview);
      if (avatarChanged) {
        saveAvatarDraft();
        setShownAvatar({ shape: eyeShape, eyes: eyeLook });
        setShownTheme(avatarColor);
      }
      setAvatarEditing(false);
      setStatus(null);
      /* La página es de servidor: se vuelve a pedir para que el resto
         —dock, ajustes— lea el nombre nuevo, no el de la prop vieja. */
      if (profileChanged) router.refresh();
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : t("profile.notSaved"),
      );
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  if (!editing && !forceEditing) {
    return (
      <div className="flex flex-wrap items-center gap-6 lg:min-w-0 lg:flex-1">
        {user.avatarUrl ? (
          <ProfilePhoto url={user.avatarUrl} size={80} />
        ) : (
          <PilotAvatar size={80} />
        )}

        <div className="min-w-0 flex-1 space-y-2">
          <h1 className="pixel-case truncate text-base leading-relaxed text-vector sm:text-lg">
            {title}
          </h1>
          <p className="hud mt-1 text-vector-mid">
            {t("profile.level", { n: user.level != null ? String(user.level).padStart(2, "0") : "01" })}
          </p>
        </div>

        {/* Los botones a la derecha del nombre y el nivel. */}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={openEditor} className={secondaryButton}>
            {t("profile.editProfile")}
          </button>
          <form action={signOutAction}>
            <button type="submit" className={secondaryButton}>
              {t("profile.signOut")}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div data-editing="true" className="pixel-case lg:min-w-0 lg:flex-1">
      <div className="grid gap-6 md:h-[28rem] md:grid-cols-[minmax(13rem,0.8fr)_minmax(0,1.2fr)] md:gap-4">
        <section className="flex min-h-[18rem] flex-col items-center justify-center gap-4 p-4 text-center sm:p-5 md:min-h-0 md:overflow-y-auto">
          <div
            data-theme={avatarColor}
            className="[--eyt-size:140px] [&_.eyt]:size-[152px] md:[--eyt-size:160px] md:[&_.eyt]:size-[172px]"
          >
            {photoPreview ? (
              <ProfilePhoto url={photoPreview} size={140} />
            ) : (
              <Watcher size={140} shape={eyeShape} eyes={eyeLook} within="main" />
            )}
          </div>

          <div className="flex min-h-[5rem] w-full max-w-sm flex-col justify-center gap-2">
            {!avatarEditing && (
              <button
                type="button"
                onClick={() => {
                  setShownAvatar({ shape: eyeShape, eyes: eyeLook });
                  setAvatarEditing(true);
                }}
                aria-expanded="false"
                className={secondaryButton}
              >
                {t("profile.editAvatar")}
              </button>
            )}
            {avatarEditing && (
              <>
                <div className="flex w-full flex-col gap-2 sm:flex-row md:flex-col">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className={`${secondaryButton} flex-1`}
                  >
                    {t("profile.uploadPhoto")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPhotoPreview(null)}
                    className={`${secondaryButton} flex-1`}
                  >
                    {t("profile.useAvatar")}
                  </button>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      if (typeof reader.result === "string") setPhotoPreview(reader.result);
                    };
                    reader.readAsDataURL(file);
                  }}
                />
              </>
            )}
          </div>
        </section>

        <section className="flex min-h-[20rem] flex-col justify-center gap-3 p-4 sm:p-5 md:min-h-0 md:overflow-y-auto">
          {avatarEditing ? (
            <>
              <div className="grid gap-5 sm:grid-cols-2 md:grid-cols-1 xl:grid-cols-2">
                <Picker
                  label={t("profile.shape")}
                  optionLabel={(option) => t(`eye.shape.${option}` as DictKey)}
                  options={EYE_SHAPES}
                  value={eyeShape}
                  onChange={(next) => setAvatarDraft(next as EyeShape, eyeLook, avatarColor)}
                  columns="grid-cols-3"
                  mark={(option) => <ShapeMark shape={option} className="h-7 w-7" />}
                />
                <Picker
                  label={t("profile.eyes")}
                  optionLabel={(option) => t(`eye.look.${option}` as DictKey)}
                  options={EYE_LOOKS}
                  value={eyeLook}
                  onChange={(next) => setAvatarDraft(eyeShape, next as EyeLook, avatarColor)}
                  columns="grid-cols-3"
                  mark={(option) => <EyeMark look={option} className="h-7 w-11" />}
                />
              </div>
              <div className="space-y-2">
                <p className="hud hud-label">{t("profile.color")}</p>
                <div
                  role="radiogroup"
                  aria-label={t("profile.avatarColorAria")}
                  className="avatar-color-grid"
                >
                  {themes.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-label={option.label}
                      aria-checked={option.id === avatarColor}
                      data-state={option.id === avatarColor ? "selected" : undefined}
                      onClick={() => setAvatarDraft(eyeShape, eyeLook, option.id)}
                      style={{ "--sw": option.neon } as React.CSSProperties}
                      className="pick-card flex items-center justify-center border p-2"
                    >
                      <span
                        aria-hidden="true"
                        className="swatch-dot size-7 rounded-full border-2 border-vector"
                        style={{ backgroundColor: option.neon }}
                      />
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <>
              <div>
                <p className="hud text-vector">{t("profile.accountName")}</p>
                <p className="mt-1 text-sm text-vector-dim">{t("profile.accountNameHint")}</p>
              </div>
              <label htmlFor="profile-name" className="sr-only">
                {t("profile.usernameAria")}
              </label>
              <input
                id="profile-name"
                type="text"
                value={name}
                maxLength={50}
                autoComplete="nickname"
                onChange={(event) => setName(event.target.value)}
                className="pixel-case w-full border border-vector-line bg-void px-3 py-3 text-lg tracking-[0.08em] text-vector placeholder:text-vector-off focus:border-neon/60 focus:outline-none"
              />
              <p className="hud text-vector-mid">{t("profile.upTo50")}</p>
              <label htmlFor="profile-email" className="hud text-vector">
                {t("auth.emailAddress")}
              </label>
              <input
                id="profile-email"
                type="email"
                value={email}
                maxLength={254}
                autoComplete="email"
                onChange={(event) => setEmail(event.target.value)}
                className="pixel-case w-full border border-vector-line bg-void px-3 py-3 text-lg tracking-[0.08em] text-vector placeholder:text-vector-off focus:border-neon/60 focus:outline-none"
              />
              <p className="text-sm leading-relaxed text-vector-dim">
                {t("profile.emailHint")}
              </p>
            </>
          )}
        </section>
      </div>

      <div className="mt-6 flex flex-col gap-3 border-t border-vector-line pt-5 sm:flex-row sm:items-center sm:justify-end">
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={saveProfile}
            disabled={saving}
            className={`${secondaryButton} w-full text-center disabled:cursor-wait disabled:opacity-50 sm:w-auto`}
          >
            {saving
              ? t("profile.saving")
              : hasUnsavedChanges
                ? t("profile.saveChanges")
                : t("profile.saved")}
          </button>
          <button
            type="button"
            onClick={() => {
              setName(shownName ?? "");
              setEmail(shownEmail);
              restoreAvatarDraft(shownAvatar.shape, shownAvatar.eyes, shownTheme);
              setPhotoPreview(shownPhoto);
              setAvatarEditing(false);
              setStatus(null);
              setFailed(false);
              router.push("/profile");
            }}
            className={`${secondaryButton} w-full text-center sm:w-auto`}
          >
            {t("race.cancel")}
          </button>
        </div>
      </div>
      {failed && status && (
        <p aria-live="polite" className="hud mt-3 text-alert">
          {tm(status)}
        </p>
      )}

      {!forceEditing && (
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={() => setEditing(false)} className={secondaryButton}>
            {t("profile.done")}
          </button>
        </div>
      )}
    </div>
  );
}
