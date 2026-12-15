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
	[SerializeField] private float anchorSpacing = 1.12f;
	[Tooltip("Frecuencia del detalle de Perlin en x.")]
	[SerializeField] private float detailFrequency = 0.255f;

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
    [SerializeField] private bool randomizeEachRun = false;
    [SerializeField] private bool disableOldTerrain = true;

    [Header("Suelo lunar")]
    [SerializeField] private bool drawLunarSurface = true;
    [SerializeField] private Color regolithSurfaceColor = new Color(0.82f, 0.80f, 0.74f, 1f);
    [SerializeField] private Color regolithMidColor = new Color(0.74f, 0.72f, 0.66f, 1f);
    [SerializeField] private Color regolithDeepColor = new Color(0.58f, 0.56f, 0.50f, 1f);
    [SerializeField] private float regolithFillDepth = 7f;
    [SerializeField] private float cratersPerUnit = 0.12f;
    [SerializeField] private float pebblesPerUnit = 2.5f;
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
        if (randomizeEachRun)
            return UnityEngine.Random.Range(1, 999999999);

        return randomSeed != 0 ? randomSeed : DefaultMapSeed;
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

        float y = Mathf.Lerp(
            AnchorHeight(left),
            AnchorHeight(left + 1),
            t
        );

        float detail = Mathf.PerlinNoise(
            noiseOffA + x * detailFrequency,
            0f
        );

        y += (detail - 0.5f) * 2f * detailAmount * verticalScale;

        return y;
    }

    /**
     * Altura de la ancla `index`: determinista (mismo índice, misma
     * altura) para que los trozos coincidan aunque se generen en
     * momentos distintos.
     */
    private float AnchorHeight(int index)
    {
        uint h = Hash((uint)index, 0x9E3779B9u, (uint)generationSeed);
        float t = (h & 0xFFFFFFu) / 16777215f;

        return averageHeight * verticalScale +
            (t * 2f - 1f) * heightVariation * verticalScale;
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
            float multT = Mathf.InverseLerp(minimumMultiplier, maximumMultiplier + distanceBonusMultiplier, mult);
            float padWidth = Mathf.Lerp(2.6f, 0.6f, multT);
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

        // Zona de salida amable en el origen: valle llano y despejado
        // para que la nave no aparezca dentro de una montaña.
        if (data.xMin <= 0f && data.xMax >= 0f)
        {
            float spawnY = averageHeight * verticalScale;
            for (int i = 0; i < n; i++)
            {
                float ax = Mathf.Abs(points[i].x);
                if (ax > 18f) continue;
                float f = 1f - Mathf.SmoothStep(8f, 18f, ax);
                // Aplana por completo el centro y suaviza la transición.
                float target = spawnY;
                points[i].y = Mathf.Lerp(points[i].y, target, Mathf.Max(0.55f, f));
            }

            // Base de aterrizaje garantizada en el origen (si no hay ya).
            bool hasSpawnPad = false;
            foreach (PadData p in data.pads)
            {
                if (Mathf.Abs((p.x0 + p.x1) * 0.5f) < 7f) { hasSpawnPad = true; break; }
            }
            if (!hasSpawnPad)
            {
                // Base segura de salida: multiplicador 1 = la más grande.
                float padW = 2.6f;
                int padSegments = Mathf.Max(2, Mathf.CeilToInt(padW / data.dx));
                int centerIndex = Mathf.Clamp(Mathf.RoundToInt((0f - data.xMin) / data.dx), padSegments, n - padSegments - 1);
                int start = centerIndex - padSegments / 2;
                int end = start + padSegments;
                for (int j = start; j <= end; j++)
                    points[j].y = spawnY;
                int blend = Mathf.Max(4, padSegments);
                for (int k = 1; k <= blend; k++)
                {
                    float f = 1f - (float)k / (blend + 1f);
                    float smooth = f * f * (3f - 2f * f);
                    int li = start - k, ri = end + k;
                    if (li >= 0) points[li].y = Mathf.Lerp(points[li].y, spawnY, smooth);
                    if (ri < n) points[ri].y = Mathf.Lerp(points[ri].y, spawnY, smooth);
                }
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
        caveTex.Apply();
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

        int width = 512;
        int height = Mathf.Clamp(Mathf.RoundToInt(width * yRange / chunkW), 64, 512);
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

        Color32[] pixels = new Color32[width * height];
        float[] columns = new float[width];
        for (int ix = 0; ix < width; ix++)
            columns[ix] = HeightAt(Mathf.Lerp(xMin, xMax, (ix + 0.5f) / width));

        // Relleno opaco liso y uniforme (aspecto limpio).
        float band = 0.6f * verticalScale;
        float fill = Mathf.Max(band + 0.1f, regolithFillDepth * verticalScale);
        float rowH = (yTop - yBottom) / (height - 1);
        for (int ix = 0; ix < width; ix++)
        {
            float surfaceY = columns[ix];
            int topRow = Mathf.Clamp(Mathf.RoundToInt((surfaceY - yBottom) / rowH), 0, height - 1);
            for (int iy = 0; iy <= topRow; iy++)
            {
                float depth = surfaceY - (yBottom + iy * rowH);
                Color color;
                if (depth <= band)
                    color = Color.Lerp(regolithSurfaceColor, regolithMidColor, Mathf.Clamp01(depth / band) * 0.35f);
                else
                    color = Color.Lerp(regolithMidColor, regolithDeepColor, Mathf.InverseLerp(band, fill, depth));
                // Grano mínimo solo para evitar bandas planas.
                float grain = ((Hash((uint)ix, (uint)iy, (uint)generationSeed) & 0xFF) / 255f - 0.5f) * 0.008f;
                color *= 1f + grain;
                color.a = 1f;
                pixels[iy * width + ix] = color;
            }
        }

        // Corteza superior: apenas más clara que el regolito. Antes era
        // casi blanca (0,75 hacia blanco) y se leía como una franja
        // blanca pegada a la silueta; ahora el borde sigue la curva sin
        // banda y el corte contra el cielo es suave.
        Color crust = Color.Lerp(regolithSurfaceColor, Color.white, 0.10f);
        Color crustEdge = Color.Lerp(regolithSurfaceColor, Color.white, 0.18f);
        for (int ix = 0; ix < width; ix++)
        {
            float surfF = (columns[ix] - yBottom) / rowH;
            int surfRow = Mathf.Clamp(Mathf.FloorToInt(surfF), 0, height - 1);
            float frac = Mathf.Clamp01(surfF - surfRow);
            // El píxel del borde se mezcla con el cielo según la fracción real,
            // eliminando el escalón y siguiendo la curva física.
            Color edge = crustEdge;
            edge.a = Mathf.Lerp(0.35f, 1f, frac);
            pixels[surfRow * width + ix] = edge;
            if (surfRow - 1 >= 0) Blend(pixels, ix, surfRow - 1, width, height, crust, 0.55f);
            if (surfRow - 2 >= 0) Blend(pixels, ix, surfRow - 2, width, height, crust, 0.35f);
            if (surfRow - 3 >= 0) Blend(pixels, ix, surfRow - 3, width, height, crust, 0.20f);
            if (surfRow - 4 >= 0) Blend(pixels, ix, surfRow - 4, width, height, crust, 0.10f);
        }

        // Sombreado por pendiente muy suave (volumen sutil, uniforme).
        for (int ix = 1; ix < width - 1; ix++)
        {
            float slope = columns[ix + 1] - columns[ix - 1];
            float shade = Mathf.Clamp(-slope * 0.8f, -0.08f, 0.08f);
            if (Mathf.Abs(shade) < 0.015f) continue;
            int topRow = Mathf.Clamp(Mathf.RoundToInt((columns[ix] - yBottom) / rowH), 0, height - 1);
            int limit = Mathf.Max(0, topRow - 8);
            float f = 1f + shade;
            for (int iy = topRow; iy >= limit; iy--)
            {
                int idx = iy * width + ix;
                Color32 p = pixels[idx];
                if (p.a == 0) continue;
                pixels[idx] = new Color32(
                    (byte)Mathf.Clamp(p.r * f, 0, 255),
                    (byte)Mathf.Clamp(p.g * f, 0, 255),
                    (byte)Mathf.Clamp(p.b * f, 0, 255),
                    255);
            }
        }

        // Muy pocas manchas suaves para que no sea plano del todo, pero uniforme.
        int blotches = Mathf.Max(1, Mathf.RoundToInt(chunkW * cratersPerUnit));
        for (int b = 0; b < blotches; b++)
        {
            float cx = RandomRange(xMin, xMax);
            float rx = RandomRange(0.8f, 2.2f) * verticalScale;
            float ry = RandomRange(0.4f, 1.0f) * verticalScale;
            float cy = HeightAt(Mathf.Clamp(cx, xMin, xMax)) - ry * RandomRange(0.5f, 1.4f);
            bool light = random.NextDouble() > 0.5f;
            Color cc = light ? Color.Lerp(regolithSurfaceColor, Color.white, 0.12f) : Color.Lerp(regolithMidColor, regolithDeepColor, 0.12f);
            SoftEllipse(pixels, width, height, xMin, xMax, yTop, yBottom, columns, cx, cy, rx, ry, cc, 0.06f);
        }

        // Apenas unas motas pequeñas (suelo liso, no rocoso).
        float rowsPerUnit = (height - 1) / (yTop - yBottom);
        int specks = Mathf.Clamp(Mathf.RoundToInt(chunkW * pebblesPerUnit), 4, 60);
        for (int i = 0; i < specks; i++)
        {
            int ix = random.Next(1, width - 1);
            int surfRow = Mathf.Clamp(Mathf.RoundToInt((columns[ix] - yBottom) / rowH), 0, height - 1);
            int depthRows = Mathf.Max(1, Mathf.RoundToInt(RandomRange(0.03f, 0.8f) * verticalScale * rowsPerUnit));
            int iy = Mathf.Clamp(surfRow - random.Next(1, depthRows + 1), 0, height - 1);
            bool light = random.NextDouble() > 0.5f;
            Color cc = light ? Color.Lerp(regolithSurfaceColor, Color.white, 0.25f) : Color.Lerp(regolithMidColor, regolithDeepColor, 0.25f);
            Dot(pixels, width, height, ix, iy, 1, cc, RandomRange(0.15f, 0.3f));
        }

        // Compactado bajo las pads.
        Color padColor = Color.Lerp(regolithSurfaceColor, Color.white, 0.12f);
        foreach (PadData pad in data.pads)
        {
            if (pad.x1 < xMin || pad.x0 > xMax) continue;
            int sx = Mathf.Clamp(Mathf.RoundToInt((Mathf.Max(pad.x0, xMin) - xMin) / chunkW * (width - 1)), 0, width - 1);
            int ex = Mathf.Clamp(Mathf.RoundToInt((Mathf.Min(pad.x1, xMax) - xMin) / chunkW * (width - 1)), 0, width - 1);
            int bandRows = Mathf.Max(1, Mathf.RoundToInt(0.25f * verticalScale * rowsPerUnit));
            for (int ix = sx; ix <= ex; ix++)
            {
                int surfRow = Mathf.Clamp(Mathf.RoundToInt((columns[ix] - yBottom) / rowH), 0, height - 1);
                for (int iy = surfRow; iy > surfRow - bandRows && iy >= 0; iy--)
                    Blend(pixels, ix, iy, width, height, padColor, 0.22f);
            }
        }

        Texture2D tex = new Texture2D(width, height, TextureFormat.RGBA32, false);
        tex.name = "Generated_LunarSurfaceTexture_" + data.index;
        // Bilinear para que el borde siga la silueta suave (sin dientes).
        // La corteza superior sólida evita que se vea borroso.
        tex.filterMode = FilterMode.Bilinear;
        tex.wrapMode = TextureWrapMode.Clamp;
        tex.anisoLevel = 2;
        tex.SetPixels32(pixels);
        tex.Apply(false, false);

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

    private void Blend(Color32[] pixels, int ix, int iy, int width, int height, Color color, float alpha)
    {
        if (ix < 0 || ix >= width || iy < 0 || iy >= height) return;
        int index = iy * width + ix;
        Color32 dst = pixels[index];
        if (dst.a == 0) return;
        alpha = Mathf.Clamp01(alpha);
        pixels[index] = new Color32(
            (byte)Mathf.RoundToInt(Mathf.Lerp(dst.r, color.r * 255f, alpha)),
            (byte)Mathf.RoundToInt(Mathf.Lerp(dst.g, color.g * 255f, alpha)),
            (byte)Mathf.RoundToInt(Mathf.Lerp(dst.b, color.b * 255f, alpha)),
            255);
    }

    private void SoftEllipse(Color32[] pixels, int width, int height, float xMin, float xMax, float yTop, float yBottom, float[] columns, float cx, float cy, float rx, float ry, Color color, float alpha)
    {
        if (rx <= 0f || ry <= 0f || alpha <= 0f) return;
        int minX = Mathf.Clamp(Mathf.RoundToInt((cx - rx - xMin) / (xMax - xMin) * (width - 1)), 0, width - 1);
        int maxX = Mathf.Clamp(Mathf.RoundToInt((cx + rx - xMin) / (xMax - xMin) * (width - 1)), 0, width - 1);
        int minY = Mathf.Clamp(Mathf.RoundToInt((cy - ry - yBottom) / (yTop - yBottom) * (height - 1)), 0, height - 1);
        int maxY = Mathf.Clamp(Mathf.RoundToInt((cy + ry - yBottom) / (yTop - yBottom) * (height - 1)), 0, height - 1);
        for (int ix = minX; ix <= maxX; ix++)
        {
            float surfY = columns[ix];
            for (int iy = minY; iy <= maxY; iy++)
            {
                float x = xMin + ix / (float)(width - 1) * (xMax - xMin);
                float y = yBottom + iy / (float)(height - 1) * (yTop - yBottom);
                if (y > surfY) continue;
                float dx = (x - cx) / rx;
                float dy = (y - cy) / ry;
                float d2 = dx * dx + dy * dy;
                if (d2 > 1f) continue;
                Blend(pixels, ix, iy, width, height, color, alpha * (1f - d2));
            }
        }
    }

    private void Crater(Color32[] pixels, int width, int height, float xMin, float xMax, float yTop, float yBottom, float[] columns, float cx, float cy, float rx, float ry)
    {
        if (rx <= 0f || ry <= 0f) return;
        int minX = Mathf.Clamp(Mathf.RoundToInt((cx - rx - xMin) / (xMax - xMin) * (width - 1)), 0, width - 1);
        int maxX = Mathf.Clamp(Mathf.RoundToInt((cx + rx - xMin) / (xMax - xMin) * (width - 1)), 0, width - 1);
        int minY = Mathf.Clamp(Mathf.RoundToInt((cy - ry - yBottom) / (yTop - yBottom) * (height - 1)), 0, height - 1);
        int maxY = Mathf.Clamp(Mathf.RoundToInt((cy + ry - yBottom) / (yTop - yBottom) * (height - 1)), 0, height - 1);
        Color interior = Color.Lerp(regolithDeepColor, Color.black, 0.45f);
        Color rim = Color.Lerp(regolithSurfaceColor, Color.white, 0.28f);
        for (int ix = minX; ix <= maxX; ix++)
        {
            float surfY = columns[ix];
            for (int iy = minY; iy <= maxY; iy++)
            {
                float x = xMin + ix / (float)(width - 1) * (xMax - xMin);
                float y = yBottom + iy / (float)(height - 1) * (yTop - yBottom);
                if (y > surfY - 0.002f) continue;
                float dx = (x - cx) / rx;
                float dy = (y - cy) / ry;
                float d = Mathf.Sqrt(dx * dx + dy * dy);
                if (d > 1f) continue;
                if (d > 0.78f)
                    Blend(pixels, ix, iy, width, height, rim, (1f - Mathf.InverseLerp(0.78f, 1f, d)) * 0.6f);
                else
                    Blend(pixels, ix, iy, width, height, interior, Mathf.Lerp(0.6f, 0.22f, d / 0.78f));
            }
        }
    }

    private void Dot(Color32[] pixels, int width, int height, int cx, int cy, int radius, Color color, float alpha)
    {
        int minX = Mathf.Max(0, cx - radius);
        int maxX = Mathf.Min(width - 1, cx + radius);
        int minY = Mathf.Max(0, cy - radius);
        int maxY = Mathf.Min(height - 1, cy + radius);
        for (int ix = minX; ix <= maxX; ix++)
            for (int iy = minY; iy <= maxY; iy++)
            {
                int dx = ix - cx;
                int dy = iy - cy;
                if (dx * dx + dy * dy > radius * radius) continue;
                Blend(pixels, ix, iy, width, height, color, alpha);
            }
    }

    private static uint Hash(uint x, uint y, uint seed)
    {
        uint h = x * 374761393u + y * 668265263u + seed * 2246822519u;
        h = (h ^ (h >> 13)) * 1274126177u;
        return h ^ (h >> 16);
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
