using System;
using System.Collections.Generic;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

/**
 * Indicador del rival para mode=race: un chip de estado en una
 * esquina ("RIVAL: 2 · VOLANDO") y un marcador sobre la posición del
 * rival —diamante cuando está en pantalla, flecha en el borde cuando
 * se sale de la cámara—. La web le manda el estado con
 * `SendMessage("RivalIndicator", "SetRival", json)` a ~10 Hz, y aquí
 * se interpola con un búfer de muestras (ver `SampleRival`) para que
 * la nave rival se mueva continua y no a saltos entre mensajes.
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
        // Nombre visible del rival (el chip lo enseña si llega).
        public string name;
        // Turbo e inclinación del rival: el humano los manda tal cual;
        // sin dato, la inclinación sale de su velocidad.
        public bool thrust;
        public bool hasThrust;
        public float angle;
        public bool hasAngle;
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

    private GameObject uiCanvas;
    private bool uiBuilt;
    private float lastRivalAt = -10f;
    private RectTransform markerRect;
    private RectTransform arrowRect;
    private RectTransform chipRect;
    private TMP_Text chipText;

    // Nave rival en el mundo (sprite del lander + turbina en capas,
    // como los FX del jugador), .
    // Reemplaza al diamante cuando hay sprite que pintar.
    private GameObject rivalShip;
    private SpriteRenderer rivalShipRenderer;
    private bool hullSpriteReady;
    private float hullRetryAt;
    private float hullNozzleOffset = 0.2f;
    private SpriteRenderer flameGlow;
    private SpriteRenderer flameOuter;
    private SpriteRenderer flameCore;
    private SpriteRenderer flameFlash;
    private float ignition;
    private float ignitionPulse;
    private bool prevThrusting;
    private float flickerSeed;
    private Vector3 smoothWorldPos;
    private bool smoothWorldReady;
    // Muestras recibidas en orden, con la velocidad suavizada de cada
    // una: banca, turbo inferido y extrapolación salen de aquí. La
    // posición que se PINTA se interpola en este búfer con un
    // retraso corto (RenderDelay) — continuo entre mensajes en vez
    // de perseguir la última muestra como antes (parar-arrancar).
    private struct RivalSample
    {
        public Vector3 pos;
        public float angle;
        public bool hasAngle;
        public bool thrust;
        public bool hasThrust;
        public string state;
        public float time;
        public Vector2 vel;
    }

    private readonly List<RivalSample> samples = new List<RivalSample>();
    private const float RenderDelay = 0.15f;
    private const float MaxExtrapolation = 0.3f;
    private Vector2 lastSampleVel;
    private Vector2 sampleVel;
    private float lastSampleTime = -10f;
    private float shipAngle;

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
        // La UI se construye siempre y el objeto nunca se desactiva:
        // desactivarlo dejaría la carrera sin indicador para siempre
        // si el modo se resolviera tarde. Fuera de carrera el canvas
        // queda oculto; un `SetRival` recibido es prueba de carrera.
        BuildUi();
        if (APIManager.ResolveMode() != "race" && uiCanvas != null)
            uiCanvas.SetActive(false);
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

        // Frame incompleto o de otra versión: ni al origen ni inventado.
        if (float.IsNaN(data.x) || float.IsInfinity(data.x) ||
            float.IsNaN(data.y) || float.IsInfinity(data.y))
        {
            return;
        }
        if (data.state != "flying" && data.state != "landed" &&
            data.state != "crashed")
        {
            return;
        }
        data.landings = Mathf.Max(0, data.landings);
        if (!uiBuilt)
            BuildUi();
        if (uiCanvas != null && !uiCanvas.activeSelf)
            uiCanvas.SetActive(true);
        lastRivalAt = Time.unscaledTime;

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
        PushSample(data);
        RefreshChip();
    }

    /** Limpia el rival actual (nueva carrera/descenso o silencio). */
    public static void ClearActive()
    {
        if (instance != null)
            instance.ClearRival();
    }

    /** Olvida la última posición recibida y oculta todo el indicador. */
    public void ClearRival()
    {
        hasRival = false;
        rival = null;
        samples.Clear();
        smoothReady = false;
        smoothWorldReady = false;
        sampleVel = Vector2.zero;
        lastSampleVel = Vector2.zero;
        shipAngle = 0f;
        ignition = 0f;
        ignitionPulse = 0f;
        prevThrusting = false;
        if (markerRect != null) markerRect.gameObject.SetActive(false);
        if (arrowRect != null) arrowRect.gameObject.SetActive(false);
        if (chipRect != null) chipRect.gameObject.SetActive(false);
        if (rivalShip != null) rivalShip.SetActive(false);
        SetFlamesEnabled(false);
    }

    /**
     * Guarda la muestra recién recibida con su velocidad suavizada
     * (vecina contra vecina, no por frame). Un salto grande o una
     * pausa larga entre muestras (nuevo descenso) vacía el búfer:
     * interpolar desde la posición vieja cruzaría el mapa.
     */
    private void PushSample(RivalData data)
    {
        float now = Time.time;
        Vector3 pos = new Vector3(data.x, data.y, -0.1f);

        if (samples.Count > 0)
        {
            RivalSample prev = samples[samples.Count - 1];
            float dt = now - prev.time;
            float dist = Vector3.Distance(pos, prev.pos);
            if (dt > 0.03f && dt < 1.5f && dist < 25f)
            {
                lastSampleVel = sampleVel;
                Vector2 rawVel = (Vector2)(pos - prev.pos) / dt;
                sampleVel = Vector2.Lerp(sampleVel, rawVel, 0.45f);
            }
            else
            {
                samples.Clear();
                smoothWorldReady = false;
                smoothReady = false;
                lastSampleVel = Vector2.zero;
                sampleVel = Vector2.zero;
            }
        }

        RivalSample s;
        s.pos = pos;
        s.angle = data.angle;
        s.hasAngle = data.hasAngle;
        s.thrust = data.thrust;
        s.hasThrust = data.hasThrust;
        s.state = data.state;
        s.time = now;
        s.vel = sampleVel;
        samples.Add(s);
        lastSampleTime = now;

        while (samples.Count > 2 && samples[0].time < now - 2f)
            samples.RemoveAt(0);
    }

    /**
     * Lee el búfer en `renderTime`: interpola entre las dos muestras
     * que lo envuelven; antes de la primera se queda en ella y
     * después de la última extrapola con su velocidad, tapado a
     * `MaxExtrapolation` segundos (y nada si ya no vuela). Es lo que
     * se pinta: continuo entre mensajes a 10 Hz sin el parar-arrancar
     * de perseguir la muestra más reciente.
     */
    private bool SampleRival(
        float renderTime,
        out Vector3 pos,
        out float angle,
        out bool hasAngle,
        out bool thrust,
        out bool hasThrust)
    {
        pos = Vector3.zero;
        angle = 0f;
        hasAngle = false;
        thrust = false;
        hasThrust = false;

        if (samples.Count == 0)
            return false;

        RivalSample first = samples[0];
        if (renderTime <= first.time)
        {
            pos = first.pos;
            angle = first.angle;
            hasAngle = first.hasAngle;
            thrust = first.thrust;
            hasThrust = first.hasThrust;
            return true;
        }

        for (int i = 0; i + 1 < samples.Count; i++)
        {
            RivalSample a = samples[i];
            RivalSample b = samples[i + 1];
            if (renderTime > b.time)
                continue;

            float span = Mathf.Max(0.0001f, b.time - a.time);
            float t = Mathf.Clamp01((renderTime - a.time) / span);
            pos = Vector3.Lerp(a.pos, b.pos, t);
            hasAngle = a.hasAngle && b.hasAngle;
            angle = hasAngle ? Mathf.LerpAngle(a.angle, b.angle, t) : a.angle;
            thrust = a.thrust;
            hasThrust = a.hasThrust;
            return true;
        }

        RivalSample last = samples[samples.Count - 1];
        float ahead = last.state == "flying"
            ? Mathf.Min(renderTime - last.time, MaxExtrapolation)
            : 0f;
        pos = last.pos + new Vector3(last.vel.x, last.vel.y, 0f) * ahead;
        angle = last.angle;
        hasAngle = last.hasAngle;
        thrust = last.thrust;
        hasThrust = last.hasThrust;
        return true;
    }

    /**
     * Posición del rival TAL Y COMO SE PINTA ahora mismo (con el
     * retraso de interpolación). La cámara la usa cuando el jugador
     * local se ha estrellado: sigue al que queda vivo. Falso si aún
     * no hay ninguna muestra.
     */
    public static bool TryGetDisplayWorld(out Vector3 pos)
    {
        pos = Vector3.zero;
        if (instance == null || !instance.hasRival)
            return false;

        return instance.SampleRival(
            Time.time - RenderDelay, out pos, out _, out _, out _, out _);
    }

    /** UI entera por código: canvas overlay propio, chip y marcadores. */
    private void BuildUi()
    {
        if (uiBuilt)
            return;
        uiBuilt = true;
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
        uiCanvas = canvasGo;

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
        chipRect.anchoredPosition = new Vector2(-16f, -64f);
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
        chipText.text = "RIVAL: 0 · " + StateText("flying");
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
        chipGo.SetActive(false);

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

        BuildShip();
    }

    /**
     * Nave rival en el mundo: casco del lander del jugador y turbina
     * en capas (glow + llama externa + núcleo + flash de ignición),
     * como `LanderEffects` del jugador. Los FX van en objetos del
     * mundo y se colocan cada frame en la tobera. Sin sprite
     * recuperable queda el diamante de siempre.
     */
    private void BuildShip()
    {
        rivalShip = new GameObject("RivalShip");
        rivalShip.transform.SetParent(transform, false);
        rivalShip.transform.localPosition = new Vector3(0f, -100f, -0.1f);
        rivalShipRenderer = rivalShip.AddComponent<SpriteRenderer>();
        rivalShipRenderer.sortingOrder = 3;
        rivalShipRenderer.color = Color.white;

        flickerSeed = UnityEngine.Random.Range(0f, 100f);
        TryLoadHullSprite();
        hullRetryAt = Time.time + 0.5f;

        Sprite flame = FlameSprite();
        Sprite soft = SoftSprite();
        flameGlow = CreateFxRenderer("RivalFlameGlow", soft, 4);
        flameOuter = CreateFxRenderer("RivalFlameOuter", flame, 5);
        flameCore = CreateFxRenderer("RivalFlameCore", flame, 6);
        flameFlash = CreateFxRenderer("RivalFlameFlash", soft, 7);
        rivalShip.SetActive(false);
    }

    /**
     * Recupera el sprite del casco del jugador (su propio renderer,
     * o el mayor que no sea FX generado). Se reintenta en `Update`
     * porque la auto-creación puede correr antes de que exista el
     * lander en la escena. Sin casco se queda el diamante.
     */
    private void TryLoadHullSprite()
    {
        LanderController lander = FindAnyObjectByType<LanderController>();
        if (lander == null || rivalShipRenderer == null)
            return;

        SpriteRenderer best = lander.GetComponent<SpriteRenderer>();
        if (best == null || best.sprite == null)
        {
            best = null;
            float bestArea = 0f;
            foreach (SpriteRenderer r in
                     lander.GetComponentsInChildren<SpriteRenderer>(true))
            {
                if (r.sprite == null ||
                    r.gameObject.name.StartsWith("Generated_"))
                {
                    continue;
                }
                float area = r.sprite.bounds.size.x * r.sprite.bounds.size.y;
                if (area > bestArea)
                {
                    bestArea = area;
                    best = r;
                }
            }
        }
        if (best == null || best.sprite == null)
            return;

        rivalShipRenderer.sprite = best.sprite;
        float scale = best.bounds.size.x > 0.01f &&
                      best.sprite.bounds.size.x > 0.01f
            ? best.bounds.size.x / best.sprite.bounds.size.x
            : 1f;
        rivalShip.transform.localScale = new Vector3(scale, scale, 1f);
        hullNozzleOffset =
            best.sprite.bounds.extents.y * scale - 0.01f;
        hullSpriteReady = true;
    }

    /** Renderer FX del rival en el mundo (sin padre casco: va por frame). */
    private SpriteRenderer CreateFxRenderer(
        string objectName, Sprite sprite, int sortingOrder)
    {
        GameObject go = new GameObject(objectName);
        go.transform.SetParent(transform, false);
        go.transform.localPosition = new Vector3(0f, -100f, 0f);
        SpriteRenderer renderer = go.AddComponent<SpriteRenderer>();
        renderer.sprite = sprite;
        renderer.sortingOrder = sortingOrder;
        renderer.enabled = false;
        return renderer;
    }

    /** Escala para que un sprite ocupe `width`×`height` de mundo. */
    private static Vector3 ScaleFor(Sprite sprite, float width, float height)
    {
        Vector3 size = sprite.bounds.size;
        return new Vector3(
            size.x > 0.01f ? width / size.x : 1f,
            size.y > 0.01f ? height / size.y : 1f,
            1f);
    }

    /** Círculo suave radial (glow y flash de ignición). */
    private static Sprite softSpriteCache;
    private static Sprite SoftSprite()
    {
        if (softSpriteCache != null) return softSpriteCache;
        const int size = 64;
        Texture2D tex = new Texture2D(
            size, size, TextureFormat.RGBA32, false);
        for (int py = 0; py < size; py++)
        {
            for (int px = 0; px < size; px++)
            {
                float dx = (px + 0.5f) / size * 2f - 1f;
                float dy = (py + 0.5f) / size * 2f - 1f;
                float d = Mathf.Sqrt(dx * dx + dy * dy);
                float a = Mathf.Clamp01(1f - d);
                tex.SetPixel(px, py, new Color(1f, 1f, 1f, a * a));
            }
        }
        tex.Apply(false);
        tex.filterMode = FilterMode.Bilinear;
        softSpriteCache = Sprite.Create(
            tex, new Rect(0f, 0f, size, size), new Vector2(0.5f, 0.5f), 64f);
        return softSpriteCache;
    }

    /** Llama procedural: lágrima con degradado vertical (blanco arriba). */
    private static Sprite flameSpriteCache;
    private static Sprite FlameSprite()
    {
        if (flameSpriteCache != null) return flameSpriteCache;
        const int w = 64, h = 128;
        Texture2D tex = new Texture2D(w, h, TextureFormat.RGBA32, false);
        for (int y = 0; y < h; y++)
        {
            float ny = (y + 0.5f) / h; // 0 abajo (punta) → 1 arriba (base)
            float half = Mathf.Pow(ny, 0.65f) * 0.92f;
            for (int x = 0; x < w; x++)
            {
                float nx = Mathf.Abs((x + 0.5f) / w * 2f - 1f);
                float edge = Mathf.Clamp01(1f - Mathf.Max(0f, nx - half) * 6f);
                float a = edge * (0.2f + 0.8f * ny);
                tex.SetPixel(x, y, new Color(1f, 1f, 1f, a));
            }
        }
        tex.Apply(false);
        tex.filterMode = FilterMode.Bilinear;
        flameSpriteCache = Sprite.Create(
            tex, new Rect(0f, 0f, w, h), new Vector2(0.5f, 1f), 64f);
        return flameSpriteCache;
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

        // Silencio largo del rival: el marcador no se queda congelado.
        if (Time.unscaledTime - lastRivalAt > 2.5f)
        {
            ClearRival();
            return;
        }

        // Explotado: el chip ya avisa en rojo y el marcador se apaga.
        if (rival.state == "crashed")
        {
            markerRect.gameObject.SetActive(false);
            arrowRect.gameObject.SetActive(false);
            if (rivalShip != null) rivalShip.SetActive(false);
            SetFlamesEnabled(false);
            ignition = 0f;
            prevThrusting = false;
            return;
        }

        Camera cam = Camera.main;
        if (cam == null)
            return;

        // Lo que se pinta sale del búfer interpolado (con su
        // retraso corto); sin muestras todavía, la última cruda.
        bool haveDisplay = SampleRival(
            Time.time - RenderDelay,
            out Vector3 dispPos,
            out float dispAngle,
            out bool dispHasAngle,
            out bool dispThrust,
            out bool dispHasThrust);
        Vector3 worldForScreen = haveDisplay
            ? dispPos
            : new Vector3(rival.x, rival.y, 0f);

        Vector3 screenPos = cam.WorldToScreenPoint(worldForScreen);

        bool onScreen =
            screenPos.z > 0f &&
            screenPos.x >= EdgeMargin &&
            screenPos.x <= Screen.width - EdgeMargin &&
            screenPos.y >= EdgeMargin &&
            screenPos.y <= Screen.height - EdgeMargin;

        Vector3 target = onScreen ? screenPos : EdgePoint(screenPos);

        // Seguimiento suave: los datos llegan a ~4 Hz y sin esto el
        // marcador saltaría de posición en cada mensaje.
        if (!smoothReady ||
            Vector3.Distance(target, smoothScreenPos) > Screen.width * 0.75f)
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

        // Nave rival en el mundo: se pinta en la posición
        // INTERPOLADA del búfer (continua entre mensajes a 10 Hz),
        // se inclina como su piloto (ángulo mandado, interpolado
        // entre muestras) o por su velocidad, y despliega la turbina
        // con encendido progresivo cuando su motor va encendido
        // —exactamente como la del jugador—.
        if (!hullSpriteReady && Time.time >= hullRetryAt)
        {
            TryLoadHullSprite();
            hullRetryAt = Time.time + 0.5f;
        }
        if (rivalShip != null && rivalShipRenderer != null &&
            rivalShipRenderer.sprite != null && haveDisplay)
        {
            smoothWorldPos = dispPos;
            smoothWorldReady = true;

            float targetAngle = dispHasAngle
                ? dispAngle
                : Mathf.Clamp(-sampleVel.x * 7f, -38f, 38f);
            shipAngle = Mathf.LerpAngle(
                shipAngle, targetAngle,
                Mathf.Clamp01(Time.deltaTime * 7f));

            rivalShip.transform.position = smoothWorldPos;
            rivalShip.transform.localRotation =
                Quaternion.Euler(0f, 0f, shipAngle);
            rivalShip.SetActive(onScreen);
            rivalShipRenderer.color = Color.white;

            UpdateFlame(Time.deltaTime, onScreen, dispThrust, dispHasThrust);
        }
        else
        {
            SetFlamesEnabled(false);
        }

        // Diamante solo de respaldo cuando no hay nave que pintar.
        bool showMarker = onScreen &&
            (rivalShipRenderer == null || rivalShipRenderer.sprite == null);
        markerRect.gameObject.SetActive(showMarker);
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

    /** Enciende/apaga de golpe las capas de la turbina (crash/fuera). */
    private void SetFlamesEnabled(bool enabled)
    {
        if (flameGlow != null) flameGlow.enabled = enabled;
        if (flameOuter != null) flameOuter.enabled = enabled;
        if (flameCore != null) flameCore.enabled = enabled;
        if (flameFlash != null) flameFlash.enabled = enabled;
    }

    /**
     * ¿Motor encendido? Lo manda el rival (humano: su tecla; bot: su
     * piloto simulado). Sin ese dato (cliente viejo) se infiere de la
     * aceleración vertical: en caída libre acelera con la gravedad
     * lunar (−1,62), con el motor a favor acelera hacia arriba.
     */
    private bool IsRivalThrusting()
    {
        if (rival == null || rival.state != "flying")
            return false;
        if (rival.hasThrust)
            return rival.thrust;

        float dt = Time.time - lastSampleTime;
        if (dt <= 0.03f || dt > 1.5f)
            return false;
        float accelY = (sampleVel.y - lastSampleVel.y) / dt;
        return accelY > -0.4f && sampleVel.y > -2.6f;
    }

    /**
     * Turbina del rival con la misma vida que la del jugador
     * (`LanderEffects`): encendido/apagado progresivo, pulso inicial,
     * parpadeo Perlin y capas glow/outer/core/flash en la tobera.
     */
    private void UpdateFlame(
        float dt, bool onScreen, bool sampleThrust, bool sampleHasThrust)
    {
        if (flameOuter == null || flameCore == null ||
            flameGlow == null || flameFlash == null ||
            dt <= 0f)
        {
            return;
        }

        bool thrusting = onScreen &&
            (sampleHasThrust ? sampleThrust : IsRivalThrusting());
        if (thrusting && !prevThrusting)
            ignitionPulse = 1f;
        prevThrusting = thrusting;

        ignition = Mathf.MoveTowards(
            ignition, thrusting ? 1f : 0f,
            dt / (thrusting ? 0.16f : 0.12f));
        ignitionPulse = Mathf.MoveTowards(ignitionPulse, 0f, dt / 0.2f);

        bool visible = onScreen && ignition > 0.01f;
        flameGlow.enabled = visible;
        flameOuter.enabled = visible;
        flameCore.enabled = visible;
        flameFlash.enabled = visible && ignitionPulse > 0.02f;
        if (!visible)
            return;

        Vector3 up = Quaternion.Euler(0f, 0f, shipAngle) * Vector3.up;
        Vector3 nozzle = smoothWorldPos - up * hullNozzleOffset;

        float noiseFast = Mathf.PerlinNoise(Time.time * 19f, flickerSeed);
        float noiseFine = Mathf.PerlinNoise(Time.time * 47f, flickerSeed + 7f);
        float pulse = 1f + ignitionPulse * 0.6f;
        float wobble = 0.86f + 0.26f * noiseFast;
        float length = 0.34f * ignition * pulse * wobble;
        float width = 0.17f * ignition * pulse * (0.88f + 0.24f * noiseFine);
        float alpha = Mathf.Clamp01(ignition * (0.84f + 0.16f * noiseFast));
        Quaternion shipRot = Quaternion.Euler(0f, 0f, shipAngle);

        flameOuter.transform.position = nozzle;
        flameOuter.transform.rotation = shipRot;
        flameOuter.transform.localScale = ScaleFor(
            flameOuter.sprite, width, length);
        flameOuter.color = new Color(
            1f, Mathf.Lerp(0.28f, 0.58f, noiseFine), 0.06f, alpha * 0.95f);

        flameCore.transform.position = nozzle - up * (length * 0.06f);
        flameCore.transform.rotation = shipRot;
        flameCore.transform.localScale = ScaleFor(
            flameCore.sprite, width * 0.52f, length * 0.62f);
        flameCore.color = new Color(1f, 0.82f, 0.32f, alpha);

        flameGlow.transform.position = nozzle - up * (length * 0.42f);
        flameGlow.transform.rotation = shipRot;
        flameGlow.transform.localScale = new Vector3(
            width * 2.8f, length * 1.05f, 1f);
        flameGlow.color = new Color(1f, 0.44f, 0.1f, alpha * 0.24f);

        if (flameFlash.enabled)
        {
            float flashSize = 0.16f + ignitionPulse * 0.26f;
            flameFlash.transform.position = nozzle - up * (length * 0.12f);
            flameFlash.transform.rotation = Quaternion.identity;
            flameFlash.transform.localScale = Vector3.one * flashSize;
            flameFlash.color = new Color(
                1f, 0.92f, 0.7f, ignitionPulse * 0.85f);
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

    /**
     * El estado del rival en el idioma de la web. Los mismos textos que
     * `race.state.*` en `src/lib/i18n.ts`, para que el chip de Unity y
     * el de la web digan lo mismo. El idioma se lee de la página en cada
     * llamada, así que el selector de la web lo cambia en plena carrera.
     */
    private static string StateText(string state)
    {
        string lang = WebBridge.PageLanguage();
        if (state == "crashed")
            return lang == "en" ? "EXPLODED" : lang == "fr" ? "EXPLOSÉ" : "EXPLOTADO";
        if (state == "landed")
            return lang == "en" ? "LANDED" : lang == "fr" ? "ATTERRI" : "ATERRIZADO";
        return lang == "en" ? "FLYING" : lang == "fr" ? "EN VOL" : "VOLANDO";
    }

    /** Chip: "RIVAL: 2 · VOLANDO" (EXPLOTADO en rojo si explota). */
    private void RefreshChip()
    {
        if (chipText == null || chipRect == null || rival == null)
            return;

        chipRect.gameObject.SetActive(true);

        bool crashed = rival.state == "crashed";

        string stateText = StateText(rival.state);

        string colorHex = ColorUtility.ToHtmlStringRGB(
            crashed ? CrashColor : NeonColor);

        string who = !string.IsNullOrEmpty(rival.name) ? rival.name : "RIVAL";

        chipText.text =
            who + ": " + rival.landings +
            " · <color=#" + colorHex + ">" + stateText + "</color>";

        // El chip se ajusta al texto: el contador crece con los
        // aterrizajes.
        chipRect.sizeDelta =
            new Vector2(chipText.preferredWidth + 28f, 40f);
    }
}
