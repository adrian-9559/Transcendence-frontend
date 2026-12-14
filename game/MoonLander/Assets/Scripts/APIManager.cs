
using System;
using System.Collections;
using UnityEngine;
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
     * Instancia única: se crea sola al primer uso, sin tocar la
     * escena. Tras recargar la escena el objeto muere y el `== null`
     * de Unity la marca como caída, así que se vuelve a crear.
     */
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
     * Modo de la partida: el que mandó la web, o el del hash
     * (`#mode=landing|race`) escrito antes de arrancar Unity.
     */
    public static string ResolveMode()
    {
        if (SelectedMode == "landing" || SelectedMode == "race")
            return SelectedMode;

        string page = Application.absoluteURL;
        if (page != null && page.Contains("mode=race"))
            return "race";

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
     * están guardados en el backend en este punto; aquí solo se deja
     * constancia (el aviso en pantalla es cosa de la web).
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
    }
}
