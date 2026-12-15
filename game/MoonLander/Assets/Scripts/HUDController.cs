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

    private void Update()
    {
        if (lander == null)
            return;

        Vector2 velocity = lander.Velocity;

        float horizontalSpeed = Mathf.Abs(velocity.x);
        float verticalSpeed = Mathf.Max(0f, -velocity.y);

		float groundY = terrainGenerator != null
			? terrainGenerator.GetHeightAt(
				lander.transform.position.x
			)
			: groundLevel;

		float altitude = Mathf.Max(
			0f,
			lander.transform.position.y - groundY
		);

        fuelText.text = $"FUEL: {lander.Fuel:0}";
        horizontalText.text = $"H-SPEED: {horizontalSpeed:0.00}";
        verticalText.text = $"V-SPEED: {verticalSpeed:0.00}";
        altitudeText.text = $"ALTITUDE: {altitude:0.0} m";

        // Sin textos nuevos: el color de las lecturas avisa en vivo
        // de cuándo el descenso se sale de lo que aguanta el casco.
        GameManager rules = GameManager.Instance;

        if (rules == null)
            return;

        horizontalText.color = LimitColor(
            horizontalSpeed,
            rules.MaxHorizontalSpeed
        );

        verticalText.color = LimitColor(
            verticalSpeed,
            rules.MaxVerticalSpeed
        );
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
