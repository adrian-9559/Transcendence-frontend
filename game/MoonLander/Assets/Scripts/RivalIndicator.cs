using System;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

/**
 * Indicador del rival para mode=race: un chip de estado en una
 * esquina ("RIVAL: 2 · VOLANDO") y un marcador sobre la posición del
 * rival —diamante cuando está en pantalla, flecha en el borde cuando
 * se sale de la cámara—. La web le manda el estado con
 * `SendMessage("RivalIndicator", "SetRival", json)` a ~4 Hz.
 *
 * Toda la UI se crea por código (patrón `EnsureResultPanel`): no se
 * toca la escena .unity.
 */
public class RivalIndicator : MonoBehaviour
{
    /** Datos que manda la web (el `progress` reenviado como `rival`). */
    [Serializable]
    private class RivalData
    {
        public float x;
        public float y;
        public int landings;
        public string state = "flying"; // "flying" | "landed" | "crashed"
    }

    // Colores del tema del HUD: neon blanco (safeSpeedColor del
    // HUDController / successColor del GameManager) y alerta
    // (crashColor, #FF3B52).
    private static readonly Color NeonColor =
        new Color(0.949f, 0.996f, 1f);
    private static readonly Color CrashColor =
        new Color(1f, 0.231f, 0.322f); // #FF3B52
    private static readonly Color ChipBackColor =
        new Color(0.02f, 0.03f, 0.04f, 0.9f); // chip al 90%

    /** Margen del borde para la flecha y para considerar "en pantalla". */
    private const float EdgeMargin = 48f;
    /** Suavidad del seguimiento del marcador (sin saltos). */
    private const float FollowSpeed = 10f;

    private static RivalIndicator instance;
    private static Sprite arrowSprite;

    private RivalData rival;
    private bool hasRival;

    private RectTransform markerRect;
    private RectTransform arrowRect;
    private RectTransform chipRect;
    private TMP_Text chipText;

    // Posición suavizada en pantalla (no salta entre actualizaciones).
    private Vector3 smoothScreenPos;
    private bool smoothReady;

    /**
     * Auto-creación al arrancar (patrón `APIManager.Ensure()`): la web
     * solo conoce el nombre "RivalIndicator" y no puede tocar la
     * escena. `DontDestroyOnLoad` la sobrevive a la recarga del RETRY.
     */
    [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
    private static void Bootstrap()
    {
        Ensure();
    }

    /** Instancia única: crea el objeto solo si no existe ya. */
    public static RivalIndicator Ensure()
    {
        if (instance == null)
        {
            var go = new GameObject("RivalIndicator");
            go.AddComponent<RivalIndicator>();
        }
        return instance;
    }

    private void Awake()
    {
        instance = this;
        DontDestroyOnLoad(gameObject);
    }

    private void Start()
    {
        // Solo en modo carrera: fuera de él el objeto queda inactivo
        // y la web no le manda nada.
        if (APIManager.ResolveMode() != "race")
        {
            gameObject.SetActive(false);
            return;
        }

        BuildUi();
    }

    /** JSON `{ x, y, landings, state }` desde la web (SendMessage). */
    public void SetRival(string json)
    {
        if (string.IsNullOrEmpty(json))
            return;

        RivalData data;
        try
        {
            data = JsonUtility.FromJson<RivalData>(json);
        }
        catch (Exception)
        {
            return; // JSON ilegible: se ignora, llegará el siguiente.
        }

        if (data == null)
            return;

        if (!hasRival)
        {
            Debug.Log(
                "RivalIndicator: rival localizado | x: " + data.x +
                " | y: " + data.y +
                " | aterrizajes: " + data.landings +
                " | estado: " + data.state);
        }

        rival = data;
        hasRival = true;
        RefreshChip();
    }

    /** UI entera por código: canvas overlay propio, chip y marcadores. */
    private void BuildUi()
    {
        // Canvas propio en screen-space overlay: por encima del HUD
        // de la escena (sortingOrder alto) sin tocar la escena. Va
        // colgando del indicador: así lo mueve DontDestroyOnLoad en
        // el RETRY (recarga de escena) y no se queda huérfano.
        GameObject canvasGo = new GameObject(
            "RivalCanvas",
            typeof(RectTransform),
            typeof(Canvas));

        RectTransform canvasRect =
            canvasGo.GetComponent<RectTransform>();
        canvasRect.SetParent(transform, false);
        canvasRect.anchorMin = Vector2.zero;
        canvasRect.anchorMax = Vector2.one;
        canvasRect.offsetMin = Vector2.zero;
        canvasRect.offsetMax = Vector2.zero;

        Canvas canvas = canvasGo.GetComponent<Canvas>();
        canvas.renderMode = RenderMode.ScreenSpaceOverlay;
        canvas.sortingOrder = 300;

        // Chip en la esquina superior derecha: fondo casi negro al
        // 90% y texto neon en mayúsculas, como los menús de la web.
        GameObject chipGo = new GameObject(
            "Chip",
            typeof(RectTransform),
            typeof(Image));

        chipRect = chipGo.GetComponent<RectTransform>();
        chipRect.SetParent(canvasRect, false);
        chipRect.anchorMin = new Vector2(1f, 1f);
        chipRect.anchorMax = new Vector2(1f, 1f);
        chipRect.pivot = new Vector2(1f, 1f);
        chipRect.anchoredPosition = new Vector2(-16f, -16f);
        chipRect.sizeDelta = new Vector2(240f, 40f);

        Image back = chipGo.GetComponent<Image>();
        back.color = ChipBackColor;
        back.raycastTarget = false; // no tapa los toques del juego

        GameObject labelGo = new GameObject(
            "Label",
            typeof(RectTransform));

        RectTransform labelRect = labelGo.GetComponent<RectTransform>();
        labelRect.SetParent(chipRect, false);
        labelRect.anchorMin = Vector2.zero;
        labelRect.anchorMax = Vector2.one;
        labelRect.offsetMin = new Vector2(14f, 4f);
        labelRect.offsetMax = new Vector2(-14f, -4f);

        chipText = labelGo.AddComponent<TextMeshProUGUI>();
        chipText.text = "RIVAL: 0 · VOLANDO";
        chipText.fontSize = 20f;
        chipText.enableAutoSizing = true;
        chipText.fontSizeMin = 12f;
        chipText.fontSizeMax = 26f;
        chipText.fontStyle = FontStyles.Bold;
        chipText.alignment = TextAlignmentOptions.Center;
        chipText.color = NeonColor;
        chipText.raycastTarget = false;
        chipText.textWrappingMode = TextWrappingModes.NoWrap;
        chipRect.sizeDelta =
            new Vector2(chipText.preferredWidth + 28f, 40f);

        // Marcador (diamante: cuadrado girado 45°) sobre el rival
        // cuando está en pantalla.
        GameObject markerGo = new GameObject(
            "Marker",
            typeof(RectTransform),
            typeof(Image));

        markerRect = markerGo.GetComponent<RectTransform>();
        markerRect.SetParent(canvasRect, false);
        markerRect.anchorMin = new Vector2(0.5f, 0.5f);
        markerRect.anchorMax = new Vector2(0.5f, 0.5f);
        markerRect.pivot = new Vector2(0.5f, 0.5f);
        markerRect.sizeDelta = new Vector2(18f, 18f);
        markerRect.localRotation = Quaternion.Euler(0f, 0f, 45f);

        Image markerImg = markerGo.GetComponent<Image>();
        markerImg.color = NeonColor;
        markerImg.raycastTarget = false;
        markerGo.SetActive(false);

        // Flecha en el borde cuando el rival queda fuera de la cámara.
        GameObject arrowGo = new GameObject(
            "Arrow",
            typeof(RectTransform),
            typeof(Image));

        arrowRect = arrowGo.GetComponent<RectTransform>();
        arrowRect.SetParent(canvasRect, false);
        arrowRect.anchorMin = new Vector2(0.5f, 0.5f);
        arrowRect.anchorMax = new Vector2(0.5f, 0.5f);
        arrowRect.pivot = new Vector2(0.5f, 0.5f);
        arrowRect.sizeDelta = new Vector2(36f, 36f);

        Image arrowImg = arrowGo.GetComponent<Image>();
        arrowImg.sprite = ArrowSprite();
        arrowImg.color = NeonColor;
        arrowImg.raycastTarget = false;
        arrowGo.SetActive(false);
    }

    /**
     * Triángulo apuntando arriba, pintado a mano en una textura:
     * sin sprite el `Image` sale como cuadrado y no se leería como
     * flecha.
     */
    private static Sprite ArrowSprite()
    {
        if (arrowSprite != null)
            return arrowSprite;

        const int size = 64;
        Texture2D tex = new Texture2D(
            size, size, TextureFormat.RGBA32, false);

        for (int py = 0; py < size; py++)
        {
            // 0 abajo (base) → 1 arriba (punta): el ancho se estrecha.
            float ny = (py + 0.5f) / size;
            float halfWidth = (1f - ny) * 0.85f;

            for (int px = 0; px < size; px++)
            {
                float nx = Mathf.Abs((px + 0.5f) / size * 2f - 1f);
                tex.SetPixel(px, py,
                    nx <= halfWidth ? Color.white : Color.clear);
            }
        }

        tex.Apply(false);
        tex.filterMode = FilterMode.Bilinear;

        arrowSprite = Sprite.Create(
            tex,
            new Rect(0f, 0f, size, size),
            new Vector2(0.5f, 0.5f),
            64f);

        return arrowSprite;
    }

    private void Update()
    {
        if (!hasRival || rival == null || markerRect == null)
            return;

        // Explotado: el chip ya avisa en rojo y el marcador se apaga.
        if (rival.state == "crashed")
        {
            markerRect.gameObject.SetActive(false);
            arrowRect.gameObject.SetActive(false);
            return;
        }

        Camera cam = Camera.main;
        if (cam == null)
            return;

        Vector3 screenPos = cam.WorldToScreenPoint(
            new Vector3(rival.x, rival.y, 0f));

        bool onScreen =
            screenPos.z > 0f &&
            screenPos.x >= EdgeMargin &&
            screenPos.x <= Screen.width - EdgeMargin &&
            screenPos.y >= EdgeMargin &&
            screenPos.y <= Screen.height - EdgeMargin;

        Vector3 target = onScreen ? screenPos : EdgePoint(screenPos);

        // Seguimiento suave: los datos llegan a ~4 Hz y sin esto el
        // marcador saltaría de posición en cada mensaje.
        if (!smoothReady)
        {
            smoothScreenPos = target;
            smoothReady = true;
        }
        else
        {
            smoothScreenPos = Vector3.Lerp(
                smoothScreenPos,
                target,
                Mathf.Clamp01(Time.deltaTime * FollowSpeed));
        }

        Vector2 center =
            new Vector2(Screen.width, Screen.height) * 0.5f;

        markerRect.gameObject.SetActive(onScreen);
        arrowRect.gameObject.SetActive(!onScreen);

        if (onScreen)
        {
            markerRect.anchoredPosition =
                smoothScreenPos - (Vector3)center;
        }
        else
        {
            arrowRect.anchoredPosition =
                smoothScreenPos - (Vector3)center;

            // La flecha apunta hacia el rival (hacia fuera).
            Vector2 delta = (Vector2)smoothScreenPos - center;
            float angle =
                Mathf.Atan2(delta.y, delta.x) * Mathf.Rad2Deg - 90f;
            arrowRect.localRotation = Quaternion.Euler(0f, 0f, angle);
        }
    }

    /**
     * Punto del borde de la pantalla en la dirección del rival: la
     * recta desde el centro hasta su posición, recortada al
     * rectángulo interior (margen `EdgeMargin`).
     */
    private static Vector3 EdgePoint(Vector3 screenPos)
    {
        Vector2 center =
            new Vector2(Screen.width, Screen.height) * 0.5f;

        Vector2 delta = (Vector2)screenPos - center;
        if (delta.sqrMagnitude < 1f)
            delta = Vector2.up;

        float halfW = Screen.width * 0.5f - EdgeMargin;
        float halfH = Screen.height * 0.5f - EdgeMargin;

        float tx = Mathf.Abs(delta.x) > 0.001f
            ? halfW / Mathf.Abs(delta.x)
            : float.MaxValue;
        float ty = Mathf.Abs(delta.y) > 0.001f
            ? halfH / Mathf.Abs(delta.y)
            : float.MaxValue;

        float t = Mathf.Min(1f, Mathf.Min(tx, ty));
        return center + delta * t;
    }

    /** Chip: "RIVAL: 2 · VOLANDO" (EXPLOTADO en rojo si explota). */
    private void RefreshChip()
    {
        if (chipText == null || chipRect == null || rival == null)
            return;

        bool crashed = rival.state == "crashed";

        string stateText =
            crashed ? "EXPLOTADO" :
            rival.state == "landed" ? "ATERRIZADO" :
            "VOLANDO";

        string colorHex = ColorUtility.ToHtmlStringRGB(
            crashed ? CrashColor : NeonColor);

        chipText.text =
            "RIVAL: " + rival.landings +
            " · <color=#" + colorHex + ">" + stateText + "</color>";

        // El chip se ajusta al texto: el contador crece con los
        // aterrizajes.
        chipRect.sizeDelta =
            new Vector2(chipText.preferredWidth + 28f, 40f);
    }
}
