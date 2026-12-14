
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
    public long timeMs;
}

public class APIManager : MonoBehaviour
{
    private const string API_URL =
        "https://transcendence-frontend-vert.vercel.app/api/matches";

    public void SendMatch(MatchPayload payload)
    {
        StartCoroutine(PostMatch(payload));
    }

    private IEnumerator PostMatch(MatchPayload payload)
    {
        string json = JsonUtility.ToJson(payload);

        Debug.Log("Enviando resultado:");
        Debug.Log(json);

        using (UnityWebRequest request =
            new UnityWebRequest(API_URL, "POST"))
        {
            byte[] body = System.Text.Encoding.UTF8.GetBytes(json);

            request.uploadHandler = new UploadHandlerRaw(body);
            request.downloadHandler = new DownloadHandlerBuffer();

            request.SetRequestHeader(
                "Content-Type", "application/json");

            request.SetRequestHeader(
                "Accept", "application/json");

            yield return request.SendWebRequest();

            Debug.Log("HTTP Status: " + request.responseCode);
            Debug.Log("Respuesta API: " + request.downloadHandler.text);

            if (request.result == UnityWebRequest.Result.Success)
            {
                Debug.Log("Resultado enviado correctamente.");
            }
            else
            {
                Debug.LogError(
                    "Error enviando resultado: " + request.error);
            }
        }
    }
}
