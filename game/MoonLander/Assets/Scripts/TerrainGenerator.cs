using System;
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
	[Tooltip("Distancia entre muestras del perfil. Más pequeño = silueta más detallada.")]
	[SerializeField] private float sampleSpacing = 0.25f;
	[Tooltip("Distancia entre anclas del relieve (el trazado angular del terreno original).")]
	[SerializeField] private float anchorSpacing = 1.8f;
	[Tooltip("Frecuencia del detalle de Perlin en x.")]
	[SerializeField] private float detailFrequency = 0.255f;
	[Tooltip("Altura del relieve: 1 = original, 0.45 = suelo más regular. >1 = montañas altas.")]
	[SerializeField] private float reliefScale = 1f;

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
    [SerializeField] private Color regolithSurfaceColor = new Color(0.82f, 0.80f, 0.74f, 1f);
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

    private float verticalScale = 1f;
    private System.Random random;
    private int generationSeed;
    private Material generatedSurfaceMaterial;
    private readonly List<Texture2D> generatedChunkTextures = new List<Texture2D>();
    private readonly List<Sprite> generatedChunkSprites = new List<Sprite>();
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
        random = new System.Random(seed);

        // Desfases estables por semilla para que cada partida sea distinta
        // pero cada trozo sea reproducible dentro de la partida.
        noiseOffA = (float)random.NextDouble() * 1000f;
        noiseOffB = (float)random.NextDouble() * 1000f;
        noiseOffBound = (float)random.NextDouble() * 1000f;
        noiseOffAnchor = (float)random.NextDouble() * 1000f;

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

            return int.TryParse(pair.Substring(5), out seed);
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
        float anchorT = x / anchorSpacing;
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
            verticalScale * reliefScale;

        return y;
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
            shaped * heightVariation * verticalScale * reliefScale;
    }

    private ChunkData BuildChunkData(int index)
    {
        ChunkData data = new ChunkData();
        data.index = index;
        data.xMin = index * chunkUnits;
        data.xMax = (index + 1) * chunkUnits;

        int n = Mathf.Clamp(Mathf.CeilToInt(chunkUnits / Mathf.Max(0.05f, sampleSpacing)) + 1, 50, 400);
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

            int blend = Mathf.Max(4, padSegments);
            for (int k = 1; k <= blend; k++)
            {
                float f = 1f - (float)k / (blend + 1f);
                float smooth = f * f * (3f - 2f * f);
                int li = start - k, ri = end + k;
                if (li >= 0) points[li].y = Mathf.Lerp(points[li].y, flatY, smooth * 0.7f);
                if (ri < n) points[ri].y = Mathf.Lerp(points[ri].y, flatY, smooth * 0.7f);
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
    // lejanos (los datos se conservan: volver atras es identico).
    private void EnsureChunks(float focusX)
    {
        int center = ChunkIndexAt(focusX);
        HashSet<int> want = new HashSet<int>();
        for (int i = center - streamRadius; i <= center + streamRadius; i++)
            want.Add(i);

        List<int> alive = new List<int>(chunkRoots.Keys);
        foreach (int idx in alive)
        {
            if (want.Contains(idx)) continue;
            GameObject root;
            if (chunkRoots.TryGetValue(idx, out root) && root != null)
                Destroy(root);
            chunkRoots.Remove(idx);
        }

        foreach (int idx in want)
        {
            if (chunkRoots.ContainsKey(idx)) continue;
            ChunkData data = GetOrCreateData(idx);
            chunkRoots.Add(idx, BuildChunkObjects(data));
        }
    }

    private GameObject BuildChunkObjects(ChunkData data)
    {
        GameObject root = new GameObject("Generated_Chunk_" + data.index);
        root.transform.SetParent(transform, false);
        LineRenderer line = root.AddComponent<LineRenderer>();
        line.useWorldSpace = false;
        line.loop = false;
        line.positionCount = data.points.Length;
        line.startWidth = lineWidth * verticalScale;
        line.endWidth = lineWidth * verticalScale;
        line.startColor = terrainColor;
        line.endColor = terrainColor;
        // Esquinas/redondeos para que el borde se lea nítido, no dentado.
        line.numCornerVertices = 4;
        line.numCapVertices = 2;
        line.sortingOrder = 2;
        if (terrainMaterial != null)
            line.sharedMaterial = terrainMaterial;
        else
        {
            Shader shader = Shader.Find("Universal Render Pipeline/2D/Sprite-Unlit-Default");
            if (shader == null) shader = Shader.Find("Sprites/Default");
            if (shader != null) line.material = new Material(shader);
        }
        Vector3[] positions = new Vector3[data.points.Length];
        for (int i = 0; i < data.points.Length; i++)
            positions[i] = new Vector3(data.points[i].x, data.points[i].y, 0f);
        line.SetPositions(positions);

        // Material compartido por la silueta y las líneas de las cuevas:
        // sin él, una LineRenderer nueva se pinta de magenta en URP.
        Material edgeMaterial = line.sharedMaterial;

        // Colisionadores: roca y plataformas.
        List<int> cuts = new List<int>();
        cuts.Add(0);
        List<PadData> sorted = new List<PadData>(data.pads);
        sorted.Sort((a, b) => a.x0.CompareTo(b.x0));

        int cursor = 0;
        int terrainId = 0;
        foreach (PadData pad in sorted)
        {
            int start = IndexOfX(data, pad.x0);
            int end = IndexOfX(data, pad.x1);
            if (start > cursor)
                CreateEdgeCollider(root, "Generated_Rock_" + data.index + "_" + terrainId++, data.points, cursor, start, null);
            CreateEdgeCollider(root, "Generated_Pad_" + data.index + "_" + terrainId++, data.points, start, end, pad);
            cursor = end;
        }
        if (cursor < data.points.Length - 1)
            CreateEdgeCollider(root, "Generated_Rock_" + data.index + "_" + terrainId, data.points, cursor, data.points.Length - 1, null);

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
            label.color = terrainColor;
            label.textWrappingMode = TextWrappingModes.NoWrap;
            label.rectTransform.sizeDelta = new Vector2(3f * verticalScale, 1f * verticalScale);
            MeshRenderer mesh = labelObject.GetComponent<MeshRenderer>();
            if (mesh != null) mesh.sortingOrder = 5;
        }

        // Suelo lunar del trozo.
        BakeChunk(data, root);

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

        // La silueta la define la textura (borde subpíxel) que sigue
        // exactamente la misma altura que la hitbox física: sin dientes.
        line.enabled = false;

        return root;
    }

    private int IndexOfX(ChunkData data, float x)
    {
        return Mathf.Clamp(Mathf.RoundToInt((x - data.xMin) / data.dx), 0, data.points.Length - 1);
    }

    private void CreateEdgeCollider(GameObject root, string objectName, Vector2[] points, int start, int end, PadData? pad)
    {
        int count = end - start + 1;
        if (count < 2) return;

        GameObject segment = new GameObject("Generated_" + objectName);
        segment.transform.SetParent(root.transform, false);
        EdgeCollider2D edge = segment.AddComponent<EdgeCollider2D>();
        Vector2[] path = new Vector2[count];
        Array.Copy(points, start, path, 0, count);
        edge.points = path;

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

            LineRenderer mainLine = root.GetComponent<LineRenderer>();
            if (mainLine != null)
            {
                padLine.sharedMaterial = mainLine.sharedMaterial;
                padLine.sortingOrder = mainLine.sortingOrder + 1;
            }
            // Un poco más gruesa y nítida para que la base se lea bien.
            padLine.numCornerVertices = 2;
            padLine.numCapVertices = 2;
            padLine.startWidth = lineWidth * verticalScale * 1.4f;
            padLine.endWidth = lineWidth * verticalScale * 1.4f;
            padLine.startColor = terrainColor;
            padLine.endColor = terrainColor;
        }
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

    public float GetHeightAt(float worldX)
    {
        if (chunkCache.Count == 0)
            return transform.position.y;

        float localX = transform.InverseTransformPoint(new Vector3(worldX, transform.position.y, transform.position.z)).x;
        float h = HeightAt(localX);
        return transform.TransformPoint(new Vector3(localX, h, 0f)).y;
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

    private void BakeChunk(ChunkData data, GameObject root)
    {
        if (!drawLunarSurface) return;

        float xMin = data.xMin;
        float xMax = data.xMax;
        float chunkW = Mathf.Max(0.001f, xMax - xMin);

        float highest = float.MinValue;
        float lowest = float.MaxValue;
        for (int i = 0; i < data.points.Length; i++)
        {
            if (data.points[i].y > highest) highest = data.points[i].y;
            if (data.points[i].y < lowest) lowest = data.points[i].y;
        }

        float yTop = highest + 0.5f * verticalScale;
        float yBottom = lowest - Mathf.Max(1f, regolithFillDepth) * verticalScale;
        float yRange = Mathf.Max(0.001f, yTop - yBottom);

        // Resolución alta para que no se vea pixelado al acercar la
        // cámara: ~32 px por unidad de mundo (≈1920 px por trozo de 60u).
        // Con mipmaps + trilinear el minificado a lo lejos tampoco
        // dentellea ni parpadea.
        const float targetPixelsPerUnit = 32f;
        int width = Mathf.Clamp(Mathf.RoundToInt(chunkW * targetPixelsPerUnit), 1024, 2048);
        int height = Mathf.Clamp(Mathf.RoundToInt(width * yRange / chunkW), 128, 1024);
        float pixelsPerUnit = width / chunkW;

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

        Color[] pixels = new Color[width * height];
        float[] columns = new float[width];
        for (int ix = 0; ix < width; ix++)
            columns[ix] = HeightAt(Mathf.Lerp(xMin, xMax, (ix + 0.5f) / width));

        // Cráteres lunares (solo visuales): FUNCIÓN PURA DE X MUNDIAL.
        // Se generan por celdas globales de 4u (no por trozo) para que
        // dos trozos vecinos calculen exactamente los mismos cráteres
        // en la frontera: con listas por trozo, un cráter quedaba
        // cortado en el borde y se veía un corte vertical. Las
        // plataformas guardan 8u al borde y el radio máximo es 2.1u,
        // así que el filtro de plataformas decide igual a ambos lados.
        float dxWorld = chunkW / width;
        const float craterCell = 4f;
        const float craterMargin = 2.5f;
        List<float> craterCX = new List<float>();
        List<float> craterR = new List<float>();
        List<float> craterK = new List<float>();

        void TryAddCrater(float cx, float r, float k)
        {
            // Fuera de las plataformas (con 1u de margen para el labio).
            foreach (PadData pad in data.pads)
            {
                if (cx + r > pad.x0 - 1f && cx - r < pad.x1 + 1f) return;
            }
            // Y un margen corto alrededor del origen, donde aterriza la
            // nave al empezar. Antes eran 9u: un anillo enorme sin
            // cráteres que hacía artificial todo el inicio. El trozo -1
            // no lleva la base en `data.pads`, así que esta regla es la
            // que protege su mitad del área de salida.
            if (data.xMin <= 0f && data.xMax >= 0f && Mathf.Abs(cx) < 3f + r)
                return;
            craterCX.Add(cx);
            craterR.Add(r);
            craterK.Add(k);
        }

        int cellMin = Mathf.FloorToInt((xMin - craterMargin) / craterCell);
        int cellMax = Mathf.FloorToInt((xMax + craterMargin) / craterCell);
        for (int cell = cellMin; cell <= cellMax; cell++)
        {
            float cellX = cell * craterCell;
            // Grandes y medianos: ~1 cada 4 celdas.
            uint hb = Hash((uint)cell, 0xC0FFEEu, (uint)generationSeed);
            if (hb % 4u == 0u)
            {
                float f1 = ((hb >> 8) & 0xFFFFu) / 65535f;
                float f2 = ((hb >> 24) & 0xFFu) / 255f;
                TryAddCrater(
                    cellX + 0.5f + f1 * 3f,
                    0.5f + f2 * f2 * 1.6f,
                    1f);
            }
            // Pequeños: 0-2 por celda, como la Luna real.
            uint hs = Hash((uint)cell, 0x5EEDu, (uint)generationSeed);
            int smallCount = (int)(hs % 3u);
            for (int s = 0; s < smallCount; s++)
            {
                uint hh = Hash((uint)(cell * 31 + s * 101), 0xBEEFu, (uint)generationSeed);
                float f1 = (hh & 0xFFFFu) / 65535f;
                float f2 = ((hh >> 16) & 0xFFFFu) / 65535f;
                TryAddCrater(
                    cellX + f1 * craterCell,
                    0.15f + f2 * f2 * 0.45f,
                    0.55f);
            }
        }

        // Luz por columna: cuenco oscuro + labio claro (luz desde la
        // izquierda) y sombreado por pendiente. Se atenúa con la
        // profundidad dentro del píxel.
        float[] craterLight = new float[width];
        float[] slopeLight = new float[width];
        for (int ix = 0; ix < width; ix++)
        {
            float wx = Mathf.Lerp(xMin, xMax, (ix + 0.5f) / width);
            float cl = 1f;
            for (int c = 0; c < craterCX.Count; c++)
            {
                float dxn = (wx - craterCX[c]) / craterR[c];
                float adx = Mathf.Abs(dxn);
                float k = craterK[c];
                if (adx < 1f)
                    cl -= (1f - adx * adx) * 0.16f * k;
                if (adx > 0.55f && adx < 1.45f)
                {
                    float rimD = (adx - 1f) * 3f;
                    cl += Mathf.Exp(-rimD * rimD) * 0.10f * k * (dxn < 0f ? 1f : 0.55f);
                }
            }
            craterLight[ix] = cl;

            float sl = 0f;
            if (ix > 0 && ix < width - 1)
            {
                float slope = (columns[ix + 1] - columns[ix - 1]) / (2f * dxWorld);
                sl = Mathf.Clamp(slope * 0.05f, -0.06f, 0.06f);
            }
            slopeLight[ix] = sl;
        }

        // Semilla GLOBAL para el ruido de color: sin el índice del trozo,
        // así dos trozos vecinos calculan lo mismo en la costura y no se
        // ve un salto de tono entre texturas.
        int colorSeed = generationSeed ^ 0x2545F491;
        // Regolito lunar sin estructura de rejilla: ruido de gradiente
        // (Perlin) clásico, con cada octava rotada y desplazada un ángulo
        // irracional distinto. Así ninguna caja de celda se alinea con los
        // ejes ni con las demás octavas y no aparecen cuadrados.
        // Escalas: maria (~6u), relieve medio (~1.5u), fino (~0.4u) y
        // micro (~0.12u). El borde lleva antialiasing de ~2 px.
        float rowH = (yTop - yBottom) / (height - 1);
        const float edgeSmoothPx = 1.75f;

        float seedFx = (colorSeed & 0xFFFF) * 0.001953125f;
        float seedFy = ((colorSeed >> 16) & 0xFFFF) * 0.001953125f;
        // Rotaciones irracionales:0.618…*π, 1.0·π, 1.618…*π, 2.414…*π.
        const float rotA = 1.941611f;
        const float rotB = 3.141593f;
        const float rotC = 5.083204f;
        const float rotD = 7.583760f;
        const float invA = 1f / 6f;
        const float invB = 1f / 1.5f;
        const float invC = 1f / 0.4f;
        const float invD = 1f / 0.12f;
        float cosA = Mathf.Cos(rotA), sinA = Mathf.Sin(rotA);
        float cosB = Mathf.Cos(rotB), sinB = Mathf.Sin(rotB);
        float cosC = Mathf.Cos(rotC), sinC = Mathf.Sin(rotC);
        float cosD = Mathf.Cos(rotD), sinD = Mathf.Sin(rotD);

        for (int ix = 0; ix < width; ix++)
        {
            float surfaceY = columns[ix];
            float surfF = (surfaceY - yBottom) / rowH;
            float wx = Mathf.Lerp(xMin, xMax, (ix + 0.5f) / width);

            for (int iy = 0; iy < height; iy++)
            {
                // Distancia en px por debajo de la superficie.
                float d = surfF - iy;
                if (d <= 0f)
                {
                    pixels[iy * width + ix] = new Color(0, 0, 0, 0);
                    continue;
                }

                // Alpha con borde suave de ~2 px.
                float a = Mathf.Clamp01(d / edgeSmoothPx);
                a = a * a * (3f - 2f * a);

                float wy = yBottom + iy * rowH;
                float depthBelow = surfaceY - wy;

                // Profundidad 0 (superficie) → 1 (fondo): normalizada
                // por la profundidad de relleno CONSTANTE, no por el
                // rango del trozo. Con rango por trozo, la misma
                // profundidad mundial sombreaba distinto a cada lado
                // de la frontera y se veía un corte vertical.
                float depthT = Mathf.Clamp01(depthBelow / Mathf.Max(0.001f, regolithFillDepth * verticalScale));
                float shade = 1f - depthT * 0.12f;

                // La luz de superficie/cráter manda arriba y se funde.
                float surfaceWeight = Mathf.Exp(-Mathf.Max(0f, depthBelow) / 1.2f);
                float surfLight = 1f + (craterLight[ix] - 1f) * surfaceWeight + slopeLight[ix] * surfaceWeight;

                // Ruido de gradiente rotado por octava: coordenadas de
                // mundo → escala → rotación irracional → desplazamiento
                // de semilla. Nada de rejilla alineada, nada de cuadrados.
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
                float fine = Perlin2D(cx, cy, colorSeed ^ 0x3c6ef372);
                float micro = Perlin2D(dx, dy, colorSeed ^ 0x165667b1);

                float mottle = (maria - 0.5f) * 0.15f
                             + (mid - 0.5f) * 0.085f
                             + (fine - 0.5f) * 0.05f
                             + (micro - 0.5f) * 0.03f;

                // Capa superior iluminada por el sol: brillo fino que se
                // apaga en ~0.25u de profundidad.
                float topLight = Mathf.Exp(-Mathf.Max(0f, depthBelow) / 0.25f) * 0.05f;

                float lum = Mathf.Clamp(shade * surfLight + mottle + topLight, 0.42f, 1.28f);

                Color color = regolithSurfaceColor;
                // Las maria, un poco más frías (gris azulado, como la Luna).
                float mariaT = maria - 0.5f;
                color.r = Mathf.Clamp01(color.r * lum - mariaT * 0.02f + (mid - 0.5f) * 0.015f);
                color.g = Mathf.Clamp01(color.g * lum - mariaT * 0.008f);
                color.b = Mathf.Clamp01(color.b * lum + mariaT * 0.02f);
                color.a = a;
                pixels[iy * width + ix] = color;
            }
        }


        Texture2D tex = new Texture2D(width, height, TextureFormat.RGBA32, true);
        tex.name = "Generated_LunarSurfaceTexture_" + data.index;
        // Trilinear + mipmaps + anisotrópico alto: ni pixelado de cerca
        // (alta resolución) ni aliasing/dentado de lejos (minificado).
        tex.filterMode = FilterMode.Trilinear;
        tex.wrapMode = TextureWrapMode.Clamp;
        tex.anisoLevel = 8;
        tex.SetPixels(pixels);
        tex.Apply(true, false);

        Sprite sprite = Sprite.Create(tex, new Rect(0f, 0f, width, height), new Vector2(0.5f, 0.5f), pixelsPerUnit, 0, SpriteMeshType.FullRect);
        sprite.name = "Generated_LunarSurfaceSprite_" + data.index;
        generatedChunkTextures.Add(tex);
        generatedChunkSprites.Add(sprite);

        GameObject surface = new GameObject("Generated_LunarSurface_Chunk_" + data.index);
        surface.transform.SetParent(root.transform, false);
        surface.transform.localPosition = new Vector3((xMin + xMax) * 0.5f, (yTop + yBottom) * 0.5f, 0.35f);
        SpriteRenderer renderer = surface.AddComponent<SpriteRenderer>();
        renderer.sprite = sprite;
        renderer.sortingOrder = surfaceSortingOrder;
        renderer.sharedMaterial = generatedSurfaceMaterial;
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
        for (int i = 0; i < generatedChunkSprites.Count; i++)
        {
            if (generatedChunkSprites[i] == null) continue;
            if (Application.isPlaying) Destroy(generatedChunkSprites[i]);
            else DestroyImmediate(generatedChunkSprites[i]);
        }
        generatedChunkSprites.Clear();
        for (int i = 0; i < generatedChunkTextures.Count; i++)
        {
            if (generatedChunkTextures[i] == null) continue;
            if (Application.isPlaying) Destroy(generatedChunkTextures[i]);
            else DestroyImmediate(generatedChunkTextures[i]);
        }
        generatedChunkTextures.Clear();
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
    }

    private void OnDestroy()
    {
        if (!Application.isPlaying)
            return;

        DestroySurfaceResources();
    }
}
