import { themes } from "@/data/themes";

export const THEME_KEY = "ll.theme";
export const MOTION_KEY = "ll.motion";
export const EYE_SHAPE_KEY = "ll.eye.shape";
export const EYE_LOOK_KEY = "ll.eye.look";

export const REDUCED_MOTION = "reduced";
export const FULL_MOTION = "full";

/**
 * Se inyecta en el layout raíz y corre antes del primer pintado, de modo que la
 * página aparece ya tintada con el tema guardado en vez de parpadear en cyan.
 * Es el único punto que lee localStorage durante la carga inicial; el provider
 * solo lo usa a partir de la hidratación.
 */
export const settingsScript = [
  "(function(){try{",
  "var r=document.documentElement;",
  `var t=localStorage.getItem(${JSON.stringify(THEME_KEY)});`,
  `if(${JSON.stringify(themes.map((theme) => theme.id))}.indexOf(t)>-1){r.setAttribute("data-theme",t)}`,
  `if(localStorage.getItem(${JSON.stringify(MOTION_KEY)})===${JSON.stringify(REDUCED_MOTION)}){r.setAttribute("data-motion","${REDUCED_MOTION}")}`,
  "}catch(_){}})()",
].join("");
