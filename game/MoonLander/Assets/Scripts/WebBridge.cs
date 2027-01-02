/**
 * Puente Unity → web (solo WebGL): avisa a la página con eventos DOM
 * en `window`, que `unity-game.tsx` escucha.
 *
 *  - `moonlander:match-result` (detail = JSON): fin de la partida con
 *    titular, puntos y desenlace. La web pinta el modal de resultado
 *    con el estilo y el color de tema de la app.
 *  - `moonlander:match-saved` (detail = JSON): el 201 del backend con
 *    los logros recién desbloqueados, para completar el modal.
 *  - `moonlander:auth-required`: el backend devolvió 401 (sin sesión).
 *    La web redirige al login.
 *
 * Fuera de WebGL (Editor) no hay página que avisar: los métodos
 * devuelven `false` y quien llama usa el plan B de Unity.
 */
public static class WebBridge
{
#if UNITY_WEBGL && !UNITY_EDITOR
    [System.Runtime.InteropServices.DllImport("__Internal")]
    private static extern void MoonlanderNotifyResult(string json);

    [System.Runtime.InteropServices.DllImport("__Internal")]
    private static extern void MoonlanderNotifySaved(string json);

    [System.Runtime.InteropServices.DllImport("__Internal")]
    private static extern void MoonlanderNotifyAuthRequired();

    [System.Runtime.InteropServices.DllImport("__Internal")]
    private static extern void MoonlanderNotifyTelemetry(string json);

    [System.Runtime.InteropServices.DllImport("__Internal")]
    private static extern void MoonlanderNotifyRaceStart();

    [System.Runtime.InteropServices.DllImport("__Internal")]
    private static extern string MoonlanderPageLang();

    [System.Runtime.InteropServices.DllImport("__Internal")]
    private static extern string MoonlanderSessionValue(string key);
#endif

    /**
     * Valor de una clave del `sessionStorage` de la página (o cadena
     * vacía si no está o si no hay página, en el Editor). Ahí deja
     * la web el modo de partida y la semilla de la carrera antes de
     * arrancar Unity: la URL del juego no lleva `#mode=…&seed=…`.
     */
    public static string SessionValue(string key)
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        try
        {
            return MoonlanderSessionValue(key) ?? "";
        }
        catch (System.Exception)
        {
            return "";
        }
#else
        return "";
#endif
    }

    /**
     * Idioma que tiene elegido la web ahora mismo: "es", "en" o "fr".
     * Fuera de WebGL (Editor), español.
     */
    public static string PageLanguage()
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        try
        {
            return MoonlanderPageLang() ?? "es";
        }
        catch (System.Exception)
        {
            return "es";
        }
#else
        return "es";
#endif
    }

    /**
     * true en WebGL: la web pinta los instrumentos del HUD. false en el
     * Editor, donde siguen los textos de Unity como respaldo.
     */
    public static bool OnWeb
    {
        get
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            return true;
#else
            return false;
#endif
        }
    }

    public static bool NotifyResult(string json)
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        try
        {
            MoonlanderNotifyResult(json);
            return true;
        }
        catch (System.Exception e)
        {
            UnityEngine.Debug.LogWarning(
                "Puente web no disponible (resultado): " + e.Message);
            return false;
        }
#else
        return false;
#endif
    }

    public static bool NotifySaved(string json)
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        try
        {
            MoonlanderNotifySaved(json);
            return true;
        }
        catch (System.Exception e)
        {
            UnityEngine.Debug.LogWarning(
                "Puente web no disponible (guardado): " + e.Message);
            return false;
        }
#else
        return false;
#endif
    }

    public static bool NotifyAuthRequired()
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        try
        {
            MoonlanderNotifyAuthRequired();
            return true;
        }
        catch (System.Exception e)
        {
            UnityEngine.Debug.LogWarning(
                "Puente web no disponible (auth): " + e.Message);
            return false;
        }
#else
        return false;
#endif
    }

    /** Telemetría del HUD a ~12 Hz: la web dibuja los instrumentos. */
    public static bool NotifyTelemetry(string json)
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        try
        {
            MoonlanderNotifyTelemetry(json);
            return true;
        }
        catch (System.Exception e)
        {
            UnityEngine.Debug.LogWarning(
                "Puente web no disponible (telemetría): " + e.Message);
            return false;
        }
#else
        return false;
#endif
    }

    /**
     * En carrera: (re)arranca un descenso (cada RETRY recarga la
     * escena). La web vuelve el estado del vuelo a `flying` y limpia
     * el marcador de la última jugada.
     */
    public static bool NotifyRaceStart()
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        try
        {
            MoonlanderNotifyRaceStart();
            return true;
        }
        catch (System.Exception e)
        {
            UnityEngine.Debug.LogWarning(
                "Puente web no disponible (carrera): " + e.Message);
            return false;
        }
#else
        return false;
#endif
    }
}
