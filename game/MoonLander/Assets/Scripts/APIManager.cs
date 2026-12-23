
using System;
using System.Collections;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.InputSystem.Controls;
using UnityEngine.Networking;

[Serializable]
public class MatchPayload
{
    public string mode = "landing";
    public int score;
    public float maxSpeed;
    public float avgSpeed;
    public float distance;
    public float terrainTons;
    public int asteroidsDestroyed;
    public int playerHits;
    public bool hitAllPlayers;
    // Combustible consumido en la partida. No desbloquea nada: se
    // guarda para poder rankear por él (?metric=fuel).
    public float fuel;
    public long timeMs;
}

/** Envoltorio del 201 del backend: { success, data, error }. */
[Serializable]
public class MatchResponse
{
    public bool success;
    public MatchResponseData data;
}

[Serializable]
public class MatchResponseData
{
    public RecordedMatch match;
    public UnlockedTier[] unlocked;
}

[Serializable]
public class RecordedMatch
{
    public string id;
    public string recordedAt;
}

[Serializable]
public class UnlockedTier
{
    public string code;
    public int tier;
}

/** Fin de partida para el modal de la web (evento match-result). */
[Serializable]
public class MatchResultEvent
{
    public string outcome;
    public string title;
    public string subtitle;
    public int points;
    public int multiplier;
    public float quality;
}

/** Confirmación de guardado para la web (evento match-saved). */
[Serializable]
public class MatchSavedEvent
{
    public string matchId;
    public UnlockedTier[] unlocked;
}

/** Teclas enviadas desde la web (opciones del menú del módulo). */
[Serializable]
public class KeyBindings
{
    public string[] left;
    public string[] right;
    public string[] thrust;
}

/**
 * El puente del juego al backend: Unity no puede leer la cookie
 * httpOnly, así que esta ruta —con el mismo origen que la página—
 * la reenvía con Bearer. Cada partida se manda UNA sola vez; si la
 * red falla se reintenta con el MISMO body (el backend no tiene
 * idempotencia: un doble envío contaría dos veces), y solo se da por
 * enviado con un 2xx.
 */
public class APIManager : MonoBehaviour
{
    /** Respaldo si la página no da un origen http(s) utilizable. */
    private const string FALLBACK_ORIGIN =
        "https://transcendence-frontend-vert.vercel.app";

    private const int MAX_ATTEMPTS = 3;
    private const float RETRY_DELAY_SECONDS = 2f;

    private static APIManager instance;

    /**
     * Modo elegido en la web. Lo pinta el frontend con SendMessage
     * al arrancar; vacío mientras no llegue, y entonces decide el
     * hash de la URL (`#mode=...`), con "landing" como último
     * recurso.
     */
    public static string SelectedMode = "";

    /**
     * Teclas por acción. Los defaults replican los controles de
     * siempre (flechas + WASD + espacio); la web los sustituye con
     * `SetBindings` desde su pantalla de opciones y se guardan en
     * `localStorage` del navegador.
     */
    public static string[] LeftKeys = { "ArrowLeft", "KeyA" };
    public static string[] RightKeys = { "ArrowRight", "KeyD" };
    public static string[] ThrustKeys = { "Space", "ArrowUp", "KeyW" };

    /**
     * Entrada táctil (móvil): la web la manda con
     * `SendMessage("SetTouch", "left:1")`. Vive aquí y no en el
     * `LanderController` porque es estado global como las teclas, y
     * así sobrevive a la recarga de la escena igual que ellas. En
     * móvil no hay teclado (`Keyboard.current == null`), así que sin
     * esto no habría forma de volar.
     */
    public static bool TouchLeft;
    public static bool TouchRight;
    public static bool TouchThrust;

    /** `SetTouch("thrust:1" | "left:0" | …)` desde los botones táctiles. */
    public void SetTouch(string command)
    {
        if (string.IsNullOrEmpty(command))
            return;

        string[] parts = command.Split(':');

        if (parts.Length != 2)
            return;

        bool pressed = parts[1] == "1";

        switch (parts[0])
        {
            case "left": TouchLeft = pressed; break;
            case "right": TouchRight = pressed; break;
            case "thrust": TouchThrust = pressed; break;
        }
    }

    /** Pausa del módulo: `Time.timeScale = 0` congela física y
        cronómetro (el tiempo pausado no cuenta en `timeMs`).
        Idempotente: los reintentos del frontend reenvían el estado
        hasta que la escena exista, y si ya está en ese estado no se
        vuelve a loguear. */
    public void SetPaused(string paused)
    {
        bool wantPause = paused == "1";

        if ((Time.timeScale == 0f) == wantPause)
            return;

        Time.timeScale = wantPause ? 0f : 1f;

        Debug.Log(
            wantPause ? "PARTIDA EN PAUSA" : "PARTIDA REANUDADA"
        );
    }

    /** JSON `{ left:[…], right:[…], thrust:[…] }` desde la web. */
    public void SetBindings(string json)
    {
        try
        {
            KeyBindings parsed = JsonUtility.FromJson<KeyBindings>(json);

            if (parsed == null)
                return;

            bool changed = false;

            if (parsed.left != null && parsed.left.Length > 0 &&
                !SameCodes(LeftKeys, parsed.left))
            {
                LeftKeys = parsed.left;
                changed = true;
            }

            if (parsed.right != null && parsed.right.Length > 0 &&
                !SameCodes(RightKeys, parsed.right))
            {
                RightKeys = parsed.right;
                changed = true;
            }

            if (parsed.thrust != null && parsed.thrust.Length > 0 &&
                !SameCodes(ThrustKeys, parsed.thrust))
            {
                ThrustKeys = parsed.thrust;
                changed = true;
            }

            if (!changed)
                return;

            Debug.Log(
                "Bindings actualizados | left=[" + string.Join(", ", LeftKeys) +
                "] right=[" + string.Join(", ", RightKeys) +
                "] thrust=[" + string.Join(", ", ThrustKeys) + "]"
            );
        }
        catch (Exception)
        {
            // JSON ilegible: se quedan los defaults.
        }
    }

    /** ¿Son la misma lista de teclas, en el mismo orden? */
    private static bool SameCodes(string[] a, string[] b)
    {
        if (a == null || b == null || a.Length != b.Length)
            return false;

        for (int i = 0; i < a.Length; i++)
        {
            if (a[i] != b[i])
                return false;
        }

        return true;
    }

    /** ¿Pulsada alguna de las teclas de esa acción? */
    public static bool AnyPressed(Keyboard keyboard, string[] codes)
    {
        if (keyboard == null || codes == null)
            return false;

        foreach (string code in codes)
        {
            KeyControl control = ControlFor(keyboard, code);

            if (control != null && control.isPressed)
                return true;
        }

        return false;
    }

    /**
     * `event.code` del navegador → control de Input System. La lista
     * tiene que coincidir con `SUPPORTED_CODES` en src/lib/game-controls.ts.
     */
    private static KeyControl ControlFor(Keyboard keyboard, string code)
    {
        switch (code)
        {
            case "ArrowLeft": return keyboard.leftArrowKey;
            case "ArrowRight": return keyboard.rightArrowKey;
            case "ArrowUp": return keyboard.upArrowKey;
            case "ArrowDown": return keyboard.downArrowKey;
            case "Space": return keyboard.spaceKey;
            case "KeyW": return keyboard.wKey;
            case "KeyA": return keyboard.aKey;
            case "KeyS": return keyboard.sKey;
            case "KeyD": return keyboard.dKey;
            default: return null;
        }
    }

    /**
     * Instancia única: se crea sola al primer uso, sin tocar la
     * escena. Tras recargar la escena el objeto muere y el `== null`
     * de Unity la marca como caída, así que se vuelve a crear.
     */
    private void Awake()
    {
        // Sobrevive a la recarga de escena (RETRY): un POST de partida
        // en vuelo no muere con la escena vieja.
        if (instance == null)
        {
            instance = this;
            DontDestroyOnLoad(gameObject);
        }
        else if (instance != this)
        {
            Destroy(gameObject);
        }
    }

    /** Limpia la entrada táctil transitoria (arranque de cada partida). */
    public static void ResetTransientInput()
    {
        TouchLeft = false;
        TouchRight = false;
        TouchThrust = false;
    }

    /** Descongela la nave en carrera: la web avisa el GO (ambos listos). */
    public void BeginDescent()
    {
        LanderController lander = FindAnyObjectByType<LanderController>();
        if (lander != null)
            lander.BeginDescent();
    }

    public static APIManager Ensure()
    {
        if (instance == null)
        {
            var go = new GameObject("APIManager");
            instance = go.AddComponent<APIManager>();
        }
        return instance;
    }

    /** Llamado desde la web (`SendMessage`) al arrancar la partida. */
    public void SetMode(string mode)
    {
        SelectedMode = mode;
        Debug.Log("Modo recibido de la web: " + mode);
    }

    /**
     * Reinicio desde el modal de la web (`SendMessage("Restart")`):
     * recarga la escena entera, como el botón RESTART del menú de
     * Unity. Lleva parámetro aunque lo ignore porque `SendMessage`
     * desde JS siempre manda uno.
     */
    public void Restart(string _)
    {
        if (GameManager.Instance != null)
            GameManager.Instance.RestartGame();
    }

    public void SendMatch(MatchPayload payload)
    {
        StartCoroutine(PostMatch(payload));
    }

    /**
     * Origen de la página + `/api/matches`. En mismo origen las
     * cookies viajan solas y no hay CORS, y funciona igual en local
     * (localhost) y en Vercel sin cambiar la URL.
     */
    private static string Endpoint()
    {
        string page = Application.absoluteURL;

        if (Uri.TryCreate(page, UriKind.Absolute, out Uri uri) &&
            (uri.Scheme == "http" || uri.Scheme == "https"))
        {
            return uri.GetLeftPart(UriPartial.Authority) + "/api/matches";
        }

        return FALLBACK_ORIGIN + "/api/matches";
    }

    /**
     * Modo de la partida: el que mandó la web por SendMessage, o el
     * que la web dejó en `sessionStorage` antes de arrancar Unity
     * (la URL ya no lleva `#mode=…`; el hash queda solo como
     * respaldo para enlaces escritos a mano).
     */
    public static string ResolveMode()
    {
        if (SelectedMode == "landing" || SelectedMode == "race")
            return SelectedMode;

        string sessionMode = WebBridge.SessionValue("moonlander.mode");
        if (sessionMode == "race" || sessionMode == "landing")
            return sessionMode;

        string page = Application.absoluteURL ?? "";
        int hashIndex = page.IndexOf('#');
        if (hashIndex >= 0)
        {
            foreach (string pair in page.Substring(hashIndex + 1).Split('&'))
            {
                if (pair == "mode=race")
                    return "race";
                if (pair == "mode=landing")
                    return "landing";
            }
        }

        return "landing";
    }

    private IEnumerator PostMatch(MatchPayload payload)
    {
        string json = JsonUtility.ToJson(payload);
        string url = Endpoint();

        Debug.Log("Enviando resultado: " + json);

        for (int attempt = 1; attempt <= MAX_ATTEMPTS; attempt++)
        {
            using (UnityWebRequest request =
                new UnityWebRequest(url, "POST"))
            {
                byte[] body = System.Text.Encoding.UTF8.GetBytes(json);

                request.uploadHandler = new UploadHandlerRaw(body);
                request.downloadHandler = new DownloadHandlerBuffer();

                request.SetRequestHeader(
                    "Content-Type", "application/json");

                request.SetRequestHeader(
                    "Accept", "application/json");

                yield return request.SendWebRequest();

                Debug.Log(
                    "HTTP Status: " + request.responseCode +
                    " (intento " + attempt + "/" + MAX_ATTEMPTS + ")");

                if (request.result == UnityWebRequest.Result.Success)
                {
                    HandleSuccess(request.downloadHandler.text);
                    yield break;
                }

                // 401: sin sesión en la web (nadie logueado o caducada).
                // Reintentar no sirve —el body no es el problema—: se
                // avisa a la página y ella redirige al login. Es un
                // camino gestionado (la web ya enseña el aviso), así
                // que se registra como aviso y no como error.
                if (request.result ==
                        UnityWebRequest.Result.ProtocolError &&
                    request.responseCode == 401)
                {
                    Debug.LogWarning(
                        "Error enviando resultado: HTTP/1.1 401 " +
                        "Unauthorized (sin sesión)");
                    WebBridge.NotifyAuthRequired();
                    yield break;
                }

                // 4xx: el rechazo es del cuerpo o de la sesión; con el
                // mismo body no se va a aceptar, así que no se insiste.
                bool rejected =
                    request.result ==
                        UnityWebRequest.Result.ProtocolError &&
                    request.responseCode >= 400 &&
                    request.responseCode < 500;

                if (rejected || attempt == MAX_ATTEMPTS)
                {
                    Debug.LogError(
                        "Error enviando resultado: " + request.error);
                    yield break;
                }
            }

            yield return new WaitForSeconds(RETRY_DELAY_SECONDS);
        }
    }

    /**
     * Lee el 201: `{ match: { id }, unlocked: [...] }`. Los logros ya
     * están guardados en el backend en este punto; se avisa a la web
     * para que el modal de resultado los enseñe (y si no hay página
     * que avisar —Editor—, se deja constancia en el log).
     */
    private void HandleSuccess(string body)
    {
        Debug.Log("Respuesta API: " + body);

        MatchResponse parsed = null;
        try
        {
            parsed = JsonUtility.FromJson<MatchResponse>(body);
        }
        catch (Exception)
        {
            // Respuesta ilegible pero con 2xx: la partida sí se guardó.
        }

        if (parsed == null || parsed.data == null ||
            parsed.data.match == null)
        {
            Debug.Log("Resultado enviado correctamente.");
            return;
        }

        int unlockedCount = parsed.data.unlocked != null
            ? parsed.data.unlocked.Length
            : 0;

        Debug.Log(
            "Partida guardada " + parsed.data.match.id +
            " | logros desbloqueados: " + unlockedCount);

        MatchSavedEvent saved = new MatchSavedEvent
        {
            matchId = parsed.data.match.id,
            unlocked = parsed.data.unlocked ?? new UnlockedTier[0],
        };

        WebBridge.NotifySaved(JsonUtility.ToJson(saved));
    }
}
