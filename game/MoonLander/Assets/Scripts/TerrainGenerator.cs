using System;
using System.Collections;
using System.Collections.Generic;
using TMPro;
using UnityEngine;

public class TerrainGenerator : MonoBehaviour
{
	[Header("Terrain")]
	[SerializeField] private bool fitCameraWidth = true;
	[SerializeField] private float fallbackWidth = 30f;
	[Tooltip("Ancho de cada trozo. El mundo es infinito: se generan trozos al volar.")]
	[SerializeField] private float chunkUnits = 60f;
	[Tooltip("Trozos vivos a cada lado del jugador. Más = más memoria.")]
	[SerializeField] private int streamRadius = 2;
	[SerializeField] private int sampleCount = 160;
	[SerializeField] private int controlPointCount = 15;
	[SerializeField] private float averageHeight = -3.2f;
	[SerializeField] private float heightVariation = 1.7f;
	[SerializeField] private float detailAmount = 0.14f;
	[Tooltip("Distancia entre muestras del perfil. Más pequeño = silueta más detallada. 0.04 para que las piedras salgan en la línea.")]
	[SerializeField] private float sampleSpacing = 0.04f;
	[Tooltip("Distancia entre anclas del relieve (el trazado angular del terreno original).")]
	[SerializeField] private float anchorSpacing = 1.8f;
	[Tooltip("Frecuencia del detalle de Perlin en x.")]
	[SerializeField] private float detailFrequency = 0.255f;
	[Tooltip("Altura del relieve: 1 = original, 0.45 = suelo más regular. >1 = montañas altas.")]
	[SerializeField] private float reliefScale = 1f;

    [Header("Relieve variado")]
    [Tooltip("Mezcla zonas llanas, normales y difíciles a lo largo del mapa.")]
    [SerializeField] private bool varyRelief = true;
    [Tooltip("Lo rápido que cambian las zonas (más = tramos más cortos).")]
    [SerializeField] private float zoneFrequency = 0.055f;
    [Tooltip("Altura del relieve en las llanuras (1 = como el resto).")]
    [SerializeField] private float plainsRelief = 0.15f;
    [Tooltip("Cuánto más altas son las montañas en las zonas difíciles.")]
    [SerializeField] private float hardReliefBoost = 1.45f;
    [Tooltip("Cuánto más picado es el detalle en las zonas difíciles.")]
    [SerializeField] private float hardDetailBoost = 1.9f;
    [Tooltip("Separa las montañas en algunos tramos: valles más anchos.")]
    [SerializeField] private bool stretchValleys = true;
    [Tooltip("Paso medio entre montañas cuando se estira (unidades).")]
    [SerializeField] private float stretchedAnchorSpacing = 2.1f;
    [Tooltip("Cuánto varía el paso: 1 = de ~1.4 a ~4.4 unidades. Máximo 1.8.")]
    [SerializeField] private float stretchAmount = 1f;

    [Header("Cráteres")]
    [Tooltip("Cráteres en la propia línea del terreno (borde, cuenco y fondo plano).")]
    [SerializeField] private bool drawCraters = true;
    [Tooltip("Cada cuántas unidades puede haber un cráter.")]
    [SerializeField] private float craterCellUnits = 16f;
    [SerializeField] private float craterChance = 0.7f;
    [Tooltip("Radio (min, max) de los cráteres normales.")]
    [SerializeField] private Vector2 craterRadius = new Vector2(2.6f, 3.4f);
    [Tooltip("Parte de los cráteres que salen anchos.")]
    [SerializeField] private float wideCraterChance = 0.35f;
    [Tooltip("Radio (min, max) de los cráteres anchos.")]
    [SerializeField] private Vector2 wideCraterRadius = new Vector2(4.6f, 6f);
    [SerializeField] private float craterRimHeight = 0.45f;
    [SerializeField] private float craterDepth = 0.95f;
    [Tooltip("Parte del radio que es fondo plano (0..1).")]
    [SerializeField] private float craterFloor = 0.55f;
    [Tooltip("Anchura de la falda exterior del borde, en radios.")]
    [SerializeField] private float craterApron = 0.4f;
    [Tooltip("Pendiente máxima del terreno donde se permite un cráter.")]
    [SerializeField] private float craterMaxSlope = 0.5f;

    [Header("Piedras")]
    [Tooltip("Piedras dentro de la línea del suelo: mismo material y con colisión.")]
    [SerializeField] private bool drawRocks = true;
    [Tooltip("Probabilidad de piedra cada 0.6 unidades (0.45 ≈ 48 piedras cada 100 u).")]
    [SerializeField] private float rockDensity = 0.45f;
    [Tooltip("Multiplica la densidad junto al borde de los cráteres.")]
    [SerializeField] private float rimRockBoost = 1.5f;
    [Tooltip("Hueco mínimo entre dos piedras (unidades).")]
    [SerializeField] private float rockGap = 0.3f;
    [Tooltip("Tamaño de las piedras (1 = el de las pruebas).")]
    [SerializeField] private float rockScale = 1f;
    [Tooltip("Contraste de luz entre las caras de cada piedra.")]
    [SerializeField] private float rockFacetLight = 0.2f;

    [Header("Landing zones")]
    [SerializeField] private int numberOfPads = 3;
    [Tooltip("Plataformas por trozo (mundo infinito). Pocas y espaciadas.")]
    [SerializeField] private int padsPerChunk = 2;
    [SerializeField] private float minimumPadWidthFraction = 0.065f;
    [SerializeField] private float widePadWidthFraction = 0.16f;
    [SerializeField] private float narrowPadWidthFraction = 0.075f;
    [SerializeField] private float maximumFlatAngle = 2.5f;
    [SerializeField] private int minimumMultiplier = 1;
    [SerializeField] private int maximumMultiplier = 5;
    [Tooltip("Multiplicador extra maximo al alejarse del origen.")]
    [SerializeField] private int distanceBonusMultiplier = 4;

    [Header("Bases: transición")]
    [Tooltip("Cuánto se acerca el suelo a la altura de la base en la transición (1 = del todo, sin escalón).")]
    [Range(0f, 1f)] [SerializeField] private float padBlendStrength = 1f;
    [Tooltip("Cuesta máxima de la transición hasta la base (alto/ancho). Más bajo = transición más larga.")]
    [SerializeField] private float padBlendSlope = 0.8f;
    [Tooltip("Largo máximo de la transición a cada lado, en unidades.")]
    [SerializeField] private float padMaxBlend = 4f;

    [Header("Bases: aspecto (luces de pista)")]
    [SerializeField] private Color padColor = new Color(0.95f, 0.95f, 0.92f, 1f);
    [Tooltip("Grosor de la pista respecto a la línea del suelo.")]
    [SerializeField] private float padLineWidthFactor = 1.6f;
    [SerializeField] private Color padLabelColor = new Color(0.88f, 0.88f, 0.86f, 1f);
    [SerializeField] private bool padLights = true;
    [SerializeField] private Color padLightColor = new Color(1f, 0.8f, 0.43f, 1f);
    [SerializeField] private Color padGlowColor = new Color(1f, 0.7f, 0.24f, 0.65f);
    [Tooltip("Diámetro del punto de luz de cada punta, en unidades.")]
    [SerializeField] private float padLightSize = 0.07f;
    [Tooltip("Diámetro del halo de cada luz, en unidades.")]
    [SerializeField] private float padGlowSize = 0.2f;
    [Tooltip("Puntitos de luz que siguen hacia fuera desde cada punta.")]
    [Range(0, 6)] [SerializeField] private int padTrailDots = 3;
    [SerializeField] private float padTrailSpacing = 0.09f;
    [SerializeField] private float padTrailDotSize = 0.024f;

    [Header("Visual")]
    [SerializeField] private float lineWidth = 0.028f;
    [SerializeField] private float labelOffset = 0.35f;
    [SerializeField] private float labelFontSize = 1.5f;
    [SerializeField] private Color terrainColor = new Color(0.95f, 0.93f, 0.87f, 1f);
    [SerializeField] private Material terrainMaterial;

    [Header("Generation")]
    [Tooltip("Semilla fija del mapa. 0 = la semilla por defecto del juego.")]
    [SerializeField] private int randomSeed = 0;
    [Tooltip("Terreno distinto en cada partida, en vez del mapa fijo.")]
    [SerializeField] private bool randomizeEachRun = true;
    [SerializeField] private bool disableOldTerrain = true;

    [Header("Suelo lunar")]
    [SerializeField] private bool drawLunarSurface = true;
    // «Luna oscura»: gris oscuro neutro (sin tinte azulado) que
    // se apaga hacia abajo (arriba, al 40 % y al fondo del degradado).
    [SerializeField] private Color surfaceTopColor = new Color(0.183f, 0.183f, 0.183f, 1f);
    [SerializeField] private Color surfaceMidColor = new Color(0.116f, 0.116f, 0.116f, 1f);
    [SerializeField] private Color surfaceDeepColor = new Color(0.047f, 0.047f, 0.047f, 1f);
    // Corto a propósito: el degradado se mide en vertical desde la
    // superficie de cada columna y, con el relieve alto del mapa, uno
    // largo deja franjas claras verticales bajo los valles.
    [Tooltip("Profundidad (unidades) a la que el suelo llega al color del fondo.")]
    [SerializeField] private float surfaceGradientDepth = 1.6f;
    [Tooltip("Sierra lejana detrás del suelo (sin colisión).")]
    [SerializeField] private bool drawFarRidge = true;
    [SerializeField] private Color ridgeTopColor = new Color(0.086f, 0.098f, 0.106f, 1f);
    [SerializeField] private Color ridgeBottomColor = new Color(0.039f, 0.043f, 0.047f, 1f);
    [SerializeField] private Color ridgeEdgeColor = new Color(0.165f, 0.188f, 0.2f, 1f);
    [SerializeField] private float regolithFillDepth = 7f;
    [SerializeField] private int surfaceSortingOrder = -1;
    [SerializeField] private int starSortingOrder = -5;

    [Header("Cuevas")]
    [Tooltip("Cuevas por trozo (0 = sin cuevas).")]
    [SerializeField] private int cavesPerChunk = 0;
    [Tooltip("Ancho de cada cueva.")]
    [SerializeField] private float caveWidth = 18f;
    [Tooltip("Altura minima de la entrada.")]
    [SerializeField] private float caveMinEntranceHeight = 3.5f;
    [Tooltip("Altura maxima del techo interior.")]
    [SerializeField] private float caveMaxCeilingHeight = 6.5f;
    [Tooltip("Pilares de roca dentro de la cueva.")]
    [SerializeField] private bool cavePillars = true;
    [Tooltip("Estalactitas en el techo.")]
    [SerializeField] private bool caveStalactites = true;

    // Datos de un trozo: se generan de forma determinista a partir del
    // indice, asi volver atras reconstruye exactamente lo mismo.
    private class ChunkData
    {
        public int index;
        public float xMin;
        public float xMax;
        public float dx;
        public Vector2[] points;
        // Altura que suman las piedras en cada punto (0 = sin piedra).
        // El suelo se pinta con el terreno SIN piedras para el degradado
        // y la luz, y con piedras para el borde.
        public float[] lift;
        public List<PadData> pads = new List<PadData>();
        public List<CaveData> caves = new List<CaveData>();
    }

    private struct PadData
    {
        public float x0;
        public float x1;
        public float y;
        public float width;
        public int multiplier;
    }

    private struct CaveData
    {
        public float xMin;
        public float xMax;
        public float floorY;
        public float ceilingY; // altura maxima del techo
        public float entranceLeftX;
        public float entranceRightX;
        public float entranceHeightLeft;
        public float entranceHeightRight;
        public List<Vector2> ceilingPoints;
        public List<Vector2> floorPoints;
        public List<Vector2> pillarPoints;
        public List<Vector2> ledgePoints;
        public int multiplier; // dificultad interna
        public float width;
    }

    private readonly Dictionary<int, ChunkData> chunkCache = new Dictionary<int, ChunkData>();
    private readonly Dictionary<int, GameObject> chunkRoots = new Dictionary<int, GameObject>();

    // Un tramo de colisión de un trozo: `edge.points` son los índices
    // [start, start+count) de `ChunkData.points`. Guardar la referencia
    // permite parchear solo el tramo tocado por un cráter de explosión
    // en vez de reconstruir el trozo entero. Los tramos de roca se
    // parten en trozos cortos (ver MaxColliderPoints): un EdgeCollider2D
    // de ~1500 puntos obligaba al solver a probar la cadena entera
    // contra todo lo que pasaba cerca, y eso se notaba al volar bajo.
    private sealed class ChunkSegment
    {
        public EdgeCollider2D edge;
        public int start;
        public int count;
        public LineRenderer padLine; // null en tramos de roca
    }

    private const int MaxColliderPoints = 128;

    // Objetos vivos de un trozo + su textura horneada. La textura se
    // crea al terminar el horneado (puede ir diferido) y se libera al
    // descargar el trozo: antes las texturas quedaban vivas para
    // siempre y la memoria de GPU crecía con cada trozo volado.
    private sealed class ChunkObjects
    {
        public int index;
        public GameObject root;
        public readonly List<ChunkSegment> segments = new List<ChunkSegment>();

        public Texture2D surfaceTexture;
        public Sprite surfaceSprite;
        public int bakeWidth;
        public int bakeHeight;
        public float bakeYTop;
        public float bakeYBottom;
        public float bakeRowH;

        public bool bakeQueued;

        // Región pendiente de re-hordear tras excavar un cráter
        // (rectángulo en mundo; se parchea por bandas en PatchRoutine).
        public bool patchQueued;
        public bool patchDirty;
        public float patchX0;
        public float patchX1;
        public float patchY0;
        public float patchY1;
    }

    private readonly Dictionary<int, ChunkObjects> chunkObjects = new Dictionary<int, ChunkObjects>();
    private readonly List<ChunkObjects> bakeQueue = new List<ChunkObjects>();
    private bool bakeWorkerRunning;
    private int lastStreamCenter = int.MinValue;
    private Material generatedEdgeMaterial;

    private struct CraterInfo
    {
        public bool exists;
        public float cx;
        public float radius;
        public float level;
    }

    private class RockInfo
    {
        public float rx;
        public float halfWidth;
        public float height;
        public float[] us;
        public float[] hs;
    }

    // Cráteres por celda global: función pura de la celda y la semilla.
    private readonly Dictionary<int, CraterInfo> craterCache = new Dictionary<int, CraterInfo>();
    private float warpPhaseA;
    private float warpPhaseB;

    private float verticalScale = 1f;
    private System.Random random;
    private int generationSeed;
    private Material generatedSurfaceMaterial;
    private static Sprite asteroidSprite;
    private LanderController cachedLander;

    // Desfases globales del ruido: continuos en x, iguales en trozos vecinos.
    private float noiseOffA;
    private float noiseOffB;
    private float noiseOffBound;
    private float noiseOffAnchor;

    private void Awake()
    {
        GenerateTerrain();
    }

    private void Update()
    {
        // Seguir al jugador: generar trozos por delante y soltar los de atras.
        float focusX = 0f;
        if (cachedLander == null)
            cachedLander = FindFirstObjectByType<LanderController>();

        if (cachedLander != null)
            focusX = cachedLander.transform.position.x;
        else if (Camera.main != null)
            focusX = Camera.main.transform.position.x;

        EnsureChunks(focusX);
    }

    public void GenerateTerrain()
    {
        ClearGeneratedObjects();
        chunkCache.Clear();
        craterCache.Clear();

        if (disableOldTerrain)
        {
            Collider2D[] oldColliders = GetComponents<Collider2D>();
            foreach (Collider2D oldCollider in oldColliders)
                oldCollider.enabled = false;

            SpriteRenderer oldSprite = GetComponent<SpriteRenderer>();
            if (oldSprite != null)
                oldSprite.enabled = false;
        }

        Camera cam = Camera.main;
        verticalScale = cam != null && cam.orthographic
            ? cam.orthographicSize / 5f
            : 1f;

        int seed = ResolveSeed();

        generationSeed = seed;
        Asteroid.ClearDestroyed();
        random = new System.Random(seed);

        // Desfases estables por semilla para que cada partida sea distinta
        // pero cada trozo sea reproducible dentro de la partida.
        noiseOffA = (float)random.NextDouble() * 1000f;
        noiseOffB = (float)random.NextDouble() * 1000f;
        noiseOffBound = (float)random.NextDouble() * 1000f;
        noiseOffAnchor = (float)random.NextDouble() * 1000f;
        warpPhaseA = (float)random.NextDouble() * Mathf.PI * 2f;
        warpPhaseB = (float)random.NextDouble() * Mathf.PI * 2f;

        cachedLander = FindFirstObjectByType<LanderController>();

        EnsureChunks(0f);
        DemoteStarParticles();

        Debug.Log("Terrain generated. Seed: " + seed + " (infinito por trozos)");
    }

    // Semilla del mapa fijo: con ella el mundo es SIEMPRE el mismo
    // (mismas montañas, mismas plataformas, mismas cuevas). Se eligió
    // probando varias en el juego: la base de salida queda abierta y
    // con plataforma a mano a izquierda y derecha.
    private const int DefaultMapSeed = 176428961;

    /**
     * La partida usa el mapa fijo salvo que se pida terreno aleatorio.
     * `randomSeed` en el Inspector permite cambiar a otra semilla
     * concreta sin tocar código.
     */
    private int ResolveSeed()
    {
        // Semilla compartida de la carrera: la web arranca Unity con
        // `#mode=race&seed=<N>` y AMBOS jugadores reciben el mismo N,
        // así que ven el mismo relieve. Un RETRY (recarga de escena)
        // relee la misma URL y mantiene el terreno idéntico.
        if (TryGetUrlSeed(Application.absoluteURL, out int urlSeed))
            return urlSeed;

        // En carrera, jamás azar por cliente: los dos pilotos comparten
        // terreno o no hay carrera comparable. Semilla común fija.
        if (APIManager.ResolveMode() == "race")
            return DefaultMapSeed;

        if (randomizeEachRun)
            return UnityEngine.Random.Range(1, 999999999);

        return randomSeed != 0 ? randomSeed : DefaultMapSeed;
    }

    /**
     * `seed=<entero>` del hash de la URL (`#mode=race&seed=123`).
     * Sin hash, sin parámetro o con un valor que no es un entero
     * válido → false y manda la semilla normal de siempre.
     */
    private static bool TryGetUrlSeed(string page, out int seed)
    {
        seed = 0;

        if (string.IsNullOrEmpty(page))
            return false;

        int hashIndex = page.IndexOf('#');

        if (hashIndex < 0)
            return false;

        string fragment = page.Substring(hashIndex + 1);

        foreach (string pair in fragment.Split('&'))
        {
            if (!pair.StartsWith("seed="))
                continue;

            if (int.TryParse(pair.Substring(5), out seed))
                return true;
            // Semilla inválida en este par: seguir buscando otro válido.
        }

        return false;
    }

    // Altura de la frontera entre trozos: funcion suave y global para que
    // los trozos vecinos empalmen sin escalones.
    private float BoundaryHeight(int b)
    {
        float n = Mathf.PerlinNoise(noiseOffBound + b * 0.09f, 7.3f);
        return averageHeight * verticalScale + (n - 0.5f) * 2f * heightVariation * verticalScale * 0.55f;
    }

    private int ChunkIndexAt(float x)
    {
        return Mathf.FloorToInt(x / chunkUnits);
    }

    private ChunkData GetOrCreateData(int index)
    {
        ChunkData data;
        if (chunkCache.TryGetValue(index, out data))
            return data;

        data = BuildChunkData(index);
        chunkCache.Add(index, data);
        return data;
    }

    // Genera el perfil de un trozo de forma determinista: montañas,
    // picos, mesetas, cuencas, cráteres y plataformas. El relieve decae
    // a cero en los bordes para empalmar con el trozo vecino.
    /**
     * Altura del terreno en x: anclas cada `anchorSpacing` unidas en
     * recta (el dibujo angular del terreno original) más un detalle de
     * Perlin continuo. Como es una función pura de x, el terreno es
     * infinito y cualquier trozo calcula exactamente lo mismo.
     */
    private float ProfileHeight(float x)
    {
        return ApplyCraters(x, BaseProfileHeight(x));
    }

    /**
     * Posición en «anclas» de x. Sin estirar, una ancla cada
     * `anchorSpacing`. Estirado, el paso cambia a lo largo del mapa
     * (dos senos de periodo largo): donde se separan las anclas salen
     * valles y montañas anchos. La derivada nunca llega a 0, así que
     * el mapa no se pliega sobre sí mismo.
     */
    private float AnchorT(float x)
    {
        if (!stretchValleys || stretchAmount <= 0f)
            return x / anchorSpacing;

        float spacing = Mathf.Max(0.5f, stretchedAnchorSpacing);
        float amount = Mathf.Clamp(stretchAmount, 0f, 1.8f);
        float wave = 0.30f / 0.045f * Mathf.Sin(0.045f * x + warpPhaseA)
                   + 0.22f / 0.11f * Mathf.Sin(0.11f * x + warpPhaseB);
        return (x + amount * wave) / spacing;
    }

    // Ruido lento que decide la zona: bajo = llanura, medio = normal,
    // alto = difícil. Mismo Perlin2D que la textura, en 0..1.
    private float ZoneNoise(float anchorT)
    {
        return Perlin2D(5.7f + anchorT * zoneFrequency, 2.2f, generationSeed ^ 0x6A09E667);
    }

    private static float Smooth01(float edge0, float edge1, float x)
    {
        float t = Mathf.Clamp01((x - edge0) / (edge1 - edge0));
        return t * t * (3f - 2f * t);
    }

    // Altura de las montañas en esta zona: pequeña en las llanuras,
    // mayor en las difíciles.
    private float ReliefFactor(float anchorT)
    {
        if (!varyRelief) return 1f;
        float p = ZoneNoise(anchorT);
        return Mathf.Lerp(plainsRelief, 1f, Smooth01(0.34f, 0.44f, p))
             * Mathf.Lerp(1f, hardReliefBoost, Smooth01(0.55f, 0.63f, p));
    }

    // Detalle fino: casi liso en las llanuras, más picado en las difíciles.
    private float DetailFactor(float anchorT)
    {
        if (!varyRelief) return 1f;
        float p = ZoneNoise(anchorT);
        return Mathf.Lerp(0.3f, 1f, Mathf.Min(1f, ReliefFactor(anchorT)))
             * Mathf.Lerp(1f, hardDetailBoost, Smooth01(0.55f, 0.63f, p));
    }

    // Terreno sin cráteres ni piedras.
    private float BaseProfileHeight(float x)
    {
        float anchorT = AnchorT(x);
        int left = Mathf.FloorToInt(anchorT);
        float t = anchorT - left;

        // Interpolación suave entre anclas: colinas redondas en vez
        // del trazado a pico que dejaba esquinas duras.
        float s = t * t * (3f - 2f * t);

        float y = Mathf.Lerp(
            AnchorHeight(left),
            AnchorHeight(left + 1),
            s
        );

        float detail = Mathf.PerlinNoise(
            noiseOffA + x * detailFrequency,
            0f
        );

        y += (detail - 0.5f) * 2f * detailAmount *
            verticalScale * reliefScale * DetailFactor(anchorT);

        return y;
    }

    /**
     * Cráter de la celda `cell` (como mucho uno por celda). Solo donde el
     * terreno no es muy empinado y lejos de la salida. El nivel del fondo
     * es la altura del terreno en su centro.
     */
    private CraterInfo CraterAt(int cell)
    {
        CraterInfo info;
        if (craterCache.TryGetValue(cell, out info))
            return info;

        info = new CraterInfo();
        uint seed = (uint)generationSeed;
        uint h = Hash((uint)cell, 0xC4A7u, seed);
        if ((h & 255u) / 255f < craterChance)
        {
            float f1 = ((h >> 8) & 0xFFFu) / 4095f;
            float f2 = ((h >> 20) & 0xFFFu) / 4095f;
            bool wide = (Hash((uint)cell, 0x31DEu, seed) & 255u) / 255f < wideCraterChance;
            float radius = wide
                ? Mathf.Lerp(wideCraterRadius.x, wideCraterRadius.y, f2)
                : Mathf.Lerp(craterRadius.x, craterRadius.y, f2);
            float cx = cell * craterCellUnits + radius * 1.6f
                + f1 * Mathf.Max(0f, craterCellUnits - radius * 3.2f);

            if (Mathf.Abs(cx) >= 5f + radius * 1.8f)
            {
                float b0 = BaseProfileHeight(cx - radius);
                float b1 = BaseProfileHeight(cx + radius);
                if (Mathf.Abs(b1 - b0) <= radius * craterMaxSlope * verticalScale)
                {
                    info.exists = true;
                    info.cx = cx;
                    info.radius = radius;
                    info.level = BaseProfileHeight(cx);
                }
            }
        }

        craterCache[cell] = info;
        return info;
    }

    /**
     * Cráter visto de lado: alrededor se nivela el terreno a la altura
     * del centro, se levanta un borde (con falda por fuera) y se cava
     * un cuenco con el fondo plano, donde se puede aterrizar.
     */
    private float ApplyCraters(float x, float y)
    {
        if (!drawCraters || craterCellUnits <= 0f) return y;

        int c = Mathf.FloorToInt(x / craterCellUnits);
        for (int k = c - 1; k <= c + 1; k++)
        {
            CraterInfo cr = CraterAt(k);
            if (!cr.exists) continue;

            float au = Mathf.Abs((x - cr.cx) / cr.radius);
            if (au > 2.4f) continue;

            float yy = Mathf.Lerp(y, cr.level, 1f - Smooth01(0.9f, 1.9f, au));
            float big = cr.radius > 4f ? 1.2f : 1f;
            float w = au < 1f ? 0.22f : craterApron;
            float e = (au - 1f) / w;
            yy += craterRimHeight * big * verticalScale * Mathf.Exp(-e * e);
            yy -= craterDepth * big * verticalScale * (1f - Smooth01(craterFloor, 1f, au));
            y = yy;
        }
        return y;
    }

    private struct RockCandidate
    {
        public bool exists;
        public float rx;
        public float halfWidth;
        public uint priority;
    }

    private const float RockCellUnits = 0.6f;

    /**
     * Piedra candidata de la celda `cell` (celdas globales de 0.6 u, una
     * como mucho). Tres tamaños: pequeñas (~45 %), medianas y alguna
     * grande, más grandes junto a los cráteres. Nunca en el fondo de un
     * cráter ni cerca de la salida; en laderas solo pequeñas o medianas
     * y en las muy empinadas ninguna. Función pura de la celda.
     */
    private RockCandidate RockCandidateAt(int cell)
    {
        RockCandidate cand = new RockCandidate();
        uint seed = (uint)generationSeed;
        uint h = Hash((uint)cell, 0x50CEu, seed);
        float rx = cell * RockCellUnits + ((h >> 8) & 255u) / 255f * RockCellUnits;
        if (Mathf.Abs(rx) < 6f) return cand;

        bool nearRim = false;
        if (drawCraters && craterCellUnits > 0f)
        {
            int c = Mathf.FloorToInt(rx / craterCellUnits);
            for (int k = c - 1; k <= c + 1; k++)
            {
                CraterInfo cr = CraterAt(k);
                if (!cr.exists) continue;
                float u = Mathf.Abs(rx - cr.cx) / cr.radius;
                if (u < craterFloor + 0.1f) return cand;
                if (u > 0.85f && u < 2f) nearRim = true;
            }
        }

        float density = rockDensity * (nearRim ? rimRockBoost : 1f);
        if ((h & 255u) / 255f > density) return cand;

        float r = ((h >> 16) & 255u) / 255f;
        float sizeClass = ((h >> 24) & 255u) / 255f;
        float bigFrom = nearRim ? 0.75f : 0.85f;
        float halfWidth = sizeClass < 0.45f ? 0.05f + r * 0.04f
                        : sizeClass < bigFrom ? 0.14f + r * 0.1f
                        : 0.3f + r * 0.2f;

        float slope = Mathf.Abs(ProfileHeight(rx + 0.3f) - ProfileHeight(rx - 0.3f)) / 0.6f;
        if (slope > 1.8f) return cand;
        if (slope > 0.6f) halfWidth = Mathf.Min(halfWidth, 0.14f);

        cand.exists = true;
        cand.rx = rx;
        cand.halfWidth = halfWidth * rockScale;
        cand.priority = Hash((uint)cell, 0x9E37u, seed);
        return cand;
    }

    /**
     * Piedras entre x0 y x1. Una candidata se queda solo si ninguna
     * vecina (3 celdas a cada lado) con más prioridad queda a menos de
     * `rockGap` de ella: así nunca salen pegadas y la decisión depende
     * solo de las celdas vecinas, igual en cualquier trozo. Cada piedra
     * es un perfil de 6 vértices unidos en recta (caras planas) con los
     * extremos bajo el suelo: sale medio enterrada.
     */
    private List<RockInfo> BuildRocks(float x0, float x1)
    {
        List<RockInfo> rocks = new List<RockInfo>();
        if (!drawRocks || rockDensity <= 0f) return rocks;

        uint seed = (uint)generationSeed;
        int c0 = Mathf.FloorToInt(x0 / RockCellUnits) - 1;
        int c1 = Mathf.FloorToInt(x1 / RockCellUnits) + 1;
        Dictionary<int, RockCandidate> cands = new Dictionary<int, RockCandidate>();
        for (int cell = c0 - 3; cell <= c1 + 3; cell++)
            cands[cell] = RockCandidateAt(cell);

        float[] baseUs = { -1f, -0.62f, -0.18f, 0.26f, 0.66f, 1f };
        float[] baseHs = { -0.25f, 0.62f, 1f, 0.88f, 0.5f, -0.25f };

        for (int cell = c0; cell <= c1; cell++)
        {
            RockCandidate a = cands[cell];
            if (!a.exists) continue;

            bool keep = true;
            for (int k = cell - 3; k <= cell + 3 && keep; k++)
            {
                if (k == cell) continue;
                RockCandidate b = cands[k];
                if (!b.exists) continue;
                bool tooClose = Mathf.Abs(a.rx - b.rx) < a.halfWidth + b.halfWidth + rockGap;
                bool wins = b.priority > a.priority || (b.priority == a.priority && k < cell);
                if (tooClose && wins) keep = false;
            }
            if (!keep) continue;

            // Las grandes, algo más chatas; las medianas, más altas.
            float hr = (Hash((uint)cell, 3u, seed ^ 0x0Bu) & 255u) / 255f;
            float w = a.halfWidth / Mathf.Max(0.01f, rockScale);
            float heightFactor = w > 0.28f ? 0.5f + hr * 0.3f
                               : w > 0.12f ? 0.65f + hr * 0.35f
                               : 0.55f + hr * 0.4f;

            RockInfo rock = new RockInfo();
            rock.rx = a.rx;
            rock.halfWidth = a.halfWidth;
            rock.height = a.halfWidth * heightFactor * verticalScale;
            rock.us = (float[])baseUs.Clone();
            rock.hs = (float[])baseHs.Clone();
            for (int k = 1; k <= 4; k++)
            {
                rock.us[k] += ((Hash((uint)cell, (uint)k, seed ^ 0x15u) & 255u) / 255f - 0.5f) * 0.22f;
                rock.hs[k] *= 0.8f + (Hash((uint)cell, (uint)k, seed ^ 0x1Fu) & 255u) / 255f * 0.35f;
            }
            rocks.Add(rock);
        }
        return rocks;
    }

    // Altura que suman las piedras en x (la más alta si se solapan).
    private static float RockBump(List<RockInfo> rocks, float x)
    {
        float bump = 0f;
        for (int i = 0; i < rocks.Count; i++)
        {
            RockInfo rock = rocks[i];
            float u = (x - rock.rx) / rock.halfWidth;
            if (u <= -1f || u >= 1f) continue;

            int k = 0;
            while (k < 4 && u > rock.us[k + 1]) k++;
            float t = (u - rock.us[k]) / (rock.us[k + 1] - rock.us[k]);
            float v = (rock.hs[k] + (rock.hs[k + 1] - rock.hs[k]) * t) * rock.height;
            if (v > bump) bump = v;
        }
        return bump;
    }

    /**
     * Altura de la ancla `index`: ruido de Perlin CONTINUO sobre el
     * índice (dos octavas). Al ser continuo, las anclas vecinas se
     * parecen: no hay escalones ni picos imposibles entre muestras
     * consecutivas, pero el perfil sigue siendo determinista (mismo
     * índice + misma semilla = misma altura) y cualquier trozo
     * calcula lo mismo.
     */
    private float AnchorHeight(int index)
    {
        // Dos octavas: montaña grande (~3 anclas de período) + dientes
        // medianos (~1 ancla). Ambas recortadas a -1..1.
        float n1 = Mathf.PerlinNoise(noiseOffAnchor + index * 0.34f, 0.37f) - 0.5f;
        float n2 = Mathf.PerlinNoise(noiseOffAnchor * 1.7f + index * 1.15f, 4.11f) - 0.5f;

        float u = Mathf.Clamp((n1 * 2f) * 0.8f + (n2 * 2f) * 0.35f, -1f, 1f);

        // Curva suave hacia los extremos: más contraste de relieve sin
        // volver a los picos de una sola ancla.
        float shaped = Mathf.Sign(u) * Mathf.Pow(Mathf.Abs(u), 0.85f);

        return averageHeight * verticalScale +
            shaped * heightVariation * verticalScale * reliefScale * ReliefFactor(index);
    }

    private ChunkData BuildChunkData(int index)
    {
        ChunkData data = new ChunkData();
        data.index = index;
        data.xMin = index * chunkUnits;
        data.xMax = (index + 1) * chunkUnits;

        int n = Mathf.Clamp(Mathf.CeilToInt(chunkUnits / Mathf.Max(0.02f, sampleSpacing)) + 1, 50, 3001);
        data.dx = chunkUnits / (n - 1);

        System.Random rng = new System.Random(generationSeed ^ (index * 374761393 + 668265263));

        float R(float min, float max)
        {
            return Mathf.Lerp(min, max, (float)rng.NextDouble());
        }

        // Perfil al estilo del terreno original: una secuencia de anclas
        // (altura determinista por índice) unidas en recta, más detalle
        // de Perlin continuo en x. Como la altura es función pura de x,
        // cualquier trozo calcula lo mismo: el terreno es infinito y los
        // trozos empalman sin costura.
        Vector2[] points = new Vector2[n];
        for (int i = 0; i < n; i++)
        {
            float x = data.xMin + i * data.dx;
            points[i] = new Vector2(x, ProfileHeight(x));
        }

        // Plataformas: pocas y espaciadas. El multiplicador decide el tamaño:
        // más multiplicador = más pequeña, menos multiplicador = más grande.
        bool isSpawnChunk = (data.xMin <= 0f && data.xMax >= 0f);
        int padCount = isSpawnChunk ? (2 + rng.Next(0, 2)) : Mathf.Max(1, padsPerChunk);
        List<Vector2> placed = new List<Vector2>();
        for (int i = 0; i < padCount; i++)
        {
            float third = chunkUnits / padCount;
            float baseCenter = data.xMin + third * (i + 0.5f);

            float centerX = baseCenter;
            bool found = false;
            for (int attempt = 0; attempt < 40; attempt++)
            {
                float candidate = attempt == 0
                    ? baseCenter + ((float)rng.NextDouble() - 0.5f) * third * 0.5f
                    : data.xMin + 10f + (float)rng.NextDouble() * (chunkUnits - 20f);

                // En el trozo de salida reservamos la zona central (base segura).
                if (isSpawnChunk && Mathf.Abs(candidate) < 10f) continue;
                if (!isSpawnChunk && Mathf.Abs(candidate) < 7f) continue;
                bool ok = true;
                foreach (Vector2 s in placed)
                {
                    // Separación amplia: pocas y espaciadas.
                    if (Mathf.Abs(candidate - s.x) < (s.y) * 0.5f + 8f)
                    {
                        ok = false;
                        break;
                    }
                }
                if (ok)
                {
                    centerX = Mathf.Clamp(candidate, data.xMin + 10f, data.xMax - 10f);
                    found = true;
                    break;
                }
            }
            if (!found) continue;

            // Multiplicador: lejos del origen tiende a más, pero mezclado.
            float distFactor = Mathf.Clamp01(Mathf.Abs(centerX) / 220f);
            int distBonus = Mathf.RoundToInt((float)rng.NextDouble() * distanceBonusMultiplier * distFactor);
            int mult = Mathf.Clamp(minimumMultiplier + distBonus + rng.Next(0, 3), minimumMultiplier, maximumMultiplier + distanceBonusMultiplier);

            // Tamaño dictado por el multiplicador: más mult = más pequeña.
            // Suelo MUY estrecho a propósito: 0.3–1 unidades (el casco
            // mide ~0.28), así que en las plataformas caras solo cabe
            // aterrizar con puntería casi perfecta.
            float multT = Mathf.InverseLerp(minimumMultiplier, maximumMultiplier + distanceBonusMultiplier, mult);
            float padWidth = Mathf.Lerp(0.7f, 0.26f, multT);
            // Pequeña variación para que no sean todas iguales.
            padWidth *= Mathf.Lerp(0.9f, 1.1f, (float)rng.NextDouble());
            float half = padWidth * 0.5f;
            centerX = Mathf.Clamp(centerX, data.xMin + 8f + half, data.xMax - 8f - half);

            float spacing = data.dx;
            int padSegments = Mathf.Max(2, Mathf.CeilToInt(padWidth / spacing));
            int centerIndex = Mathf.Clamp(Mathf.RoundToInt((centerX - data.xMin) / spacing), padSegments, n - padSegments - 1);
            int start = centerIndex - padSegments / 2;
            int end = start + padSegments;
            float flatY = points[centerIndex].y;

            for (int j = start; j <= end; j++)
                points[j].y = flatY;

            // Transición de cada lado: al menos 1 unidad (o el ancho de
            // la base) y más larga cuanto más alto sea el desnivel, para
            // que la cuesta hasta la base no pase de `padBlendSlope`.
            // Se lleva el suelo HASTA la altura de la base: antes solo
            // llegaba al 70 % y el 30 % restante quedaba como una pared
            // junto a la base.
            int oneUnit = Mathf.CeilToInt(1f / spacing);
            int blendLeft = PadBlendSegments(points, start - oneUnit, flatY, padWidth, spacing);
            int blendRight = PadBlendSegments(points, end + oneUnit, flatY, padWidth, spacing);
            for (int side = 0; side < 2; side++)
            {
                int blend = side == 0 ? blendLeft : blendRight;
                for (int k = 1; k <= blend; k++)
                {
                    float f = 1f - (float)k / (blend + 1f);
                    float smooth = f * f * (3f - 2f * f);
                    int idx = side == 0 ? start - k : end + k;
                    if (idx >= 0 && idx < n)
                        points[idx].y = Mathf.Lerp(points[idx].y, flatY, smooth * padBlendStrength);
                }
            }

            float actualWidth = points[end].x - points[start].x;
            PadData pad = new PadData();
            pad.x0 = points[start].x;
            pad.x1 = points[end].x;
            pad.y = flatY;
            pad.width = actualWidth;
            pad.multiplier = mult;
            data.pads.Add(pad);
            placed.Add(new Vector2(centerX, actualWidth));
        }

        // Zona de salida: solo un núcleo ESTRECHO plano en torno al
        // origen —la nave nace en el aire libre y la base garantizada
        // necesita suelo llano— y a partir de ahí manda el relieve DEL
        // MAPA, que puede traer montañas junto al punto de aterrizaje.
        // Antes el núcleo llegaba hasta |x| = 8, que con la cámara
        // (media pantalla ≈ 8 unidades) es TOTAAL el inicio: salía
        // como una plancha. Ahora el plano ocupa |x| <= 2 y el mapa
        // empieza a notarse a partir de |x| = 5.
        //
        // IMPORTANTE: el aplanaado se aplica en TODOS los trozos que
        // tocan la franja (no solo el que contiene el 0): si solo lo
        // hiciera uno, en x = 0 habría un corte entre el terreno crudo
        // y el valle. Ambos calculan lo mismo porque `ProfileHeight` es
        // función pura de x y el factor solo depende de |x|.
        const float spawnFlatHalf = 2f;
        const float spawnBlendHalf = 5f;

        if (data.xMin < spawnBlendHalf && data.xMax > -spawnBlendHalf)
        {
            float spawnY = averageHeight * verticalScale;
            for (int i = 0; i < n; i++)
            {
                float ax = Mathf.Abs(points[i].x);
                if (ax > spawnBlendHalf) continue;

                /* Mezcla suave: 1 dentro del núcleo (todo llano a
                   spawnY), 0 en |x| >= spawnBlendHalf (terreno crudo,
                   con sus montañas).

                   OJO con `Mathf.SmoothStep(from, to, value)`: NO
                   normaliza `value` de [from, to] a [0,1] — lo recorta
                   a [0,1] y devuelve un valor ENTRE from y to. Llamarlo
                   como `SmoothStep(8, 18, ax)` devolvía 8..18, así que
                   `1 - …` salía NEGATIVO (−7..−17) y el terreno se
                   EXTRAPOLABA 18× en vez de aplanarse: era el corte en
                   V que se veía justo en el centro. Hay que
                   normalizar a mano. */
                float t = Mathf.Clamp01(
                    (ax - spawnFlatHalf) /
                    (spawnBlendHalf - spawnFlatHalf));
                float s = t * t * (3f - 2f * t);
                points[i].y = Mathf.Lerp(points[i].y, spawnY, 1f - s);
            }
        }

        // Base de aterrizaje garantizada en el origen: SOLO en el
        // trozo que empieza en x = 0. Antes la condición era inclusiva
        // en los dos lados (`xMin <= 0 && xMax >= 0`) y los DOS
        // trozos que tocan el 0 creaban su propia base, cada uno con
        // el centro recortado hacia su lado: salían dos bases "1X"
        // gemelas con un escalón justo en el centro. El tramo llano ya
        // está a spawnY (lo dejó el aplanaado de arriba), así que aquí
        // solo se delimita el pad desde x = 0.
        if (data.xMin <= 0f && data.xMax > 0f)
        {
            float spawnY = averageHeight * verticalScale;

            // Base de aterrizaje garantizada en el origen (si no hay ya).
            bool hasSpawnPad = false;
            foreach (PadData p in data.pads)
            {
                if (Mathf.Abs((p.x0 + p.x1) * 0.5f) < 7f) { hasSpawnPad = true; break; }
            }
            if (!hasSpawnPad)
            {
                // Base segura de salida: multiplicador 1 = la más grande.
                float padW = 1.7f;
                int padSegments = Mathf.Max(2, Mathf.CeilToInt(padW / data.dx));
                int start = 0;
                int end = Mathf.Min(padSegments, n - 1);

                for (int j = start; j <= end; j++)
                    points[j].y = spawnY;

                PadData pad = new PadData();
                pad.x0 = points[start].x;
                pad.x1 = points[end].x;
                pad.y = spawnY;
                pad.width = points[end].x - points[start].x;
                pad.multiplier = 1;
                data.pads.Add(pad);
            }
        }

        // Piedras: se suman al final, cuando ya están las plataformas y la
        // salida, para no dejar media piedra aplanada. Ni encima de una
        // plataforma ni a menos de 0.6 u de ella.
        data.lift = new float[n];
        if (drawRocks)
        {
            List<RockInfo> rocks = BuildRocks(data.xMin - 1f, data.xMax + 1f);
            for (int i = 0; i < n; i++)
            {
                float x = points[i].x;
                bool nearPad = false;
                foreach (PadData p in data.pads)
                {
                    if (x > p.x0 - 0.6f && x < p.x1 + 0.6f) { nearPad = true; break; }
                }
                if (nearPad) continue;

                float bump = RockBump(rocks, x);
                if (bump <= 0f) continue;
                data.lift[i] = bump;
                points[i].y += bump;
            }
        }

        // Caves: smooth, wide enough for the lander to enter and maneuver.
        // Deterministic based on chunk index and seed.
        if (cavesPerChunk > 0 && rng.NextDouble() < 0.7) // ~70% of chunks have caves
        {
            int caveCount = Mathf.Min(cavesPerChunk, 2);
            for (int c = 0; c < caveCount; c++)
            {
                // Place cave in a relatively flat area (low slope).
                float caveCenterX = data.xMin + R(chunkUnits * 0.2f, chunkUnits * 0.8f);
                // Find a flat spot: check slope around center.
                int centerIdx = Mathf.Clamp(Mathf.RoundToInt((caveCenterX - data.xMin) / data.dx), 10, n - 11);
                float slope = Mathf.Abs(points[centerIdx + 3].y - points[centerIdx - 3].y) / (6f * data.dx);
                if (slope > 0.45f) continue; // skip very steep areas

                CaveData cave = new CaveData();
                cave.width = caveWidth * verticalScale;
                cave.floorY = points[centerIdx].y - 0.1f;
                cave.ceilingY = cave.floorY + caveMaxCeilingHeight * verticalScale;
                cave.xMin = caveCenterX - cave.width * 0.5f;
                cave.xMax = caveCenterX + cave.width * 0.5f;

                // Entrance heights (smooth, wide).
                cave.entranceHeightLeft = R(caveMinEntranceHeight, caveMinEntranceHeight + 1.5f) * verticalScale;
                cave.entranceHeightRight = R(caveMinEntranceHeight, caveMinEntranceHeight + 1.5f) * verticalScale;
                cave.entranceLeftX = cave.xMin + cave.width * 0.15f;
                cave.entranceRightX = cave.xMax - cave.width * 0.15f;

                // Ceiling points (smooth curve, lower at entrances, higher in middle).
                cave.ceilingPoints = new List<Vector2>();
                int ceilingSegments = 16;
                for (int i = 0; i <= ceilingSegments; i++)
                {
                    float t = i / (float)ceilingSegments;
                    float x = Mathf.Lerp(cave.xMin, cave.xMax, t);
                    // Smooth curve: high in middle, low at entrances.
                    float heightT = Mathf.Lerp(cave.entranceHeightLeft, cave.entranceHeightRight, t);
                    float midBump = Mathf.Sin(t * Mathf.PI) * (cave.ceilingY - cave.floorY - Mathf.Max(cave.entranceHeightLeft, cave.entranceHeightRight)) * 0.6f;
                    float y = cave.floorY + heightT + midBump;
                    // Add smooth undulation.
                    float noise = Mathf.PerlinNoise(noiseOffA + x * 0.05f, c * 0.3f) * 0.5f - 0.25f;
                    y += noise * verticalScale * 0.4f;
                    cave.ceilingPoints.Add(new Vector2(x, y));
                }

                // Floor points (mostly flat with slight undulation).
                cave.floorPoints = new List<Vector2>();
                int floorSegments = 12;
                for (int i = 0; i <= floorSegments; i++)
                {
                    float t = i / (float)floorSegments;
                    float x = Mathf.Lerp(cave.xMin, cave.xMax, t);
                    float noise = Mathf.PerlinNoise(noiseOffB + x * 0.08f, c * 0.5f) * 0.3f - 0.15f;
                    float y = cave.floorY + noise * verticalScale * 0.2f;
                    cave.floorPoints.Add(new Vector2(x, y));
                }

                // Pillars (obstacles inside).
                cave.pillarPoints = new List<Vector2>();
                if (cavePillars)
                {
                    int pillarCount = rng.Next(1, 4);
                    for (int p = 0; p < pillarCount; p++)
                    {
                        float px = Mathf.Lerp(cave.xMin + cave.width * 0.2f, cave.xMax - cave.width * 0.2f, (float)rng.NextDouble());
                        float py = cave.floorY;
                        cave.pillarPoints.Add(new Vector2(px, py));
                    }
                }

                // Ledges (landing platforms inside cave).
                cave.ledgePoints = new List<Vector2>();
                int ledgeCount = rng.Next(1, 3);
                for (int l = 0; l < ledgeCount; l++)
                {
                    float lx = Mathf.Lerp(cave.xMin + cave.width * 0.25f, cave.xMax - cave.width * 0.25f, (float)rng.NextDouble());
                    float ly = cave.floorY + R(1.5f, 3.5f) * verticalScale;
                    cave.ledgePoints.Add(new Vector2(lx, ly));
                }

                // Difficulty multiplier: higher = smaller/tighter cave.
                cave.multiplier = Mathf.Clamp(minimumMultiplier + rng.Next(0, 3), minimumMultiplier, maximumMultiplier + distanceBonusMultiplier);
                cave.width = Mathf.Lerp(2.2f, 0.7f, Mathf.InverseLerp(minimumMultiplier, maximumMultiplier + distanceBonusMultiplier, cave.multiplier)) * caveWidth * verticalScale;
                cave.xMin = caveCenterX - cave.width * 0.5f;
                cave.xMax = caveCenterX + cave.width * 0.5f;

                data.caves.Add(cave);
            }
        }

        data.points = points;
        return data;
    }

    // Crea o recupera los objetos de los trozos cercanos y suelta los
    // lejanos (los datos se conservan: volver atras es identico, y se
    // regeneran igual si se desalojan de la caché).
    //
    // Solo trabaja cuando cambia el trozo central: antes creaba un
    // HashSet y una lista por frame. Y el horneado del trozo nuevo
    // (textura de ~1920 px: el coste gordo) va diferido al worker
    // por bandas salvo en el trozo del jugador, que nace ya horneado:
    // el trozo nuevo está a 2 trozos (120 u) de distancia, muy fuera
    // de pantalla, así que su textura puede llegar unos frames tarde
    // sin que se note; sus colisiones sí nacen al instante.
    private void EnsureChunks(float focusX)
    {
        int center = ChunkIndexAt(focusX);
        if (center == lastStreamCenter && chunkObjects.Count > 0)
            return;
        lastStreamCenter = center;

        // Soltar los trozos fuera del radio (y liberar su textura).
        List<int> evict = null;
        foreach (int idx in chunkObjects.Keys)
        {
            if (idx < center - streamRadius || idx > center + streamRadius)
            {
                if (evict == null) evict = new List<int>();
                evict.Add(idx);
            }
        }
        if (evict != null)
        {
            foreach (int idx in evict)
            {
                ChunkObjects rec = chunkObjects[idx];
                chunkObjects.Remove(idx);
                chunkRoots.Remove(idx);
                if (rec.root != null)
                    Destroy(rec.root);
                DestroyChunkSurface(rec);
            }
        }

        // Construir los que faltan, primero el del jugador. En la
        // carga inicial (sin ningún trozo vivo) los vecinos inmediatos
        // también se hornean al instante: son los que se ven a los
        // lados al nacer, y diferirlos dejaba ver el suelo aparecer a
        // tirones en el primer segundo. En vuelo ya existen, así que
        // el trozo nuevo (siempre a distancia 2) va diferido.
        bool firstStreaming = chunkObjects.Count == 0;
        TryBuildChunk(center, true);
        for (int d = 1; d <= streamRadius; d++)
        {
            bool bakeNow = firstStreaming && d == 1;
            TryBuildChunk(center - d, bakeNow);
            TryBuildChunk(center + d, bakeNow);
        }

        // Acotar la caché de datos: son deterministas por semilla, así
        // que soltar los lejanos no cambia el mundo al volver (solo se
        // regenera). Sin esto, volar lejos dejaba todos los perfiles
        // en memoria para siempre.
        List<int> dataEvict = null;
        foreach (int idx in chunkCache.Keys)
        {
            if (!chunkRoots.ContainsKey(idx) &&
                Mathf.Abs(idx - center) > streamRadius + 3)
            {
                if (dataEvict == null) dataEvict = new List<int>();
                dataEvict.Add(idx);
            }
        }
        if (dataEvict != null)
            foreach (int idx in dataEvict)
                chunkCache.Remove(idx);
    }

    private void TryBuildChunk(int index, bool bakeNow)
    {
        if (chunkRoots.ContainsKey(index))
            return;

        ChunkData data = GetOrCreateData(index);
        ChunkObjects rec = new ChunkObjects();
        rec.index = index;
        chunkObjects[index] = rec;
        chunkRoots[index] = BuildChunkObjects(data, rec, bakeNow);
    }

    private GameObject BuildChunkObjects(ChunkData data, ChunkObjects rec, bool bakeNow)
    {
        GameObject root = new GameObject("Generated_Chunk_" + data.index);
        root.transform.SetParent(transform, false);
        rec.root = root;

        // La silueta la define la textura horneada, así que la antigua
        // LineRenderer principal (1501 puntos) se construía, se subía a
        // GPU y se apagaba al final de este mismo método: trabajo
        // tirado en cada trozo. Solo hace falta su material compartido
        // para las líneas de plataforma y de cueva: se crea una vez.
        Material edgeMaterial = EdgeMaterial();

        // Colisionadores: roca partida en tramos cortos y plataformas.
        List<PadData> sorted = new List<PadData>(data.pads);
        sorted.Sort((a, b) => a.x0.CompareTo(b.x0));

        int cursor = 0;
        int terrainId = 0;
        foreach (PadData pad in sorted)
        {
            int start = IndexOfX(data, pad.x0);
            int end = IndexOfX(data, pad.x1);
            if (start > cursor)
                CreateRockSegments(root, rec, data, cursor, start, ref terrainId);
            CreateEdgeCollider(root, rec, "Generated_Pad_" + data.index + "_" + terrainId++, data.points, start, end, pad);
            cursor = end;
        }
        if (cursor < data.points.Length - 1)
            CreateRockSegments(root, rec, data, cursor, data.points.Length - 1, ref terrainId);

        // Etiquetas de multiplicador.
        for (int i = 0; i < sorted.Count; i++)
        {
            PadData pad = sorted[i];
            GameObject labelObject = new GameObject("Generated_Label_" + data.index + "_" + i);
            labelObject.transform.SetParent(root.transform, false);
            labelObject.transform.localPosition = new Vector3((pad.x0 + pad.x1) * 0.5f, pad.y - labelOffset * verticalScale, -0.1f);
            TextMeshPro label = labelObject.AddComponent<TextMeshPro>();
            label.text = pad.multiplier + "X";
            label.fontSize = labelFontSize * verticalScale;
            label.alignment = TextAlignmentOptions.Center;
            label.color = padLabelColor;
            label.fontStyle = FontStyles.Bold;
            label.textWrappingMode = TextWrappingModes.NoWrap;
            label.rectTransform.sizeDelta = new Vector2(3f * verticalScale, 1f * verticalScale);
            MeshRenderer mesh = labelObject.GetComponent<MeshRenderer>();
            if (mesh != null) mesh.sortingOrder = 5;
        }

        // Suelo lunar del trozo: en el jugador se hornea al instante;
        // en los demás va al worker por bandas (ver EnsureChunks).
        if (bakeNow)
            BakeChunkNow(data, rec);
        else
            QueueBake(rec);

        // Asteroides a la deriva (deterministas por semilla): se rompen
        // tocándolos con el motor encendido (ver Asteroid/LanderController).
        SpawnAsteroids(data, root);

        // Caves: dark interior, smooth ceilings, visible floors.
        foreach (CaveData cave in data.caves)
        {
            // Cave root.
            GameObject caveRoot = new GameObject("Generated_Cave_" + data.index + "_" + cave.xMin);
            caveRoot.transform.SetParent(root.transform, false);

            // Cave sprite (dark interior).
            BakeCave(cave, caveRoot, data.index);

            // Cave colliders: ceiling and floor as edge colliders.
            if (cave.ceilingPoints != null && cave.ceilingPoints.Count > 1)
            {
                GameObject ceilingObj = new GameObject("Cave_Ceiling_" + data.index);
                ceilingObj.transform.SetParent(caveRoot.transform, false);
                EdgeCollider2D ceilingEdge = ceilingObj.AddComponent<EdgeCollider2D>();
                Vector2[] ceilingPath = cave.ceilingPoints.ToArray();
                // Flip so normal points downward (into cave).
                for (int i = 0; i < ceilingPath.Length; i++)
                    ceilingPath[i] = new Vector2(ceilingPath[i].x, ceilingPath[i].y);
                ceilingEdge.points = ceilingPath;
            }

            if (cave.floorPoints != null && cave.floorPoints.Count > 1)
            {
                GameObject floorObj = new GameObject("Cave_Floor_" + data.index);
                floorObj.transform.SetParent(caveRoot.transform, false);
                EdgeCollider2D floorEdge = floorObj.AddComponent<EdgeCollider2D>();
                Vector2[] floorPath = cave.floorPoints.ToArray();
                floorEdge.points = floorPath;
            }

            // Pillars as circle colliders.
            foreach (Vector2 pillar in cave.pillarPoints)
            {
                GameObject pillarObj = new GameObject("Cave_Pillar_" + data.index);
                pillarObj.transform.SetParent(caveRoot.transform, false);
                CircleCollider2D pillarCol = pillarObj.AddComponent<CircleCollider2D>();
                pillarCol.radius = 0.3f * verticalScale;
                pillarCol.offset = pillar;
            }

            // Ledges as small landing pads.
            foreach (Vector2 ledge in cave.ledgePoints)
            {
                GameObject ledgeObj = new GameObject("Cave_Ledge_" + data.index);
                ledgeObj.transform.SetParent(caveRoot.transform, false);
                BoxCollider2D ledgeCol = ledgeObj.AddComponent<BoxCollider2D>();
                ledgeCol.size = new Vector2(1.2f * verticalScale, 0.15f * verticalScale);
                ledgeCol.offset = ledge;
                // Visual ledge line.
                LineRenderer ledgeLine = ledgeObj.AddComponent<LineRenderer>();
                ledgeLine.useWorldSpace = false;
                ledgeLine.loop = false;
                ledgeLine.positionCount = 2;
                ledgeLine.SetPosition(0, new Vector3(ledge.x - 0.6f * verticalScale, ledge.y, 0f));
                ledgeLine.SetPosition(1, new Vector3(ledge.x + 0.6f * verticalScale, ledge.y, 0f));
                ledgeLine.startWidth = 0.04f * verticalScale;
                ledgeLine.endWidth = 0.04f * verticalScale;
                ledgeLine.startColor = new Color(0.85f, 0.82f, 0.75f, 1f);
                ledgeLine.endColor = new Color(0.85f, 0.82f, 0.75f, 1f);
                ledgeLine.sortingOrder = 3;
                if (edgeMaterial != null)
                    ledgeLine.sharedMaterial = edgeMaterial;
            }

            // Ceiling and floor lines (smooth, defined).
            if (cave.ceilingPoints != null && cave.ceilingPoints.Count > 1)
            {
                LineRenderer ceilingLine = new GameObject("Cave_Ceiling_Line_" + data.index).AddComponent<LineRenderer>();
                ceilingLine.transform.SetParent(caveRoot.transform, false);
                ceilingLine.useWorldSpace = false;
                ceilingLine.loop = false;
                ceilingLine.positionCount = cave.ceilingPoints.Count;
                Vector3[] ceilingPositions = new Vector3[cave.ceilingPoints.Count];
                for (int i = 0; i < cave.ceilingPoints.Count; i++)
                    ceilingPositions[i] = new Vector3(cave.ceilingPoints[i].x, cave.ceilingPoints[i].y, -0.02f);
                ceilingLine.SetPositions(ceilingPositions);
                ceilingLine.startWidth = 0.035f * verticalScale;
                ceilingLine.endWidth = 0.035f * verticalScale;
                ceilingLine.startColor = new Color(0.75f, 0.72f, 0.65f, 1f);
                ceilingLine.endColor = new Color(0.75f, 0.72f, 0.65f, 1f);
                ceilingLine.sortingOrder = 2;
                if (edgeMaterial != null)
                    ceilingLine.sharedMaterial = edgeMaterial;
            }

            if (cave.floorPoints != null && cave.floorPoints.Count > 1)
            {
                LineRenderer floorLine = new GameObject("Cave_Floor_Line_" + data.index).AddComponent<LineRenderer>();
                floorLine.transform.SetParent(caveRoot.transform, false);
                floorLine.useWorldSpace = false;
                floorLine.loop = false;
                floorLine.positionCount = cave.floorPoints.Count;
                Vector3[] floorPositions = new Vector3[cave.floorPoints.Count];
                for (int i = 0; i < cave.floorPoints.Count; i++)
                    floorPositions[i] = new Vector3(cave.floorPoints[i].x, cave.floorPoints[i].y, -0.01f);
                floorLine.SetPositions(floorPositions);
                floorLine.startWidth = 0.03f * verticalScale;
                floorLine.endWidth = 0.03f * verticalScale;
                floorLine.startColor = new Color(0.82f, 0.80f, 0.74f, 1f);
                floorLine.endColor = new Color(0.82f, 0.80f, 0.74f, 1f);
                floorLine.sortingOrder = 2;
                if (edgeMaterial != null)
                    floorLine.sharedMaterial = edgeMaterial;
            }
        }

        return root;
    }

    private int IndexOfX(ChunkData data, float x)
    {
        return Mathf.Clamp(Mathf.RoundToInt((x - data.xMin) / data.dx), 0, data.points.Length - 1);
    }

    // Puntos de transición de un lado de la base: 1 unidad como mínimo
    // (o el ancho de la base) y más si el desnivel medido a 1 unidad del
    // borde es alto, con tope en `padMaxBlend` unidades.
    private int PadBlendSegments(Vector2[] points, int probe, float flatY, float padWidth, float spacing)
    {
        probe = Mathf.Clamp(probe, 0, points.Length - 1);
        float drop = Mathf.Abs(points[probe].y - flatY);
        float units = Mathf.Max(1f, padWidth);
        if (padBlendSlope > 0.01f)
            units = Mathf.Max(units, Mathf.Min(padMaxBlend, drop / padBlendSlope));
        return Mathf.CeilToInt(units / spacing);
    }

    // Material único para las líneas del terreno (plataformas y
    // cuevas). Antes se creaba uno nuevo por trozo construido.
    private Material EdgeMaterial()
    {
        if (terrainMaterial != null)
            return terrainMaterial;
        if (generatedEdgeMaterial != null)
            return generatedEdgeMaterial;

        Shader shader = Shader.Find("Universal Render Pipeline/2D/Sprite-Unlit-Default");
        if (shader == null) shader = Shader.Find("Sprites/Default");
        if (shader == null) return null;

        generatedEdgeMaterial = new Material(shader);
        generatedEdgeMaterial.name = "Generated_TerrainEdgeMaterial";
        return generatedEdgeMaterial;
    }

    // Roca entre [start, end] partida en colisionadores de
    // MaxColliderPoints como máximo (compartiendo el punto de corte):
    // mismo dibujo y misma colisión, pero cada pieza tiene una caja
    // de broadphase pequeña y el solver solo prueba contra la nave
    // los segmentos cercanos, no la cadena entera de 60 u.
    private void CreateRockSegments(GameObject root, ChunkObjects rec, ChunkData data, int start, int end, ref int terrainId)
    {
        int s = start;
        while (s < end)
        {
            int e = Mathf.Min(end, s + MaxColliderPoints - 1);
            CreateEdgeCollider(root, rec,
                "Generated_Rock_" + data.index + "_" + terrainId++,
                data.points, s, e, null);
            s = e;
        }
    }

    private void CreateEdgeCollider(GameObject root, ChunkObjects rec, string objectName, Vector2[] points, int start, int end, PadData? pad)
    {
        int count = end - start + 1;
        if (count < 2) return;

        GameObject segment = new GameObject("Generated_" + objectName);
        segment.transform.SetParent(root.transform, false);
        EdgeCollider2D edge = segment.AddComponent<EdgeCollider2D>();
        Vector2[] path = new Vector2[count];
        Array.Copy(points, start, path, 0, count);
        edge.points = path;

        ChunkSegment info = new ChunkSegment();
        info.edge = edge;
        info.start = start;
        info.count = count;
        rec.segments.Add(info);

        if (pad.HasValue)
        {
            LandingPad landingPad = segment.AddComponent<LandingPad>();
            landingPad.Configure(pad.Value.width, pad.Value.multiplier);

            LineRenderer padLine = segment.AddComponent<LineRenderer>();
            padLine.useWorldSpace = false;
            padLine.loop = false;
            padLine.positionCount = count;
            Vector3[] padPositions = new Vector3[count];
            for (int i = 0; i < count; i++)
                padPositions[i] = new Vector3(path[i].x, path[i].y, -0.01f);
            padLine.SetPositions(padPositions);
            info.padLine = padLine;

            Material edgeMaterial = EdgeMaterial();
            if (edgeMaterial != null)
                padLine.sharedMaterial = edgeMaterial;
            padLine.sortingOrder = 3;
            // Un poco más gruesa y nítida para que la base se lea bien.
            padLine.numCornerVertices = 2;
            padLine.numCapVertices = 2;
            padLine.startWidth = lineWidth * verticalScale * padLineWidthFactor;
            padLine.endWidth = lineWidth * verticalScale * padLineWidthFactor;
            padLine.startColor = padColor;
            padLine.endColor = padColor;

            if (padLights)
                CreatePadLights(segment.transform, path[0], path[count - 1]);
        }
    }

    // Luces de pista: un punto ámbar con halo en cada punta de la base y
    // unos puntitos que siguen hacia fuera, apoyados en el suelo. Usan un
    // material sin iluminar para que brillen aunque el suelo esté a oscuras.
    private void CreatePadLights(Transform parent, Vector2 left, Vector2 right)
    {
        Sprite dot = PadLightSprite();
        Material mat = PadLightMaterial();
        if (dot == null) return;
        float sprite = dot.bounds.size.x;

        for (int side = 0; side < 2; side++)
        {
            Vector2 tip = side == 0 ? left : right;
            float dir = side == 0 ? -1f : 1f;

            AddPadLight(parent, dot, mat, "Generated_PadGlow", tip, padGlowSize / sprite, padGlowColor, 6);
            AddPadLight(parent, dot, mat, "Generated_PadLight", tip, padLightSize / sprite, padLightColor, 7);

            for (int k = 1; k <= padTrailDots; k++)
            {
                float x = tip.x + dir * k * padTrailSpacing;
                Vector2 pos = new Vector2(x, HeightAt(x));
                Color c = padLightColor;
                c.a *= Mathf.Clamp01(1f - k * 0.22f);
                AddPadLight(parent, dot, mat, "Generated_PadTrail", pos, padTrailDotSize / sprite, c, 6);
            }
        }
    }

    private static void AddPadLight(Transform parent, Sprite sprite, Material mat, string name, Vector2 worldPos, float scale, Color color, int order)
    {
        GameObject go = new GameObject(name);
        go.transform.SetParent(parent, false);
        go.transform.localPosition = new Vector3(worldPos.x, worldPos.y, -0.02f);
        go.transform.localScale = new Vector3(scale, scale, 1f);
        SpriteRenderer r = go.AddComponent<SpriteRenderer>();
        r.sprite = sprite;
        r.color = color;
        r.sortingOrder = order;
        if (mat != null) r.sharedMaterial = mat;
    }

    private Sprite padLightSprite;
    private Texture2D padLightTexture;
    private Material padLightMaterial;

    // Círculo suave (centro lleno, borde que se desvanece), compartido
    // por todas las luces.
    private Sprite PadLightSprite()
    {
        if (padLightSprite != null) return padLightSprite;
        const int size = 64;
        padLightTexture = new Texture2D(size, size, TextureFormat.RGBA32, false);
        padLightTexture.name = "Generated_PadLightTexture";
        padLightTexture.filterMode = FilterMode.Bilinear;
        padLightTexture.wrapMode = TextureWrapMode.Clamp;
        Color32[] pixels = new Color32[size * size];
        float center = (size - 1) * 0.5f;
        for (int y = 0; y < size; y++)
        {
            for (int x = 0; x < size; x++)
            {
                float dx = (x - center) / center, dy = (y - center) / center;
                float d = Mathf.Sqrt(dx * dx + dy * dy);
                float a = 1f - Mathf.Clamp01((d - 0.35f) / 0.65f);
                a = a * a * (3f - 2f * a);
                pixels[y * size + x] = new Color32(255, 255, 255, (byte)Mathf.RoundToInt(a * 255f));
            }
        }
        padLightTexture.SetPixels32(pixels);
        padLightTexture.Apply(false, false);
        padLightSprite = Sprite.Create(padLightTexture, new Rect(0f, 0f, size, size), new Vector2(0.5f, 0.5f), size, 0, SpriteMeshType.FullRect);
        padLightSprite.name = "Generated_PadLightSprite";
        return padLightSprite;
    }

    private Material PadLightMaterial()
    {
        if (padLightMaterial != null) return padLightMaterial;
        Shader shader = Shader.Find("Universal Render Pipeline/2D/Sprite-Unlit-Default");
        if (shader == null) shader = Shader.Find("Sprites/Default");
        if (shader == null) return null;
        padLightMaterial = new Material(shader);
        padLightMaterial.name = "Generated_PadLightMaterial";
        return padLightMaterial;
    }

    // Altura exacta en cualquier x (genera los datos del trozo si faltan).
    public float HeightAt(float x)
    {
        ChunkData data = GetOrCreateData(ChunkIndexAt(x));
        float local = Mathf.Clamp(x, data.xMin, data.xMax - 0.0001f);
        int index = Mathf.Clamp(Mathf.FloorToInt((local - data.xMin) / data.dx), 0, data.points.Length - 2);
        float t = Mathf.InverseLerp(data.points[index].x, data.points[index + 1].x, local);
        return Mathf.Lerp(data.points[index].y, data.points[index + 1].y, t);
    }

    // Altura del terreno SIN las piedras (para pintar el degradado y la
    // luz del suelo sin franjas bajo cada piedra).
    private float BaseHeightAt(float x)
    {
        ChunkData data = GetOrCreateData(ChunkIndexAt(x));
        float local = Mathf.Clamp(x, data.xMin, data.xMax - 0.0001f);
        int index = Mathf.Clamp(Mathf.FloorToInt((local - data.xMin) / data.dx), 0, data.points.Length - 2);
        float t = Mathf.InverseLerp(data.points[index].x, data.points[index + 1].x, local);
        float y = Mathf.Lerp(data.points[index].y, data.points[index + 1].y, t);
        if (data.lift != null)
            y -= Mathf.Lerp(data.lift[index], data.lift[index + 1], t);
        return y;
    }

    public float GetHeightAt(float worldX)
    {
        if (chunkCache.Count == 0)
            return transform.position.y;

        // El generador vive en el origen sin rotación ni escala
        // (MainScene): el camino general invertía y aplicaba la
        // matriz del transform en cada llamada, y esto se llama cada
        // frame desde el HUD y el polvo al acercarse al suelo.
        if (IsIdentityTransform())
            return HeightAt(worldX);

        float localX = transform.InverseTransformPoint(new Vector3(worldX, transform.position.y, transform.position.z)).x;
        float h = HeightAt(localX);
        return transform.TransformPoint(new Vector3(localX, h, 0f)).y;
    }

    private bool IsIdentityTransform()
    {
        Vector3 p = transform.position;
        if (p.x != 0f || p.y != 0f || p.z != 0f)
            return false;
        Vector3 s = transform.lossyScale;
        if (s.x != 1f || s.y != 1f || s.z != 1f)
            return false;
        Quaternion r = transform.rotation;
        return Mathf.Abs(r.x) < 1e-6f &&
               Mathf.Abs(r.y) < 1e-6f &&
               Mathf.Abs(r.z) < 1e-6f;
    }

    /**
     * Excava un cráter donde explota la nave y devuelve las toneladas
     * arrancadas (volumen del cuenco × densidad de juego). Baja los
     * puntos del trozo en un perfil suave y parchea solo lo tocado:
     * los tramos de colisión afectados reciben sus puntos nuevos y la
     * textura se re-hornea únicamente en el rectángulo del cráter,
     * repartido en varios frames (PatchRoutine) mientras el fogonazo
     * de la explosión lo tapa. Antes esto destruía el trozo entero y
     * lo reconstruía síncrono en el frame del crash (colisionadores,
     * etiquetas, luces y una textura de ~1920 px), que era el tirón
     * grande al estrellarse. Lo llama `GameManager` en el crash; en
     * carrera la sala ya ha terminado para entonces.
     * @param worldPoint EN: Explosion point in world space. / ES: Punto de la explosión en mundo.
     * @returns EN: Terrain tons destroyed. / ES: Toneladas de terreno destruidas.
     */
    public float DestroyTerrainAt(Vector2 worldPoint)
    {
        Vector3 localPoint = transform.InverseTransformPoint(
            new Vector3(worldPoint.x, worldPoint.y, transform.position.z));
        ChunkData data = GetOrCreateData(ChunkIndexAt(localPoint.x));
        float radius = 2.2f * verticalScale;
        float depth = 0.55f * verticalScale;
        float volume = 0f;

        int i0 = IndexOfX(data, localPoint.x - radius);
        int i1 = IndexOfX(data, localPoint.x + radius);
        float oldMaxY = float.MinValue;
        float newMinY = float.MaxValue;

        for (int i = i0; i <= i1; i++)
        {
            float d = Mathf.Abs(data.points[i].x - localPoint.x);
            if (d >= radius) continue;
            if (data.points[i].y > oldMaxY) oldMaxY = data.points[i].y;
            float profile = depth * (0.5f + 0.5f * Mathf.Cos(Mathf.PI * d / radius));
            data.points[i].y -= profile;
            if (data.points[i].y < newMinY) newMinY = data.points[i].y;
            volume += profile * data.dx;
        }

        ChunkObjects rec;
        if (chunkObjects.TryGetValue(data.index, out rec) && rec.root != null)
        {
            // Parchear los tramos de colisión tocados por el cráter.
            foreach (ChunkSegment seg in rec.segments)
            {
                int segEnd = seg.start + seg.count - 1;
                if (segEnd < i0 || seg.start > i1)
                    continue;

                Vector2[] path = new Vector2[seg.count];
                Array.Copy(data.points, seg.start, path, 0, seg.count);
                seg.edge.points = path;

                if (seg.padLine != null)
                {
                    Vector3[] padPositions = new Vector3[seg.count];
                    for (int i = 0; i < seg.count; i++)
                        padPositions[i] = new Vector3(path[i].x, path[i].y, -0.01f);
                    seg.padLine.positionCount = seg.count;
                    seg.padLine.SetPositions(padPositions);
                }
            }

            // Re-hordear solo el rectángulo de la textura. Si el
            // trozo aún no tiene textura (horneado diferido en curso),
            // ese horneado ya leerá los puntos bajados.
            if (rec.surfaceTexture != null)
            {
                float margin = 0.4f * verticalScale;
                float px0 = localPoint.x - radius - margin;
                float px1 = localPoint.x + radius + margin;
                float py0 = (newMinY == float.MaxValue ? localPoint.y - depth : newMinY) - margin;
                float py1 = (oldMaxY == float.MinValue ? localPoint.y : oldMaxY) + margin;

                if (rec.patchDirty)
                {
                    px0 = Mathf.Min(rec.patchX0, px0);
                    px1 = Mathf.Max(rec.patchX1, px1);
                    py0 = Mathf.Min(rec.patchY0, py0);
                    py1 = Mathf.Max(rec.patchY1, py1);
                }
                rec.patchX0 = px0;
                rec.patchX1 = px1;
                rec.patchY0 = py0;
                rec.patchY1 = py1;
                rec.patchDirty = true;

                if (!rec.patchQueued)
                {
                    rec.patchQueued = true;
                    StartCoroutine(PatchRoutine(rec));
                }
            }
        }

        // Densidad de juego: un cráter típico rinde ~700 t (umbral I de
        // ACH-005 en dos explosiones buenas).
        return volume * 140f;
    }

    // Re-hornea en la textura del trozo solo la región del último
    // cráter, por bandas de filas con presupuesto de frame, y la
    // sube de una vez al acabar. Los mipmaps no se regeneran (el
    // cráter mide 4,4 u: con la textura minificada se funde solo).
    private IEnumerator PatchRoutine(ChunkObjects rec)
    {
        // El frame del crash ya lleva la explosión encima; el parche
        // entra a partir del siguiente.
        yield return null;

        while (rec.patchDirty)
        {
            float x0 = rec.patchX0;
            float x1 = rec.patchX1;
            float y0 = rec.patchY0;
            float y1 = rec.patchY1;
            rec.patchDirty = false;

            ChunkData data;
            if (rec.root == null ||
                !chunkObjects.TryGetValue(rec.index, out ChunkObjects current) ||
                current != rec ||
                rec.surfaceTexture == null ||
                !chunkCache.TryGetValue(rec.index, out data))
                break;

            BakeContext ctx = BuildBakeContext(data, rec);
            float dxWorld = ctx.chunkW / ctx.width;
            int ix0 = Mathf.Clamp(Mathf.FloorToInt((x0 - ctx.xMin) / dxWorld), 0, ctx.width - 1);
            int ix1 = Mathf.Clamp(Mathf.CeilToInt((x1 - ctx.xMin) / dxWorld) - 1, ix0, ctx.width - 1);
            int iy0 = Mathf.Clamp(Mathf.FloorToInt((y0 - ctx.yBottom) / ctx.rowH), 0, ctx.height - 1);
            int iy1 = Mathf.Clamp(Mathf.CeilToInt((y1 - ctx.yBottom) / ctx.rowH) - 1, iy0, ctx.height - 1);

            int patchW = ix1 - ix0 + 1;
            int patchH = iy1 - iy0 + 1;
            Color[] patch = new Color[patchW * patchH];

            int iy = iy0;
            while (iy <= iy1)
            {
                float deadline = Time.realtimeSinceStartup + 0.005f;
                while (iy <= iy1)
                {
                    ComputeBakeRegion(ctx, patch, patchW, ix0, ix1, iy, iy);
                    iy++;
                    if (Time.realtimeSinceStartup >= deadline)
                        break;
                }
                if (iy <= iy1)
                    yield return null;
            }

            if (rec.root == null || rec.surfaceTexture == null)
                break;

            rec.surfaceTexture.SetPixels(ix0, iy0, patchW, patchH, patch);
            rec.surfaceTexture.Apply(false, false);
        }

        rec.patchQueued = false;
    }

    /**
     * EN: Spawns the chunk's deterministic asteroids (seed-hashed, off pads).
     * ES: Coloca los asteroides deterministas del trozo (hash de semilla, fuera de plataformas).
     * @param data EN: Chunk data. / ES: Datos del trozo.
     * @param root EN: Chunk root. / ES: Raíz del trozo.
     */
    private void SpawnAsteroids(ChunkData data, GameObject root)
    {
        uint h0 = Hash((uint)data.index, 0xA57E1D1Du, (uint)generationSeed);
        int count = (int)(h0 % 3u);
        for (int i = 0; i < count; i++)
        {
            uint h = Hash((uint)(data.index * 131 + i * 17 + 1), 0xB10C4u, (uint)generationSeed);
            float fx = ((h >> 8) & 0xFFFFu) / 65535f;
            float x = Mathf.Lerp(data.xMin, data.xMax, fx);
            if (IsOnPad(data, x, 1.4f)) continue;
            float fy = ((h >> 24) & 0xFFu) / 255f;
            float y = HeightAt(x) + (2.3f + fy * 1.3f) * verticalScale;

            string rockKey = "Asteroid_" + data.index + "_" + i;
            if (Asteroid.IsDestroyed(rockKey))
                continue;

            GameObject rock = new GameObject(rockKey);
            rock.transform.SetParent(root.transform, false);
            rock.transform.localPosition = new Vector3(x, y, -0.05f);
            float diameter = (1.0f + fy * 0.5f) * verticalScale;
            rock.transform.localScale = new Vector3(diameter * 0.5f, diameter * 0.5f, 1f);

            SpriteRenderer renderer = rock.AddComponent<SpriteRenderer>();
            renderer.sprite = GetAsteroidSprite();
            renderer.sortingOrder = 3;

            CircleCollider2D col = rock.AddComponent<CircleCollider2D>();
            col.radius = 1f;
            rock.AddComponent<Asteroid>();
        }
    }

    /**
     * EN: Builds (once) the shared procedural rock sprite.
     * ES: Construye (una vez) el sprite de roca procedural compartido.
     * @returns EN: The rock sprite. / ES: El sprite de la roca.
     */
    private static Sprite GetAsteroidSprite()
    {
        if (asteroidSprite != null) return asteroidSprite;

        const int size = 64;
        Texture2D tex = new Texture2D(size, size, TextureFormat.RGBA32, false);
        Color32[] pixels = new Color32[size * size];
        float center = (size - 1) * 0.5f;
        for (int y = 0; y < size; y++)
        {
            for (int x = 0; x < size; x++)
            {
                float dx = (x - center) / size * 2f;
                float dy = (y - center) / size * 2f;
                float r = Mathf.Sqrt(dx * dx + dy * dy);
                float ang = Mathf.Atan2(dy, dx);
                float edge = 0.78f + 0.10f * Mathf.Sin(3f * ang + 1.3f)
                           + 0.06f * Mathf.Sin(7f * ang + 0.4f);
                if (r > edge)
                {
                    pixels[y * size + x] = new Color32(0, 0, 0, 0);
                    continue;
                }
                float grain = Hash01(x, y, 0x5EED);
                float shade = 0.32f + grain * 0.28f
                            - Mathf.Clamp01((r - 0.45f) * 1.5f) * 0.12f;
                byte v = (byte)(Mathf.Clamp01(shade) * 255f);
                pixels[y * size + x] = new Color32(v, v, (byte)(v + 8), 255);
            }
        }
        tex.SetPixels32(pixels);
        tex.filterMode = FilterMode.Bilinear;
        tex.Apply(false, false);
        asteroidSprite = Sprite.Create(
            tex, new Rect(0, 0, size, size), new Vector2(0.5f, 0.5f), 32f);
        return asteroidSprite;
    }

    // Suelo lunar de un trozo: textura pequena y nitida, opaca.
    private void BakeCave(CaveData cave, GameObject root, int chunkIndex)
    {
        // Create a simple dark cave sprite (solid dark color).
        // For now, just add a dark sprite renderer.
        GameObject spriteObj = new GameObject("Cave_Sprite_" + chunkIndex);
        spriteObj.transform.SetParent(root.transform, false);
        SpriteRenderer spriteRenderer = spriteObj.AddComponent<SpriteRenderer>();

        // Create a simple dark texture for the cave.
        int texWidth = 256;
        int texHeight = 128;
        Texture2D caveTex = new Texture2D(texWidth, texHeight, TextureFormat.RGBA32, false);
        Color32[] pixels = new Color32[texWidth * texHeight];
        // Dark cave color (slightly lighter than deep regolith).
        Color32 caveColor = new Color32(45, 42, 38, 255);
        for (int i = 0; i < pixels.Length; i++)
            pixels[i] = caveColor;
        caveTex.SetPixels32(pixels);
        caveTex.Apply(false, false);
        caveTex.filterMode = FilterMode.Trilinear;
        caveTex.anisoLevel = 4;
        Sprite caveSprite = Sprite.Create(caveTex, new Rect(0, 0, texWidth, texHeight), new Vector2(0.5f, 0.5f), 64f);
        spriteRenderer.sprite = caveSprite;
        spriteRenderer.sortingOrder = 1; // Behind surface, above background.

        // Position and scale to fit cave bounds.
        float caveWidth = cave.xMax - cave.xMin;
        float caveHeight = cave.ceilingY - cave.floorY;
        spriteObj.transform.localPosition = new Vector3((cave.xMin + cave.xMax) * 0.5f, (cave.floorY + cave.ceilingY) * 0.5f, 0.2f);
        spriteObj.transform.localScale = new Vector3(caveWidth, caveHeight, 1f);
    }

    // Parámetros de un horneado del suelo lunar: geometría de la
    // textura y columnas ya calculadas. Lo comparten el horneado
    // completo (trozo nuevo, síncrono o diferido por bandas) y el
    // parche de un cráter, que reusa la geometría guardada en el
    // `ChunkObjects` para que las coordenadas de la textura no se
    // muevan.
    private sealed class BakeContext
    {
        public ChunkData data;
        public float xMin;
        public float xMax;
        public float chunkW;
        public int width;
        public int height;
        public float yTop;
        public float yBottom;
        public float yRange;
        public float rowH;
        public float dxWorld;
        public float pixelsPerUnit;
        public float[] columns;
        public float[] baseColumns;
        public float[] ridgeY;
        public float[] slopeLight;
        public float[] facetLight;
        public int colorSeed;
        public float seedFx;
        public float seedFy;
        public float cosA;
        public float sinA;
        public float cosB;
        public float sinB;
        public float cosC;
        public float sinC;
        public float cosD;
        public float sinD;
        public float gradientDepth;
        public float edgeSmoothPx;
    }

    private BakeContext BuildBakeContext(ChunkData data, ChunkObjects geometrySource)
    {
        float xMin = data.xMin;
        float xMax = data.xMax;
        float chunkW = Mathf.Max(0.001f, xMax - xMin);

        bool reuseGeometry = geometrySource != null && geometrySource.surfaceTexture != null;
        int width;
        int height;
        float yTop;
        float yBottom;
        float pixelsPerUnit;
        float[] ridgeY;

        if (reuseGeometry)
        {
            // Parche de cráter: misma textura, mismas coordenadas.
            width = geometrySource.bakeWidth;
            height = geometrySource.bakeHeight;
            yTop = geometrySource.bakeYTop;
            yBottom = geometrySource.bakeYBottom;
            pixelsPerUnit = width / chunkW;
            ridgeY = drawFarRidge ? new float[width] : null;
            if (drawFarRidge)
            {
                for (int ix = 0; ix < width; ix++)
                    ridgeY[ix] = RidgeHeightAt(xMin + (ix + 0.5f) * (chunkW / width));
            }
        }
        else
        {
            float highest = float.MinValue;
            float lowest = float.MaxValue;
            for (int i = 0; i < data.points.Length; i++)
            {
                if (data.points[i].y > highest) highest = data.points[i].y;
                if (data.points[i].y < lowest) lowest = data.points[i].y;
            }

            // Sierra lejana: su altura por columna se calcula aquí porque
            // puede asomar por encima del punto más alto del trozo.
            const float bakePixelsPerUnit = 32f;
            int ridgeCols = Mathf.Clamp(Mathf.RoundToInt(chunkW * bakePixelsPerUnit), 1024, 2048);
            ridgeY = drawFarRidge ? new float[ridgeCols] : null;
            if (drawFarRidge)
            {
                for (int ix = 0; ix < ridgeCols; ix++)
                {
                    ridgeY[ix] = RidgeHeightAt(xMin + (ix + 0.5f) * (chunkW / ridgeCols));
                    if (ridgeY[ix] > highest) highest = ridgeY[ix];
                }
            }

            yTop = highest + 0.5f * verticalScale;
            yBottom = lowest - Mathf.Max(1f, regolithFillDepth) * verticalScale;
            float range = Mathf.Max(0.001f, yTop - yBottom);

            // Resolución alta para que no se vea pixelado al acercar la
            // cámara: ~32 px por unidad de mundo (≈1920 px por trozo de 60u).
            // Con mipmaps + trilinear el minificado a lo lejos tampoco
            // dentellea ni parpadea.
            width = ridgeCols;
            height = Mathf.Clamp(Mathf.RoundToInt(width * range / chunkW), 128, 1024);
            pixelsPerUnit = width / chunkW;
        }

        float yRange = Mathf.Max(0.001f, yTop - yBottom);
        float[] columns = new float[width];
        float[] baseColumns = new float[width];
        for (int ix = 0; ix < width; ix++)
        {
            float cx = Mathf.Lerp(xMin, xMax, (ix + 0.5f) / width);
            columns[ix] = HeightAt(cx);
            baseColumns[ix] = BaseHeightAt(cx);
        }

        float dxWorld = chunkW / width;
        float rowH = (yTop - yBottom) / (height - 1);
        // Suavizado de borde en mundo (~0,055 u), a cualquier resolución.
        float edgeSmoothPx = 1.75f * (pixelsPerUnit / 32f);

        // Luz por pendiente: las laderas que miran a la izquierda (de
        // donde viene el sol) algo más claras; se nota solo cerca de la
        // superficie.
        // Se mide sobre el terreno SIN piedras: si no, cada piedra dejaría
        // una franja vertical de luz hacia abajo.
        float[] slopeLight = new float[width];
        // Luz de las caras de las piedras: la pendiente que añade la
        // piedra, solo dentro de ella. Así se ven en volumen.
        float[] facetLight = new float[width];
        for (int ix = 1; ix < width - 1; ix++)
        {
            float slope = (baseColumns[ix + 1] - baseColumns[ix - 1]) / (2f * dxWorld);
            slopeLight[ix] = Mathf.Clamp(slope * 0.05f, -0.06f, 0.06f);
            float rockSlope = (columns[ix + 1] - columns[ix - 1]) / (2f * dxWorld) - slope;
            facetLight[ix] = Mathf.Clamp(rockSlope * 0.15f, -rockFacetLight, rockFacetLight);
        }

        // Semilla GLOBAL para el ruido de color: sin el índice del trozo,
        // así dos trozos vecinos calculan lo mismo en la costura y no se
        // ve un salto de tono entre texturas.
        int colorSeed = generationSeed ^ 0x2545F491;
        // Manchas del suelo sin estructura de rejilla: ruido de gradiente
        // (Perlin) con cada octava rotada y desplazada un ángulo
        // irracional distinto, para que no aparezcan cuadrados.
        // Escalas: ~6u, ~1.5u, ~0.4u y ~0.12u. Borde con antialiasing.
        float seedFx = (colorSeed & 0xFFFF) * 0.001953125f;
        float seedFy = ((colorSeed >> 16) & 0xFFFF) * 0.001953125f;
        const float rotA = 1.941611f;
        const float rotB = 3.141593f;
        const float rotC = 5.083204f;
        const float rotD = 7.583760f;
        float cosA = Mathf.Cos(rotA), sinA = Mathf.Sin(rotA);
        float cosB = Mathf.Cos(rotB), sinB = Mathf.Sin(rotB);
        float cosC = Mathf.Cos(rotC), sinC = Mathf.Sin(rotC);
        float cosD = Mathf.Cos(rotD), sinD = Mathf.Sin(rotD);

        // Degradado medido desde la superficie de cada columna (no desde
        // el trozo): la misma profundidad da el mismo gris a los dos
        // lados de una costura.
        float gradientDepth = Mathf.Max(0.001f, surfaceGradientDepth * verticalScale);

        BakeContext ctx = new BakeContext();
        ctx.data = data;
        ctx.xMin = xMin;
        ctx.xMax = xMax;
        ctx.chunkW = chunkW;
        ctx.width = width;
        ctx.height = height;
        ctx.yTop = yTop;
        ctx.yBottom = yBottom;
        ctx.yRange = yRange;
        ctx.rowH = rowH;
        ctx.dxWorld = dxWorld;
        ctx.pixelsPerUnit = pixelsPerUnit;
        ctx.columns = columns;
        ctx.baseColumns = baseColumns;
        ctx.ridgeY = ridgeY;
        ctx.slopeLight = slopeLight;
        ctx.facetLight = facetLight;
        ctx.colorSeed = colorSeed;
        ctx.seedFx = seedFx;
        ctx.seedFy = seedFy;
        ctx.cosA = cosA;
        ctx.sinA = sinA;
        ctx.cosB = cosB;
        ctx.sinB = sinB;
        ctx.cosC = cosC;
        ctx.sinC = sinC;
        ctx.cosD = cosD;
        ctx.sinD = sinD;
        ctx.gradientDepth = gradientDepth;
        ctx.edgeSmoothPx = edgeSmoothPx;
        return ctx;
    }

    // Píxeles del suelo lunar en el rectángulo de textura
    // [ix0..ix1] × [iy0..iy1] (inclusive), escritos en `dst` con
    // `dstWidth` como zancada. El horneado completo y el parche de
    // un cráter usan el mismo cálculo, así el parche empalma con el
    // resto de la textura.
    private void ComputeBakeRegion(BakeContext ctx, Color[] dst, int dstWidth, int ix0, int ix1, int iy0, int iy1)
    {
        float yBottom = ctx.yBottom;
        float rowH = ctx.rowH;
        float dxWorld = ctx.dxWorld;
        float[] columns = ctx.columns;
        float[] baseColumns = ctx.baseColumns;
        float[] ridgeY = ctx.ridgeY;
        float[] slopeLight = ctx.slopeLight;
        float[] facetLight = ctx.facetLight;
        int colorSeed = ctx.colorSeed;
        float seedFx = ctx.seedFx;
        float seedFy = ctx.seedFy;
        float cosA = ctx.cosA;
        float sinA = ctx.sinA;
        float cosB = ctx.cosB;
        float sinB = ctx.sinB;
        float cosC = ctx.cosC;
        float sinC = ctx.sinC;
        float cosD = ctx.cosD;
        float sinD = ctx.sinD;
        float gradientDepth = ctx.gradientDepth;
        float edgeSmoothPx = ctx.edgeSmoothPx;
        float xMin = ctx.xMin;
        const float invA = 1f / 6f;
        const float invB = 1f / 1.5f;
        const float invC = 1f / 0.4f;
        const float invD = 1f / 0.12f;

        for (int ix = ix0; ix <= ix1; ix++)
        {
            float surfaceY = columns[ix];
            float baseY = baseColumns[ix];
            float surfF = (surfaceY - yBottom) / rowH;
            float wx = xMin + (ix + 0.5f) * dxWorld;

            for (int iy = iy0; iy <= iy1; iy++)
            {
                float wy = yBottom + iy * rowH;

                // Sierra lejana, detrás del suelo: degradado casi negro
                // con una línea fina arriba.
                Color back = new Color(0f, 0f, 0f, 0f);
                if (drawFarRidge)
                {
                    float ridgeDepth = (ridgeY[ix] - wy) / rowH; // px bajo su cresta
                    if (ridgeDepth > -1f)
                    {
                        back = Color.Lerp(ridgeTopColor, ridgeBottomColor, (ridgeY[ix] - wy) / (2.5f * verticalScale));
                        float stroke = Mathf.Clamp01(1f - Mathf.Abs(ridgeDepth - 0.5f));
                        back = Color.Lerp(back, ridgeEdgeColor, stroke);
                        back.a = Mathf.Clamp01(ridgeDepth + 0.5f);
                    }
                }

                // Distancia en px por debajo de la superficie.
                float d = surfF - iy;
                if (d <= 0f)
                {
                    dst[(iy - iy0) * dstWidth + (ix - ix0)] = back;
                    continue;
                }

                // Alpha con borde suave de ~2 px.
                float a = Mathf.Clamp01(d / edgeSmoothPx);
                a = a * a * (3f - 2f * a);

                float depthBelow = surfaceY - wy;

                // Degradado desde el suelo sin piedras: la piedra lleva el
                // gris de arriba y no oscurece la columna de debajo.
                float t = Mathf.Clamp01(Mathf.Max(0f, baseY - wy) / gradientDepth);
                Color color = t < 0.4f
                    ? Color.Lerp(surfaceTopColor, surfaceMidColor, t / 0.4f)
                    : Color.Lerp(surfaceMidColor, surfaceDeepColor, (t - 0.4f) / 0.6f);

                float depthUnits = depthBelow / Mathf.Max(0.001f, verticalScale);
                float surfaceWeight = depthUnits > 5f
                    ? 0f
                    : Mathf.Exp(-Mathf.Max(0f, depthBelow) / 1.2f);

                float rx = wx + seedFx * 97f;
                float ry = wy + seedFy * 97f;
                float ax = (rx * cosA - ry * sinA) * invA + 13.1f;
                float ay = (rx * sinA + ry * cosA) * invA + 7.7f;
                float bx = (rx * cosB - ry * sinB) * invB + 41.3f;
                float by = (rx * sinB + ry * cosB) * invB + 29.9f;
                float cx = (rx * cosC - ry * sinC) * invC + 63.5f;
                float cy = (rx * sinC + ry * cosC) * invC + 17.2f;
                float dx = (rx * cosD - ry * sinD) * invD + 5.9f;
                float dy = (rx * sinD + ry * cosD) * invD + 88.4f;

                float maria = Perlin2D(ax, ay, colorSeed);
                float mid = Perlin2D(bx, by, colorSeed ^ 0x5f3759df);

                // El detalle fino y el grano solo se leen cerca de la
                // superficie: por debajo de ~3,4 u se desvanecen a
                // cero (sin costura) y se ahorran dos Perlin por píxel
                // en la mayor parte del relleno bajo el suelo, que es
                // donde se iba el grueso del tiempo de horneado.
                float detailFade = 1f - Smooth01(2.2f, 3.4f, depthUnits);
                float fine = 0.5f;
                float micro = 0.5f;
                float grain = 0f;
                if (detailFade > 0f)
                {
                    fine = Perlin2D(cx, cy, colorSeed ^ 0x3c6ef372);
                    micro = Perlin2D(dx, dy, colorSeed ^ 0x165667b1);

                    // Grano de polvo: un valor fijo por cada 1/32 de unidad
                    // del mundo (no por píxel de textura), igual en la costura.
                    uint gh = Hash((uint)Mathf.FloorToInt(wx * 32f), (uint)Mathf.FloorToInt(wy * 32f), (uint)colorSeed);
                    grain = ((gh & 0xFFu) / 255f - 0.5f) * 0.10f * detailFade;
                }

                float mottle = (maria - 0.5f) * 0.10f
                             + (mid - 0.5f) * 0.055f
                             + (fine - 0.5f) * 0.04f * detailFade
                             + (micro - 0.5f) * 0.035f * detailFade;

                float inRock = Mathf.Clamp01((wy - baseY) / rowH * 0.5f + 1f);
                float lum = Mathf.Max(0f, 1f + slopeLight[ix] * surfaceWeight * 2f + facetLight[ix] * 2f * inRock + mottle + grain);
                float mariaT = maria - 0.5f;
                color.r = Mathf.Clamp01(color.r * lum - mariaT * 0.006f);
                color.g = Mathf.Clamp01(color.g * lum);
                color.b = Mathf.Clamp01(color.b * lum + mariaT * 0.008f);
                color.a = a;
                // En el borde suavizado, el suelo se funde con la sierra
                // que tiene detrás (no con el cielo).
                if (a < 1f && back.a > 0f)
                {
                    float outA = a + back.a * (1f - a);
                    float wb = back.a * (1f - a) / outA;
                    float wg = a / outA;
                    color = new Color(color.r * wg + back.r * wb, color.g * wg + back.g * wb, color.b * wg + back.b * wb, outA);
                }
                dst[(iy - iy0) * dstWidth + (ix - ix0)] = color;
            }
        }
    }

    // Horneado completo en el acto (solo el trozo del jugador al
    // construirlo: es el que se ve). El resto va por el worker.
    private void BakeChunkNow(ChunkData data, ChunkObjects rec)
    {
        if (!drawLunarSurface) return;

        BakeContext ctx = BuildBakeContext(data, null);
        Color[] pixels = new Color[ctx.width * ctx.height];
        ComputeBakeRegion(ctx, pixels, ctx.width, 0, ctx.width - 1, 0, ctx.height - 1);
        FinishBake(ctx, pixels, rec);
    }

    private void QueueBake(ChunkObjects rec)
    {
        if (!drawLunarSurface || rec.bakeQueued)
            return;

        rec.bakeQueued = true;
        bakeQueue.Add(rec);
        if (!bakeWorkerRunning)
            StartCoroutine(BakeWorker());
    }

    private bool ChunkObjectsAlive(ChunkObjects rec)
    {
        ChunkObjects current;
        return rec.root != null &&
               chunkObjects.TryGetValue(rec.index, out current) &&
               current == rec;
    }

    // Worker único de horneado: procesa la cola en orden (primero el
    // trozo más cercano, que es como EnsureChunks los encola) con un
    // presupuesto de ~5 ms por frame. Un trozo tarda así unos pocos
    // frames en aparecer, pero ninguno bloquea el juego: es lo que
    // quitaba el tirón al cruzar de trozo volando.
    private IEnumerator BakeWorker()
    {
        bakeWorkerRunning = true;

        while (bakeQueue.Count > 0)
        {
            ChunkObjects rec = bakeQueue[0];
            bakeQueue.RemoveAt(0);
            rec.bakeQueued = false;

            ChunkData data;
            if (!ChunkObjectsAlive(rec) ||
                !chunkCache.TryGetValue(rec.index, out data))
                continue;

            BakeContext ctx = BuildBakeContext(data, null);
            Color[] pixels = new Color[ctx.width * ctx.height];

            int iy = 0;
            while (iy < ctx.height)
            {
                float deadline = Time.realtimeSinceStartup + 0.005f;
                while (iy < ctx.height)
                {
                    ComputeBakeRegion(ctx, pixels, ctx.width, 0, ctx.width - 1, iy, iy);
                    iy++;
                    if (Time.realtimeSinceStartup >= deadline)
                        break;
                }
                if (iy < ctx.height)
                    yield return null;
            }

            if (ChunkObjectsAlive(rec))
                FinishBake(ctx, pixels, rec);
        }

        bakeWorkerRunning = false;
    }

    private Material EnsureSurfaceMaterial()
    {
        if (generatedSurfaceMaterial == null)
        {
            Shader shader = Shader.Find("Universal Render Pipeline/2D/Sprite-Lit-Default");
            if (shader == null) shader = Shader.Find("Universal Render Pipeline/2D/Sprite-Unlit-Default");
            if (shader == null) shader = Shader.Find("Sprites/Default");
            if (shader != null)
            {
                generatedSurfaceMaterial = new Material(shader);
                generatedSurfaceMaterial.name = "Generated_LunarSurfaceMaterial";
            }
        }
        return generatedSurfaceMaterial;
    }

    private void FinishBake(BakeContext ctx, Color[] pixels, ChunkObjects rec)
    {
        Texture2D tex = new Texture2D(ctx.width, ctx.height, TextureFormat.RGBA32, true);
        tex.name = "Generated_LunarSurfaceTexture_" + ctx.data.index;
        // Trilinear + mipmaps + anisotrópico alto: ni pixelado de cerca
        // (alta resolución) ni aliasing/dentado de lejos (minificado).
        tex.filterMode = FilterMode.Trilinear;
        tex.wrapMode = TextureWrapMode.Clamp;
        tex.anisoLevel = 8;
        tex.SetPixels(pixels);
        tex.Apply(true, false);

        Sprite sprite = Sprite.Create(tex, new Rect(0f, 0f, ctx.width, ctx.height), new Vector2(0.5f, 0.5f), ctx.pixelsPerUnit, 0, SpriteMeshType.FullRect);
        sprite.name = "Generated_LunarSurfaceSprite_" + ctx.data.index;

        DestroyChunkSurface(rec);
        rec.surfaceTexture = tex;
        rec.surfaceSprite = sprite;
        rec.bakeWidth = ctx.width;
        rec.bakeHeight = ctx.height;
        rec.bakeYTop = ctx.yTop;
        rec.bakeYBottom = ctx.yBottom;
        rec.bakeRowH = ctx.rowH;

        GameObject surface = new GameObject("Generated_LunarSurface_Chunk_" + ctx.data.index);
        surface.transform.SetParent(rec.root.transform, false);
        surface.transform.localPosition = new Vector3((ctx.xMin + ctx.xMax) * 0.5f, (ctx.yTop + ctx.yBottom) * 0.5f, 0.35f);
        SpriteRenderer renderer = surface.AddComponent<SpriteRenderer>();
        renderer.sprite = sprite;
        renderer.sortingOrder = surfaceSortingOrder;
        renderer.sharedMaterial = EnsureSurfaceMaterial();
    }

    private void DestroyChunkSurface(ChunkObjects rec)
    {
        if (rec == null)
            return;

        if (rec.surfaceSprite != null)
        {
            if (Application.isPlaying) Destroy(rec.surfaceSprite);
            else DestroyImmediate(rec.surfaceSprite);
            rec.surfaceSprite = null;
        }
        if (rec.surfaceTexture != null)
        {
            if (Application.isPlaying) Destroy(rec.surfaceTexture);
            else DestroyImmediate(rec.surfaceTexture);
            rec.surfaceTexture = null;
        }
    }

    private bool IsOnPad(ChunkData data, float x, float halfWidth)
    {
        foreach (PadData pad in data.pads)
        {
            if (x >= pad.x0 - halfWidth && x <= pad.x1 + halfWidth)
                return true;
        }
        return false;
    }

    // Altura de la sierra lejana en x: el relieve suavizado (media de
    // ±3u) un poco más arriba, con una onda lenta propia. Solo depende
    // de x, así que dos trozos vecinos la ven igual en la costura. Detrás
    // de una montaña cercana queda tapada; en los valles asoma.
    private float RidgeHeightAt(float x)
    {
        float sum = 0f;
        float weights = 0f;
        for (int k = -4; k <= 4; k++)
        {
            float w = 5f - Mathf.Abs(k);
            sum += HeightAt(x + k * 0.75f) * w;
            weights += w;
        }
        int ridgeSeed = generationSeed ^ 0x2C1B3C6D;
        float wave = Perlin2D(x * 0.35f + 11.7f, 5.3f, ridgeSeed) - 0.5f;
        float detail = Perlin2D(x * 1.7f + 3.1f, 9.1f, ridgeSeed ^ 0x51ED270B) - 0.5f;
        return sum / weights + (0.4f + wave * 0.6f + detail * 0.22f) * verticalScale;
    }

    private static uint Hash(uint x, uint y, uint seed)
    {
        uint h = x * 374761393u + y * 668265263u + seed * 2246822519u;
        h = (h ^ (h >> 13)) * 1274126177u;
        return h ^ (h >> 16);
    }

    // Ruido de valor barato y determinista para la textura lunar
    // (maria y detalle). Sin estado: el mismo (x, y, seed) da lo mismo.
    private static float Hash01(int x, int y, int seed)
    {
        uint h = (uint)(x * 374761393 + y * 668265263 + seed * 2246822519);
        h = (h ^ (h >> 13)) * 1274126177u;
        h ^= h >> 16;
        return (h & 0xFFFFFFu) / 16777215f;
    }

    // Ruido de gradiente (Perlin clásico) determinista, en 0..1.
    // A diferencia del ruido de valor, los cruces entre celdas son
    // tangenciales continuos: no hay "cajas" visibles, aunque las
    // coordenadas vengan rotadas.
    private static float Perlin2D(float x, float y, int seed)
    {
        int xi = Mathf.FloorToInt(x);
        int yi = Mathf.FloorToInt(y);
        float xf = x - xi;
        float yf = y - yi;

        float u = xf * xf * xf * (xf * (xf * 6f - 15f) + 10f);
        float v = yf * yf * yf * (yf * (yf * 6f - 15f) + 10f);

        float n00 = GradDot(xi, yi, xf, yf, seed);
        float n10 = GradDot(xi + 1, yi, xf - 1f, yf, seed);
        float n01 = GradDot(xi, yi + 1, xf, yf - 1f, seed);
        float n11 = GradDot(xi + 1, yi + 1, xf - 1f, yf - 1f, seed);

        float nx0 = n00 + u * (n10 - n00);
        float nx1 = n01 + u * (n11 - n01);
        // ~0.7071 es el máximo teórico del gradiente unitario en 2D.
        return 0.5f + 0.70710678f * (nx0 + v * (nx1 - nx0));
    }

    // Producto punto entre el gradiente del nudo (uno de 8 ejes) y el
    // vector al punto.
    private static float GradDot(int xi, int yi, float dx, float dy, int seed)
    {
        uint h = Hash((uint)xi, (uint)yi, (uint)seed);
        switch (h & 7u)
        {
            case 0: return dx;
            case 1: return -dx;
            case 2: return dy;
            case 3: return -dy;
            case 4: return (dx + dy) * 0.70710678f;
            case 5: return (dx - dy) * 0.70710678f;
            case 6: return (-dx + dy) * 0.70710678f;
            default: return (-dx - dy) * 0.70710678f;
        }
    }

    private void DemoteStarParticles()
    {
        ParticleSystemRenderer[] particles = FindObjectsByType<ParticleSystemRenderer>(FindObjectsSortMode.None);
        foreach (ParticleSystemRenderer particle in particles)
            particle.sortingOrder = starSortingOrder;
    }

    private float RandomRange(float min, float max)
    {
        return Mathf.Lerp(min, max, (float)random.NextDouble());
    }

    private void DestroySurfaceResources()
    {
        if (generatedSurfaceMaterial != null)
        {
            if (Application.isPlaying) Destroy(generatedSurfaceMaterial);
            else DestroyImmediate(generatedSurfaceMaterial);
            generatedSurfaceMaterial = null;
        }
        // Recursos compartidos de las luces de pista.
        UnityEngine.Object[] padResources = { padLightSprite, padLightTexture, padLightMaterial };
        foreach (UnityEngine.Object res in padResources)
        {
            if (res == null) continue;
            if (Application.isPlaying) Destroy(res);
            else DestroyImmediate(res);
        }
        padLightSprite = null;
        padLightTexture = null;
        padLightMaterial = null;
        if (generatedEdgeMaterial != null)
        {
            if (Application.isPlaying) Destroy(generatedEdgeMaterial);
            else DestroyImmediate(generatedEdgeMaterial);
            generatedEdgeMaterial = null;
        }
        // Texturas y sprites de los trozos vivos (los descargados ya
        // se liberaron en EnsureChunks).
        foreach (ChunkObjects rec in chunkObjects.Values)
            DestroyChunkSurface(rec);
    }

    private void ClearGeneratedObjects()
    {
        for (int i = transform.childCount - 1; i >= 0; i--)
        {
            Transform child = transform.GetChild(i);
            if (!child.name.StartsWith("Generated_"))
                continue;
            if (Application.isPlaying)
                Destroy(child.gameObject);
            else
                DestroyImmediate(child.gameObject);
        }

        chunkRoots.Clear();
        DestroySurfaceResources();
        chunkObjects.Clear();
        bakeQueue.Clear();
        lastStreamCenter = int.MinValue;
    }

    private void OnDestroy()
    {
        if (!Application.isPlaying)
            return;

        DestroySurfaceResources();
    }
}
