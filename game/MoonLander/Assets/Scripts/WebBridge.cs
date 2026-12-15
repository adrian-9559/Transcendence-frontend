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
#endif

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
}
