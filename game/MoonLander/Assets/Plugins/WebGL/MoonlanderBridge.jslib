/**
 * Puente Unity → web: convierte las llamadas C# en eventos DOM sobre
 * `window`, que `unity-game.tsx` escucha para pintar el modal de
 * resultado con el estilo de la app y redirigir al login con un 401.
 */
mergeInto(LibraryManager.library, {
  MoonlanderNotifyResult: function (jsonPtr) {
    var json = UTF8ToString(jsonPtr);
    window.dispatchEvent(
      new CustomEvent("moonlander:match-result", { detail: json })
    );
  },

  MoonlanderNotifySaved: function (jsonPtr) {
    var json = UTF8ToString(jsonPtr);
    window.dispatchEvent(
      new CustomEvent("moonlander:match-saved", { detail: json })
    );
  },

  MoonlanderNotifyAuthRequired: function () {
    window.dispatchEvent(new CustomEvent("moonlander:auth-required"));
  },

  MoonlanderNotifyTelemetry: function (jsonPtr) {
    var json = UTF8ToString(jsonPtr);
    window.dispatchEvent(
      new CustomEvent("moonlander:telemetry", { detail: json })
    );
  },

  MoonlanderNotifyRaceStart: function () {
    window.dispatchEvent(new CustomEvent("moonlander:race-start"));
  },

  /* Valor de una clave del `sessionStorage` de la página (o cadena
     vacía). Ahí es donde la web deja el modo y la semilla de la
     carrera antes de arrancar Unity, para que la URL del juego se
     quede limpia —sin `#mode=…&seed=…`— y nada de eso viaje en la
     dirección que se ve y se comparte. */
  MoonlanderSessionValue: function (keyPtr) {
    var key = UTF8ToString(keyPtr);
    var value = "";
    try {
      value = window.sessionStorage.getItem(key) || "";
    } catch (e) {}
    var size = lengthBytesUTF8(value) + 1;
    var buffer = _malloc(size);
    stringToUTF8(value, buffer, size);
    return buffer;
  },

  /* Idioma actual de la web (`<html lang>`, que cambia el selector
     ES · EN · FR). Se lee cada vez: si se cambia en plena partida, lo
     siguiente que pinte Unity ya sale en el idioma nuevo. */
  MoonlanderPageLang: function () {
    var root = document.documentElement;
    var lang = (root && root.lang) || "es";
    var size = lengthBytesUTF8(lang) + 1;
    var buffer = _malloc(size);
    stringToUTF8(lang, buffer, size);
    return buffer;
  },
});
