
using UnityEngine;

public class CameraFollow : MonoBehaviour
{
    [SerializeField] private Transform target;
    [SerializeField] private float smoothSpeed = 5f;
    [SerializeField] private float cameraOffset = -10f;
    [Tooltip("La cámara mira un poco por debajo de la nave para que el suelo nunca se vaya de pantalla.")]
    [SerializeField] private float lookDown = 1.2f;
    [Tooltip("La cámara nunca baja de aquí (para no perder el suelo). Bajo para seguir al lander a los valles profundos.")]
    [SerializeField] private float minCameraY = -9f;
    [Tooltip("La cámara nunca sube de aquí.")]
    [SerializeField] private float maxCameraY = 30f;

    // Las estrellas de la escena son partículas locales: al seguir al
    // lander lejos del origen se quedan atrás. Las desplazamos con la
    // cámara para que el cielo sea "infinito".
    private ParticleSystem[] starSystems;
    private Vector3[] starBasePositions;
    private float starBaseCameraX;

    private void Start()
    {
        // Si no hay objetivo asignado en la escena, buscar la nave sola.
        if (target == null)
        {
            LanderController lander = FindFirstObjectByType<LanderController>();
            if (lander != null)
                target = lander.transform;
        }
        ParticleSystemRenderer[] renderers =
            FindObjectsByType<ParticleSystemRenderer>(
                FindObjectsSortMode.None
            );

        System.Collections.Generic.List<ParticleSystem> list =
            new System.Collections.Generic.List<ParticleSystem>();

        for (int i = 0; i < renderers.Length; i++)
        {
            ParticleSystem ps = renderers[i].GetComponent<ParticleSystem>();
            if (ps != null)
                list.Add(ps);
        }

        starSystems = list.ToArray();
        starBasePositions = new Vector3[starSystems.Length];

        for (int i = 0; i < starSystems.Length; i++)
            starBasePositions[i] = starSystems[i].transform.position;

        starBaseCameraX = transform.position.x;
    }

    private void LateUpdate()
    {
        if (target == null)
            return;

        // Tras estrellarte en carrera, la cámara deja tu casco y
        // sigue al rival que queda vivo: la carrera sigue y es lo
        // que hay que mirar. Va por el mismo suavizado de abajo, así
        // que la cámara se desplaza hasta él en vez de saltar. Sin
        // posición del rival recibida, se queda en el lugar del
        // impacto como siempre.
        Vector3 focus = target.position;
        if (GameManager.Instance != null && GameManager.Instance.Crashed &&
            RivalIndicator.TryGetDisplayWorld(out Vector3 rivalPos))
        {
            focus = rivalPos;
        }

        Vector3 destination = new Vector3(
            focus.x,
            Mathf.Clamp(
                focus.y - lookDown,
                minCameraY,
                maxCameraY
            ),
            cameraOffset
        );

        // Suavizado independiente del frame rate: con
        // `smoothSpeed * dt` el tirón de la cámara crecía justo
        // cuando bajaban los fps. La forma exponencial da el mismo
        // tacto a 60 fps y no salta a 30.
        float t = 1f - Mathf.Exp(
            -Mathf.Max(0f, smoothSpeed) *
            Mathf.Min(Time.unscaledDeltaTime, 0.1f)
        );
        transform.position = Vector3.Lerp(
            transform.position,
            destination,
            t
        );

        // Mover estrellas con la cámara (parallax nulo, cielo infinito).
        if (starSystems == null)
            return;

        float dx = transform.position.x - starBaseCameraX;

        for (int i = 0; i < starSystems.Length; i++)
        {
            if (starSystems[i] == null)
                continue;

            Vector3 basePos = starBasePositions[i];
            starSystems[i].transform.position = new Vector3(
                basePos.x + dx,
                basePos.y,
                basePos.z
            );
        }
    }
}
