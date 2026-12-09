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
    }
}
