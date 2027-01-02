using System.Collections;
using UnityEngine;
using UnityEngine.Rendering.Universal;

/**
 * Efectos de la nave:
 *  - Llama del motor con encendido progresivo, parpadeo y chispas.
 *  - Regolito lunar que se levanta del suelo al acercarse a aterrizar
 *    y estalla en una nube al tomar contacto.
 *
 * Todo se crea en runtime para no editar la escena. El humo y el fuego
 * son SpriteRenderers con texturas generadas por código (no se usan
 * ParticleSystems): así se pintan con el mismo pipeline 2D del resto
 * del juego y no hay sorpresas de shaders en el build WebGL.
 */
public class LanderEffects : MonoBehaviour
{
    [Header("Motor")]
    [SerializeField] private float flameLength = 0.34f;
    [SerializeField] private float flameWidth = 0.17f;
    [SerializeField] private float ignitionTime = 0.16f;
    [SerializeField] private float extinguishTime = 0.12f;

    [Header("Regolito")]
    [Tooltip("Altura a la que empieza a levantarse polvo.")]
    [SerializeField] private float dustStartAltitude = 2.6f;
    [Tooltip("Altura a la que el polvo está a plena intensidad.")]
    [SerializeField] private float dustFullAltitude = 0.35f;
    // El pool se mantiene en 110 porque la explosión necesita
    // spawnear al instante 30 puffs de fuego + 26 de impacto (con 64
    // el pool se agotaba a mitad y la explosión salía recortada).
    // El coste al acercarse al suelo se contiene con la tasa de
    // emisión (32/s) y el tope por frame en UpdateDust.
    [SerializeField] private float dustRate = 32f;
    [SerializeField] private int maxDust = 110;
    [SerializeField] private Color dustColor =
        new Color(0.83f, 0.8f, 0.72f, 0.55f);

    private const int MaxSparks = 28;
    private const int MaxDebris = 14;
    // El polvo baja del orden de la nave: así el suelo lo tapa al
    // nacer y el casco queda por delante de la nube (z más cercana).
    private const int SortingDust = 0;
    private const int SortingFlame = 3;
    private const int SortingSparks = 4;
    private const int SortingDebris = 5;
    private const int SortingShockwave = 6;

    private LanderController lander;
    private TerrainGenerator terrain;
    private SpriteRenderer hull;

    private Transform fxRoot;
    private Material fxMaterial;
    private bool ownsMaterial;
    private Sprite softSprite;
    private Sprite flameSprite;

    private SpriteRenderer flameGlow;
    private SpriteRenderer flameOuter;
    private SpriteRenderer flameCore;
    private SpriteRenderer flameFlash;
    private Light2D flameLight;

    private float ignition;
    private float ignitionPulse;
    private float flickerSeed;
    private float nozzleOffset = 0.2f;

    private FX[] dust;
    private FX[] sparks;
    private FX[] debris;
    private float dustAccumulator;
    private float sparkAccumulator;
    // Cursor round-robin por pool: sin él, cada spawn escaneaba el
    // pool desde el principio (y reutilizaba siempre las mismas
    // ranuras, con lo que el barrido era más largo justo cuando el
    // pool estaba lleno, al tocar suelo).
    private int dustCursor;
    private int sparkCursor;
    private int debrisCursor;
    private bool landed;
    private bool initialized;

    // Animación de explosión: fogonazo + onda de choque que crece y
    // se desvanece. Se actualiza a mano en Update (sin corutinas).
    private SpriteRenderer explosionFlash;
    private SpriteRenderer shockwave;
    private Sprite chunkSprite;
    private Sprite shockwaveSprite;
    private float explosionFlashTime;
    private float shockwaveTime;
    private Vector2 explosionCenter;
    private const float ExplosionFlashDuration = 0.3f;
    private const float ShockwaveDuration = 0.5f;

    /**
     * Partícula ligera: un SpriteRenderer reutilizado del pool. Se
     * actualiza a mano (posición, tamaño, color) para no crear basura
     * por frame ni depender de un ParticleSystem.
     */
    private sealed class FX
    {
        public SpriteRenderer view;
        public Vector2 position;
        public Vector2 velocity;
        public float life;
        public float lifetime;
        public float startSize;
        public float growth;
        public float drag;
        public float gravity;
        public float rotation;
        public float spin; // grados/segundo (escombros que giran)
        public Color color;
        public bool active;
    }

    private void Awake()
    {
        lander = GetComponent<LanderController>();
        hull = GetComponent<SpriteRenderer>();
        terrain = FindAnyObjectByType<TerrainGenerator>();
        flickerSeed = Random.Range(0f, 100f);
    }

    private void Start()
    {
        if (hull != null && hull.sprite != null)
        {
            nozzleOffset =
                hull.sprite.bounds.extents.y *
                Mathf.Abs(transform.lossyScale.y) - 0.01f;
        }

        fxRoot = new GameObject("Generated_LanderFX").transform;

        BuildSprites();
        BuildFlame();
        BuildPools();
        StartCoroutine(BuildPoolViewsRoutine());

        initialized = true;
    }

    private void Update()
    {
        if (!initialized || lander == null)
            return;

        // En pausa (timeScale 0) deltaTime es 0: la llama se queda
        // congelada, que es justo lo que se espera del menú.
        float dt = Time.deltaTime;

        if (dt <= 0f)
            return;

        UpdateFlame(dt);
        UpdateDust(dt);
        UpdatePool(dust, dt);
        UpdatePool(sparks, dt);
        UpdatePool(debris, dt);
        UpdateExplosion(dt);
    }

    /* ─────────────────────────── Motor ─────────────────────────── */

    private void UpdateFlame(float dt)
    {
        bool thrusting = lander.IsThrusting;

        if (thrusting && ignition <= 0.001f)
            TriggerIgnition();

        float target = thrusting ? 1f : 0f;
        float duration = Mathf.Max(
            0.01f,
            thrusting ? ignitionTime : extinguishTime
        );

        ignition = Mathf.MoveTowards(
            ignition,
            target,
            dt / duration
        );

        ignitionPulse = Mathf.MoveTowards(
            ignitionPulse,
            0f,
            dt / 0.2f
        );

        Vector3 nozzle =
            transform.position - transform.up * nozzleOffset;

        float noiseFast = Mathf.PerlinNoise(
            Time.time * 19f,
            flickerSeed
        );

        float noiseFine = Mathf.PerlinNoise(
            Time.time * 47f,
            flickerSeed + 7f
        );

        float pulse = 1f + ignitionPulse * 0.6f;
        float wobble = 0.86f + 0.26f * noiseFast;

        float length = flameLength * ignition * pulse * wobble;
        float width = flameWidth * ignition * pulse *
            (0.88f + 0.24f * noiseFine);

        float alpha = Mathf.Clamp01(
            ignition * (0.84f + 0.16f * noiseFast)
        );

        bool visible = ignition > 0.01f;

        flameOuter.enabled = visible;
        flameCore.enabled = visible;
        flameGlow.enabled = visible;

        if (visible)
        {
            flameOuter.transform.position = nozzle;
            flameOuter.transform.rotation = transform.rotation;
            flameOuter.transform.localScale = ScaleFor(
                flameSprite,
                width,
                length
            );

            flameOuter.color = new Color(
                1f,
                Mathf.Lerp(0.28f, 0.58f, noiseFine),
                0.06f,
                alpha * 0.95f
            );

            flameCore.transform.position =
                nozzle - transform.up * (length * 0.06f);

            flameCore.transform.rotation = transform.rotation;
            flameCore.transform.localScale = ScaleFor(
                flameSprite,
                width * 0.52f,
                length * 0.62f
            );

            flameCore.color = new Color(
                1f,
                0.82f,
                0.32f,
                alpha
            );

            flameGlow.transform.position =
                nozzle - transform.up * (length * 0.42f);

            flameGlow.transform.rotation = transform.rotation;
            flameGlow.transform.localScale = new Vector3(
                width * 2.8f,
                length * 1.05f,
                1f
            );

            flameGlow.color = new Color(
                1f,
                0.44f,
                0.1f,
                alpha * 0.24f
            );
        }

        flameFlash.enabled = ignitionPulse > 0.02f;

        if (flameFlash.enabled)
        {
            float flashSize = 0.16f + ignitionPulse * 0.26f;

            flameFlash.transform.position =
                nozzle - transform.up * (length * 0.12f);

            flameFlash.transform.rotation = Quaternion.identity;
            flameFlash.transform.localScale =
                Vector3.one * flashSize;

            flameFlash.color = new Color(
                1f,
                0.92f,
                0.7f,
                ignitionPulse * 0.85f
            );
        }

        flameLight.transform.position = nozzle;
        flameLight.enabled = visible;
        flameLight.color = Color.Lerp(
            new Color(1f, 0.42f, 0.12f),
            new Color(1f, 0.65f, 0.28f),
            noiseFine
        );

        flameLight.intensity = visible
            ? (1.1f + 0.5f * noiseFine) * ignition
            : 0f;

        flameLight.pointLightOuterRadius =
            1.4f + 0.7f * ignition;

        if (thrusting && ignition > 0.35f)
        {
            sparkAccumulator += dt * 17f;

            int spawned = 0;

            while (sparkAccumulator >= 1f && spawned < 4)
            {
                sparkAccumulator -= 1f;
                SpawnSpark(nozzle, 1f);
                spawned++;
            }
        }
    }

    private void TriggerIgnition()
    {
        ignitionPulse = 1f;

        Vector3 nozzle =
            transform.position - transform.up * nozzleOffset;

        // Pequeña tos de encendido: chispas y un fogonazo.
        for (int i = 0; i < 7; i++)
            SpawnSpark(nozzle, 1.4f);
    }

    private void SpawnSpark(Vector3 origin, float energy)
    {
        FX spark = GetFree(sparks, ref sparkCursor);

        if (spark == null)
            return;

        Vector2 up = transform.up;
        Vector2 right = transform.right;

        spark.active = true;

        spark.position =
            (Vector2)origin + right * Random.Range(-0.035f, 0.035f);

        spark.velocity =
            -up * Random.Range(1.2f, 2.8f) * energy +
            right * Random.Range(-0.7f, 0.7f) * energy;

        spark.life = 0f;
        spark.lifetime = Random.Range(0.22f, 0.55f);
        spark.startSize = Random.Range(0.018f, 0.045f);
        spark.growth = -0.015f;
        spark.drag = 0.5f;
        spark.gravity = 3f;
        spark.rotation = Random.Range(0f, 360f);
        spark.spin = 0f;
        spark.color = new Color(
            1f,
            Random.Range(0.62f, 0.9f),
            0.28f,
            1f
        );

        spark.view.enabled = true;
    }

    /* ───────────────────────── Regolito ───────────────────────── */

    private void UpdateDust(float dt)
    {
        if (landed)
            return;

        float groundY = GroundHeight(transform.position.x);

        float altitude =
            transform.position.y - nozzleOffset - groundY;

        if (altitude > dustStartAltitude)
            return;

        float proximity = Mathf.Clamp01(
            Mathf.InverseLerp(
                dustStartAltitude,
                dustFullAltitude,
                altitude
            )
        );

        if (proximity <= 0f)
            return;

        bool thrusting = lander.IsThrusting;

        // Con el motor encendido levanta más regolito; descendiendo
        // sin motor todavía sopla algo.
        float descent = Mathf.Clamp01(-lander.Velocity.y / 1.5f);
        float engine = thrusting ? 1f : Mathf.Max(descent, 0.25f);
        float intensity = proximity * (0.08f + 0.92f * engine);

        if (intensity <= 0.01f)
            return;

        dustAccumulator += dt * dustRate * intensity;

        int emitted = 0;

        while (dustAccumulator >= 1f && emitted < 5)
        {
            dustAccumulator -= 1f;

            SpawnDust(
                transform.position.x,
                groundY,
                0.55f + 0.65f * proximity,
                0.8f + 0.5f * proximity
            );

            emitted++;
        }
    }

    private void SpawnDust(
        float x,
        float y,
        float energy,
        float sizeScale)
    {
        FX puff = GetFree(dust, ref dustCursor);

        if (puff == null)
            return;

        float side = Random.value < 0.5f ? -1f : 1f;

        puff.active = true;
        puff.position = new Vector2(
            x + Random.Range(-0.05f, 0.05f),
            y + 0.01f
        );

        puff.velocity = new Vector2(
            side * Random.Range(0.35f, 1.5f) * energy,
            Random.Range(0.3f, 1.15f) * energy
        );

        puff.life = 0f;
        puff.lifetime = Random.Range(0.7f, 1.4f);
        puff.startSize = Random.Range(0.07f, 0.15f) * sizeScale;
        puff.growth = Random.Range(0.16f, 0.34f) * sizeScale;
        puff.drag = 1.6f;
        puff.gravity = 0.35f;
        puff.rotation = Random.Range(0f, 360f);
        puff.spin = 0f;

        float tint = Random.Range(0.82f, 1f);

        puff.color = new Color(
            dustColor.r * tint,
            dustColor.g * tint,
            dustColor.b * tint,
            dustColor.a
        );

        puff.view.enabled = true;
    }

    /**
     * Golpe contra el regolito (aterrizaje o crash). `severity` va de
     * 0 a 1: los toques suaves solo levantan polvo; los duros añaden
     * fuego y chispas para que el resultado se lea solo.
     */
    public void PlayImpactBurst(
        Vector2 contactPoint,
        float severity)
    {
        if (!initialized)
            return;

        landed = true;

        severity = Mathf.Clamp01(severity);

        int puffs = Mathf.RoundToInt(
            Mathf.Lerp(10f, 26f, severity)
        );

        float spread = Mathf.Lerp(0.1f, 0.4f, severity);
        float energy = Mathf.Lerp(1.1f, 2.6f, severity);
        float size = Mathf.Lerp(1.2f, 2.2f, severity);

        for (int i = 0; i < puffs; i++)
        {
            FX puff = GetFree(dust, ref dustCursor);

            if (puff == null)
                break;

            float angle = Random.Range(0f, Mathf.PI * 2f);

            Vector2 direction = new Vector2(
                Mathf.Cos(angle),
                Mathf.Sin(angle)
            );

            puff.active = true;

            puff.position =
                contactPoint +
                direction * Random.Range(0f, spread);

            puff.velocity =
                direction * Random.Range(0.4f, 1.6f) * energy +
                Vector2.up * Random.Range(0.2f, 0.9f) * severity;

            puff.life = 0f;
            puff.lifetime = Random.Range(0.5f, 1.1f);
            puff.startSize = Random.Range(0.06f, 0.14f) * size;
            puff.growth = Random.Range(0.16f, 0.4f) * size;
            puff.drag = 1.8f;
            puff.gravity = 0.5f;
            puff.rotation = Random.Range(0f, 360f);
            puff.spin = 0f;

            if (severity > 0.55f)
            {
                // Fuego: naranja a amarillo, vida corta.
                puff.lifetime = Random.Range(0.3f, 0.65f);

                puff.color = Color.Lerp(
                    new Color(1f, 0.36f, 0.08f, 0.95f),
                    new Color(1f, 0.78f, 0.32f, 0.9f),
                    Random.value
                );
            }
            else
            {
                float tint = Random.Range(0.85f, 1f);

                puff.color = new Color(
                    dustColor.r * tint,
                    dustColor.g * tint,
                    dustColor.b * tint,
                    dustColor.a
                );
            }

            puff.view.enabled = true;
        }

        int sparkCount = Mathf.RoundToInt(
            Mathf.Lerp(
                0f,
                16f,
                Mathf.InverseLerp(0.5f, 1f, severity)
            )
        );

        for (int i = 0; i < sparkCount; i++)
        {
            FX spark = GetFree(sparks, ref sparkCursor);

            if (spark == null)
                break;

            spark.active = true;
            spark.position = contactPoint;

            spark.velocity = new Vector2(
                Random.Range(-2.4f, 2.4f),
                Random.Range(0.4f, 2.8f)
            );

            spark.life = 0f;
            spark.lifetime = Random.Range(0.25f, 0.6f);
            spark.startSize = Random.Range(0.02f, 0.05f);
            spark.growth = -0.01f;
            spark.drag = 0.4f;
            spark.gravity = 3.5f;
            spark.rotation = Random.Range(0f, 360f);
            spark.spin = 0f;
            spark.color = new Color(
                1f,
                Random.Range(0.55f, 0.88f),
                0.28f,
                1f
            );

            spark.view.enabled = true;
        }
    }

    /**
     * Explosión del casco al estrellarse: fogonazo que crece y se
     * apaga, onda de choque expansiva, bola de fuego, chispas y
     * escombros del casco saliendo despedidos girando. Oculta la
     * nave (el casco ya no existe) para que la animación sea la
     * protagonista.
     */
    public void PlayExplosion(Vector2 contactPoint)
    {
        if (!initialized)
            return;

        landed = true;
        explosionCenter = contactPoint;

        // El casco desaparece: solo queda la explosión.
        if (hull != null)
            hull.enabled = false;

        // Se apaga la llama al instante.
        ignition = 0f;
        if (flameOuter != null) flameOuter.enabled = false;
        if (flameCore != null) flameCore.enabled = false;
        if (flameGlow != null) flameGlow.enabled = false;

        // Fogonazo y onda de choque.
        explosionFlashTime = ExplosionFlashDuration;
        shockwaveTime = ShockwaveDuration;

        explosionFlash.enabled = true;
        shockwave.enabled = true;

        // Nube de impacto + chispas: la rutina de siempre a severidad
        // máxima, con más puffs para que la bola de fuego llene.
        int firePuffs = 30;
        for (int i = 0; i < firePuffs; i++)
        {
            FX puff = GetFree(dust, ref dustCursor);
            if (puff == null)
                break;

            float angle = Random.Range(0f, Mathf.PI * 2f);
            Vector2 direction = new Vector2(
                Mathf.Cos(angle),
                Mathf.Sin(angle)
            );

            puff.active = true;
            puff.position = contactPoint + direction * Random.Range(0f, 0.35f);
            puff.velocity = direction * Random.Range(1.4f, 3.4f)
                + Vector2.up * Random.Range(0.6f, 1.8f);

            puff.life = 0f;
            puff.lifetime = Random.Range(0.35f, 0.8f);
            puff.startSize = Random.Range(0.12f, 0.26f);
            puff.growth = Random.Range(0.3f, 0.7f);
            puff.drag = 2.2f;
            puff.gravity = 0.8f;
            puff.rotation = Random.Range(0f, 360f);
            puff.spin = Random.Range(-90f, 90f);

            // Fuego: amarillo en el centro, naranja fuera.
            puff.color = Color.Lerp(
                new Color(1f, 0.85f, 0.4f, 0.95f),
                new Color(1f, 0.3f, 0.06f, 0.9f),
                Random.value
            );

            puff.view.enabled = true;
        }

        // Chispas: rápidas y con gravedad, salen en abanico.
        for (int i = 0; i < 22; i++)
        {
            FX spark = GetFree(sparks, ref sparkCursor);
            if (spark == null)
                break;

            spark.active = true;
            spark.position = contactPoint;
            spark.velocity = new Vector2(
                Random.Range(-3.4f, 3.4f),
                Random.Range(0.6f, 3.6f)
            );
            spark.life = 0f;
            spark.lifetime = Random.Range(0.3f, 0.7f);
            spark.startSize = Random.Range(0.02f, 0.06f);
            spark.growth = -0.01f;
            spark.drag = 0.5f;
            spark.gravity = 4f;
            spark.rotation = Random.Range(0f, 360f);
            spark.spin = Random.Range(-540f, 540f);
            spark.color = new Color(
                1f,
                Random.Range(0.55f, 0.9f),
                0.25f,
                1f
            );
            spark.view.enabled = true;
        }

        // Escombros del casco: trozos que giran, rebotan y se apagan.
        Color hullLight = new Color(0.92f, 0.9f, 0.85f, 1f);
        Color hullDark = new Color(0.45f, 0.44f, 0.42f, 1f);

        for (int i = 0; i < MaxDebris; i++)
        {
            FX chunk = GetFree(debris, ref debrisCursor);
            if (chunk == null)
                break;

            float angle = Random.Range(0f, Mathf.PI * 2f);
            Vector2 direction = new Vector2(
                Mathf.Cos(angle),
                Mathf.Sin(angle)
            );

            chunk.active = true;
            chunk.position = contactPoint + direction * Random.Range(0f, 0.2f);
            chunk.velocity = direction * Random.Range(1.2f, 3.2f)
                + Vector2.up * Random.Range(1f, 2.6f);

            chunk.life = 0f;
            chunk.lifetime = Random.Range(0.9f, 1.7f);
            chunk.startSize = Random.Range(0.05f, 0.12f);
            chunk.growth = -0.02f;
            chunk.drag = 0.9f;
            chunk.gravity = 5.5f;
            chunk.rotation = Random.Range(0f, 360f);
            chunk.spin = Random.Range(-620f, 620f);

            // Mitad casco claro, mitad oscuro; algunos ardiendo.
            if (i % 3 == 0)
                chunk.color = new Color(1f, 0.55f, 0.18f, 1f);
            else
                chunk.color = Random.value > 0.5f ? hullLight : hullDark;

            chunk.view.enabled = true;
        }

        // Polvo de regolito levantado por el golpe.
        PlayImpactBurst(contactPoint, 1f);
    }

    /** Fogonazo + onda de choque: crecen y se desvanecen. */
    private void UpdateExplosion(float dt)
    {
        if (explosionFlashTime > 0f)
        {
            explosionFlashTime -= dt;

            float t = 1f - Mathf.Clamp01(
                explosionFlashTime / ExplosionFlashDuration
            );

            // Crece rápido y se apaga con caída cuadrática.
            float size = Mathf.Lerp(0.4f, 3.2f, Mathf.Sqrt(t));
            float alpha = (1f - t) * (1f - t);

            explosionFlash.transform.position = new Vector3(
                explosionCenter.x,
                explosionCenter.y,
                -0.12f
            );
            explosionFlash.transform.localScale = new Vector3(size, size, 1f);

            Color flashColor = Color.Lerp(
                new Color(1f, 1f, 0.95f, 1f),
                new Color(1f, 0.6f, 0.2f, 1f),
                t
            );
            flashColor.a = alpha * 0.95f;
            explosionFlash.color = flashColor;

            if (explosionFlashTime <= 0f)
                explosionFlash.enabled = false;
        }

        if (shockwaveTime > 0f)
        {
            shockwaveTime -= dt;

            float t = 1f - Mathf.Clamp01(
                shockwaveTime / ShockwaveDuration
            );

            // Anillo que se expande a velocidad decreciente.
            float size = Mathf.Lerp(0.6f, 5f, 1f - (1f - t) * (1f - t));
            float alpha = (1f - t) * 0.7f;

            shockwave.transform.position = new Vector3(
                explosionCenter.x,
                explosionCenter.y,
                -0.13f
            );
            shockwave.transform.localScale = new Vector3(size, size, 1f);
            shockwave.color = new Color(1f, 0.92f, 0.8f, alpha);

            if (shockwaveTime <= 0f)
                shockwave.enabled = false;
        }
    }

    private float GroundHeight(float x)
    {
        if (terrain != null)
            return terrain.GetHeightAt(x);

        return transform.position.y - 3f;
    }

    /* ──────────────────────────── Pools ─────────────────────────── */

    // Solo reserva las ranuras; las vistas (GameObject +
    // SpriteRenderer) se crean repartidas en BuildPoolViewsRoutine.
    private void BuildPools()
    {
        dust = new FX[Mathf.Max(1, maxDust)];
        for (int i = 0; i < dust.Length; i++)
            dust[i] = new FX();

        sparks = new FX[MaxSparks];
        for (int i = 0; i < sparks.Length; i++)
            sparks[i] = new FX();

        // Escombros del casco: trozos que salen despedidos girando.
        debris = new FX[MaxDebris];
        for (int i = 0; i < debris.Length; i++)
            debris[i] = new FX();
    }

    // Crear las ~150 vistas de golpe en Start pegaba un tirón justo
    // al empezar a jugar, y ninguna hace falta en el primer segundo
    // (el polvo aparece al acercarse al suelo; la explosión, mucho
    // después). Se crean 12 por frame; GetFree ignora las ranuras
    // aún sin vista.
    private IEnumerator BuildPoolViewsRoutine()
    {
        int total = dust.Length + sparks.Length + debris.Length;
        int built = 0;

        while (built < total)
        {
            int slice = 0;
            while (slice < 12 && built < total)
            {
                int i = built;
                if (i < dust.Length)
                {
                    dust[i].view = CreateFxRenderer(
                        "Generated_Regolith_" + i, softSprite, SortingDust);
                }
                else if (i < dust.Length + sparks.Length)
                {
                    int s = i - dust.Length;
                    sparks[s].view = CreateFxRenderer(
                        "Generated_Spark_" + s, softSprite, SortingSparks);
                }
                else
                {
                    int d = i - dust.Length - sparks.Length;
                    debris[d].view = CreateFxRenderer(
                        "Generated_Debris_" + d, chunkSprite, SortingDebris);
                }

                built++;
                slice++;
            }

            if (built < total)
                yield return null;
        }
    }

    private void UpdatePool(FX[] pool, float dt)
    {
        for (int i = 0; i < pool.Length; i++)
        {
            FX fx = pool[i];

            if (!fx.active)
                continue;

            fx.life += dt;

            if (fx.life >= fx.lifetime)
            {
                fx.active = false;
                fx.view.enabled = false;
                continue;
            }

            float t = fx.life / fx.lifetime;

            fx.velocity /= 1f + fx.drag * dt;
            fx.velocity.y -= fx.gravity * dt;
            fx.position += fx.velocity * dt;
            fx.rotation += fx.spin * dt;

            float size = Mathf.Max(
                0.004f,
                fx.startSize + fx.growth * t
            );

            float fadeIn = Mathf.Clamp01(t / 0.08f);
            float alpha = fx.color.a * (1f - t) * fadeIn;

            fx.view.transform.position = new Vector3(
                fx.position.x,
                fx.position.y,
                -0.15f
            );

            fx.view.transform.rotation =
                Quaternion.Euler(0f, 0f, fx.rotation);

            fx.view.transform.localScale =
                new Vector3(size, size, 1f);

            fx.view.color = new Color(
                fx.color.r,
                fx.color.g,
                fx.color.b,
                alpha
            );
        }
    }

    private FX GetFree(FX[] pool, ref int cursor)
    {
        for (int n = 0; n < pool.Length; n++)
        {
            int i = (cursor + n) % pool.Length;
            if (!pool[i].active && pool[i].view != null)
            {
                cursor = i + 1;
                return pool[i];
            }
        }

        return null;
    }

    /* ───────────────────── Construcción visual ───────────────────── */

    private void BuildSprites()
    {
        softSprite = CreateSoftSprite(64);
        flameSprite = CreateFlameSprite(64, 128);
        chunkSprite = CreateChunkSprite(32);
        shockwaveSprite = CreateShockwaveSprite(96);

        Shader shader = Shader.Find(
            "Universal Render Pipeline/2D/Sprite-Unlit-Default"
        );

        if (shader == null)
        {
            shader = Shader.Find(
                "Universal Render Pipeline/2D/Sprite-Lit-Default"
            );
        }

        if (shader != null)
        {
            fxMaterial = new Material(shader)
            {
                name = "Generated_LanderFXMaterial"
            };

            ownsMaterial = true;
        }
        else if (hull != null)
        {
            fxMaterial = hull.sharedMaterial;
        }
    }

    private void BuildFlame()
    {
        flameGlow = CreateFxRenderer(
            "Generated_FlameGlow",
            softSprite,
            SortingFlame - 1
        );

        flameOuter = CreateFxRenderer(
            "Generated_FlameOuter",
            flameSprite,
            SortingFlame
        );

        flameCore = CreateFxRenderer(
            "Generated_FlameCore",
            flameSprite,
            SortingFlame + 1
        );

        flameFlash = CreateFxRenderer(
            "Generated_IgnitionFlash",
            softSprite,
            SortingFlame + 2
        );

        explosionFlash = CreateFxRenderer(
            "Generated_ExplosionFlash",
            softSprite,
            SortingShockwave + 1
        );

        shockwave = CreateFxRenderer(
            "Generated_Shockwave",
            shockwaveSprite != null ? shockwaveSprite : softSprite,
            SortingShockwave
        );

        GameObject lightObject = new GameObject(
            "Generated_ThrustLight"
        );

        lightObject.transform.SetParent(fxRoot, false);
        lightObject.SetActive(false);

        flameLight = lightObject.AddComponent<Light2D>();
        flameLight.lightType = Light2D.LightType.Point;
        flameLight.color = new Color(1f, 0.56f, 0.24f, 1f);
        flameLight.intensity = 0f;
        flameLight.pointLightInnerRadius = 0.05f;
        flameLight.pointLightOuterRadius = 1.4f;
        flameLight.falloffIntensity = 0.65f;
        flameLight.shadowsEnabled = false;
        flameLight.blendStyleIndex = 0;
        flameLight.enabled = false;

        lightObject.SetActive(true);
    }

    private SpriteRenderer CreateFxRenderer(
        string objectName,
        Sprite sprite,
        int sortingOrder)
    {
        GameObject go = new GameObject(objectName);

        go.transform.SetParent(fxRoot, false);

        SpriteRenderer renderer = go.AddComponent<SpriteRenderer>();
        renderer.sprite = sprite;
        renderer.color = Color.clear;
        renderer.sortingOrder = sortingOrder;

        if (fxMaterial != null)
            renderer.sharedMaterial = fxMaterial;

        renderer.enabled = false;

        return renderer;
    }

    private static Vector3 ScaleFor(
        Sprite sprite,
        float width,
        float height)
    {
        Vector3 size = sprite.bounds.size;

        return new Vector3(
            width / Mathf.Max(0.001f, size.x),
            height / Mathf.Max(0.001f, size.y),
            1f
        );
    }

    /**
     * Círculo suave para humo, chispas y fogonazo. El borde se
     * desvanece en vez de cortarse, así el polvo parece gas.
     */
    private static Sprite CreateSoftSprite(int size)
    {
        Texture2D texture = new Texture2D(
            size,
            size,
            TextureFormat.RGBA32,
            false
        );

        texture.name = "Generated_SoftParticleTexture";
        texture.filterMode = FilterMode.Bilinear;
        texture.wrapMode = TextureWrapMode.Clamp;

        Color32[] pixels = new Color32[size * size];
        float center = (size - 1) * 0.5f;

        for (int y = 0; y < size; y++)
        {
            for (int x = 0; x < size; x++)
            {
                float dx = (x - center) / center;
                float dy = (y - center) / center;

                float distance = Mathf.Sqrt(dx * dx + dy * dy);
                float alpha = Mathf.Clamp01(1f - distance);

                alpha = alpha * alpha * (3f - 2f * alpha);

                float grain = 0.93f + 0.07f * Mathf.PerlinNoise(
                    x * 0.23f,
                    y * 0.23f
                );

                alpha *= grain;

                pixels[y * size + x] = new Color32(
                    255,
                    255,
                    255,
                    (byte)Mathf.RoundToInt(
                        Mathf.Clamp01(alpha) * 255f
                    )
                );
            }
        }

        texture.SetPixels32(pixels);
        texture.Apply(false, false);

        return Sprite.Create(
            texture,
            new Rect(0f, 0f, size, size),
            new Vector2(0.5f, 0.5f),
            size,
            0,
            SpriteMeshType.FullRect
        );
    }

    /**
     * Trozo de casco: rectángulo irregular con borde astillado y un
     * par de remaches. Pequeño en pantalla; el giro lo aporta `spin`.
     */
    private static Sprite CreateChunkSprite(int size)
    {
        Texture2D texture = new Texture2D(
            size,
            size,
            TextureFormat.RGBA32,
            false
        );

        texture.name = "Generated_DebrisChunkTexture";
        texture.filterMode = FilterMode.Bilinear;
        texture.wrapMode = TextureWrapMode.Clamp;

        Color32[] pixels = new Color32[size * size];
        float center = (size - 1) * 0.5f;

        for (int y = 0; y < size; y++)
        {
            for (int x = 0; x < size; x++)
            {
                float nx = (x - center) / center;
                float ny = (y - center) / center;

                // Borde astillado: el radio del trozo varía con el
                // ángulo (ruido barato por cuadrante) para que no sea
                // un cuadrado puro.
                float angle = Mathf.Atan2(ny, nx);
                float jag = 0.72f + 0.28f * Mathf.PerlinNoise(
                    Mathf.Cos(angle) * 2.3f + 7f,
                    Mathf.Sin(angle) * 2.3f + 3f
                );

                float distance = Mathf.Sqrt(nx * nx + ny * ny);
                bool inside = distance <= jag;

                // Remache claro arriba-izquierda.
                bool rivet = nx > -0.35f && nx < -0.1f &&
                             ny > 0.1f && ny < 0.35f;

                pixels[y * size + x] = inside
                    ? (rivet
                        ? new Color32(235, 235, 230, 255)
                        : new Color32(255, 255, 255, 255))
                    : new Color32(255, 255, 255, 0);
            }
        }

        texture.SetPixels32(pixels);
        texture.Apply(false, false);

        return Sprite.Create(
            texture,
            new Rect(0f, 0f, size, size),
            new Vector2(0.5f, 0.5f),
            size,
            0,
            SpriteMeshType.FullRect
        );
    }

    /**
     * Anillo de onda de choque: banda circular suave (se desvanece
     * hacia dentro y hacia afuera) para la explosión.
     */
    private static Sprite CreateShockwaveSprite(int size)
    {
        Texture2D texture = new Texture2D(
            size,
            size,
            TextureFormat.RGBA32,
            false
        );

        texture.name = "Generated_ShockwaveTexture";
        texture.filterMode = FilterMode.Bilinear;
        texture.wrapMode = TextureWrapMode.Clamp;

        Color32[] pixels = new Color32[size * size];
        float center = (size - 1) * 0.5f;
        const float ringRadius = 0.82f;
        const float ringWidth = 0.14f;

        for (int y = 0; y < size; y++)
        {
            for (int x = 0; x < size; x++)
            {
                float dx = (x - center) / center;
                float dy = (y - center) / center;
                float distance = Mathf.Sqrt(dx * dx + dy * dy);

                // Banda con caída suave a ambos lados.
                float band = 1f - Mathf.Abs(distance - ringRadius) / ringWidth;
                float alpha = Mathf.Clamp01(band);
                alpha = alpha * alpha * (3f - 2f * alpha);

                pixels[y * size + x] = new Color32(
                    255,
                    255,
                    255,
                    (byte)Mathf.RoundToInt(alpha * 255f)
                );
            }
        }

        texture.SetPixels32(pixels);
        texture.Apply(false, false);

        return Sprite.Create(
            texture,
            new Rect(0f, 0f, size, size),
            new Vector2(0.5f, 0.5f),
            size,
            0,
            SpriteMeshType.FullRect
        );
    }

    /**
     * Llama en forma de lengua: ancha y opaca en la boquilla (arriba)
     * y afilada abajo, con vetas verticales para que el fuego no sea
     * una mancha plana. El pivote está arriba para colgarla del motor.
     */
    private static Sprite CreateFlameSprite(int width, int height)
    {
        Texture2D texture = new Texture2D(
            width,
            height,
            TextureFormat.RGBA32,
            false
        );

        texture.name = "Generated_FlameTexture";
        texture.filterMode = FilterMode.Bilinear;
        texture.wrapMode = TextureWrapMode.Clamp;

        Color32[] pixels = new Color32[width * height];

        for (int y = 0; y < height; y++)
        {
            float progress = y / (float)(height - 1);
            float halfWidth = 0.1f + 0.42f *
                Mathf.Pow(progress, 0.65f);

            for (int x = 0; x < width; x++)
            {
                float normalizedX =
                    (x + 0.5f) / width * 2f - 1f;

                float edge =
                    Mathf.Abs(normalizedX) / halfWidth;

                if (edge >= 1f)
                    continue;

                float alpha = 1f - edge * edge;

                alpha *= Mathf.SmoothStep(
                    0f,
                    1f,
                    Mathf.InverseLerp(0f, 0.16f, progress)
                );

                float tongues = Mathf.Lerp(
                    0.7f,
                    1f,
                    Mathf.PerlinNoise(
                        x * 0.13f + 13.7f,
                        y * 0.07f
                    )
                );

                alpha *= tongues;

                pixels[y * width + x] = new Color32(
                    255,
                    255,
                    255,
                    (byte)Mathf.RoundToInt(
                        Mathf.Clamp01(alpha) * 255f
                    )
                );
            }
        }

        texture.SetPixels32(pixels);
        texture.Apply(false, false);

        return Sprite.Create(
            texture,
            new Rect(0f, 0f, width, height),
            new Vector2(0.5f, 1f),
            width,
            0,
            SpriteMeshType.FullRect
        );
    }

    private void OnDestroy()
    {
        if (fxRoot != null)
            Destroy(fxRoot.gameObject);

        if (ownsMaterial && fxMaterial != null)
            Destroy(fxMaterial);

        DestroyRuntimeSprite(softSprite);
        DestroyRuntimeSprite(flameSprite);
        DestroyRuntimeSprite(chunkSprite);
        DestroyRuntimeSprite(shockwaveSprite);
    }

    private static void DestroyRuntimeSprite(Sprite sprite)
    {
        if (sprite == null)
            return;

        Texture2D texture = sprite.texture;

        Destroy(sprite);

        if (texture != null)
            Destroy(texture);
    }
}
