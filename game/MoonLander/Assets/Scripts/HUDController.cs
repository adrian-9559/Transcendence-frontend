using UnityEngine;
using TMPro;

public class HUDController : MonoBehaviour
{
    [SerializeField] private LanderController lander;
    [SerializeField] private TMP_Text fuelText;
    [SerializeField] private TMP_Text horizontalText;
    [SerializeField] private TMP_Text verticalText;
    [SerializeField] private TMP_Text altitudeText;
    [SerializeField] private float groundLevel;
	[SerializeField] private TerrainGenerator terrainGenerator;

    [Header("Aviso en vivo de los límites de aterrizaje")]
    [Tooltip("Color de una lectura dentro de los límites.")]
    [SerializeField] private Color safeSpeedColor =
        new Color(0.949f, 0.996f, 1f);
    [Tooltip("Color al pasarse de los límites (web: --color-fire).")]
    [SerializeField] private Color dangerSpeedColor =
        new Color(1f, 0.478f, 0.102f);
    [Tooltip("Punto (0..1 del límite) en el que empieza a teñirse.")]
    [Range(0f, 1f)]
    [SerializeField] private float warningStart = 0.65f;

    private bool finalTelemetryEmitted;

    /** Frecuencia de la telemetría hacia los relojes de la web. */
    private const float TelemetryInterval = 1f / 20f;
    private float telemetryClock;

    private void Start()
    {
        // En WebGL los relojes de la web sustituyen a estos textos:
        // si quedaran ahí sin actualizar saldrían como etiquetas sin
        // valor (FUEL:, ALTITUDE:…). Fuera de la web siguen ellos.
        if (WebBridge.OnWeb)
        {
            Hide(fuelText);
            Hide(horizontalText);
            Hide(verticalText);
            Hide(altitudeText);
        }
    }

    private static void Hide(TMP_Text text)
    {
        if (text != null)
            text.gameObject.SetActive(false);
    }

    private void Update()
    {
        if (lander == null)
            return;

        Vector2 velocity = lander.Velocity;

        float horizontalSpeed = Mathf.Abs(velocity.x);
        float verticalSpeed = Mathf.Max(0f, -velocity.y);

        GameManager rules = GameManager.Instance;

        // La altitud (única lectura que cuesta: busca la altura del
        // terreno) solo se calcula donde se usa: cada frame en el
        // Editor y a 20 Hz en la telemetría de la web. Antes se
        // calculaba 60 veces por segundo siempre.
        if (!WebBridge.OnWeb)
        {
            float altitude = CurrentAltitude();
            fuelText.text = $"FUEL: {lander.Fuel:0}";
            horizontalText.text = $"H-SPEED: {horizontalSpeed:0.00}";
            verticalText.text = $"V-SPEED: {verticalSpeed:0.00}";
            altitudeText.text = $"ALTITUDE: {altitude:0.0} m";

            if (rules != null)
            {
                horizontalText.color = LimitColor(
                    horizontalSpeed,
                    rules.MaxHorizontalSpeed
                );

                verticalText.color = LimitColor(
                    verticalSpeed,
                    rules.MaxVerticalSpeed
                );
            }
        }

        // Telemetría para los relojes de la web: ~20 Hz para que
        // las agujas vayan finas y el rival se mueva continuo, sin
        // inundar el DOM con eventos.
        telemetryClock += Time.deltaTime;

        if (telemetryClock >= TelemetryInterval)
        {
            telemetryClock = 0f;
            bool ended = rules != null && rules.GameEnded;
            if (!ended || !finalTelemetryEmitted)
            {
                EmitTelemetry(horizontalSpeed, verticalSpeed, CurrentAltitude(), rules);
                if (ended)
                    finalTelemetryEmitted = true;
            }
        }
    }

    private float CurrentAltitude()
    {
        float groundY = terrainGenerator != null
            ? terrainGenerator.GetHeightAt(lander.transform.position.x)
            : groundLevel;

        return Mathf.Max(0f, lander.transform.position.y - groundY);
    }

    private void EmitTelemetry(
        float horizontalSpeed,
        float verticalSpeed,
        float altitude,
        GameManager rules)
    {
        Telemetry payload = new Telemetry
        {
            fuel = lander.Fuel,
            fuelMax = lander.MaxFuel,
            vSpeed = verticalSpeed,
            hSpeed = horizontalSpeed,
            altitude = altitude,
            angle = lander.SignedAngle,
            vLimit = rules != null ? rules.MaxVerticalSpeed : 0f,
            hLimit = rules != null ? rules.MaxHorizontalSpeed : 0f,
            // Posición de la nave: en carrera la web la reenvía como
            // `progress` y el rival la dibuja con RivalIndicator.
            x = lander.transform.position.x,
            y = lander.transform.position.y,
            // Motor encendido AHORA: el rival despliega su turbina
            // exactamente cuando su piloto empuja el acelerador.
            thrusting = lander.IsThrusting,
        };

        WebBridge.NotifyTelemetry(JsonUtility.ToJson(payload));
    }

    /** Lectura del HUD en el formato que espera la web. */
    [System.Serializable]
    private class Telemetry
    {
        public float fuel;
        public float fuelMax;
        public float vSpeed;
        public float hSpeed;
        public float altitude;
        public float angle;
        public float vLimit;
        public float hLimit;
        public float x;
        public float y;
        public bool thrusting;
    }

    private Color LimitColor(float value, float limit)
    {
        if (limit <= 0.001f)
            return safeSpeedColor;

        float danger = Mathf.InverseLerp(
            limit * warningStart,
            limit,
            value
        );

        return Color.Lerp(
            safeSpeedColor,
            dangerSpeedColor,
            danger
        );
    }
}
