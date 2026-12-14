
using UnityEngine;
using UnityEngine.SceneManagement;
using TMPro;

public class GameManager : MonoBehaviour
{
    public static GameManager Instance { get; private set; }

    [Header("Landing limits")]
    [SerializeField] private float maxVerticalSpeed = 2.5f;
    [SerializeField] private float maxHorizontalSpeed = 1.5f;
    [SerializeField] private float maxLandingAngle = 10f;

    [Header("Scoring")]
    [SerializeField] private int baseLandingPoints = 100;
    [SerializeField] private TMP_Text pointsText;

    [Header("UI")]
    [SerializeField] private TMP_Text resultText;
    [SerializeField] private GameObject restartButton;

    private int currentScore;
    private bool gameEnded;

    // Estadísticas de la partida, para POST /api/matches. Se muestrean
    // cada frame mientras se vuela y se congelan al terminar.
    private LanderController lander;
    private float startTime;
    private float maxSpeed;
    private float distance;

    private void Awake()
    {
        Instance = this;

        Physics2D.gravity = new Vector2(0f, -1.62f);
    }

    private void Start()
    {
        currentScore = 0;

        lander = FindAnyObjectByType<LanderController>();
        startTime = Time.time;
        maxSpeed = 0f;
        distance = 0f;

        // La APIManager vive fuera de la escena (se crea aquí para
        // que la web pueda mandarle el modo nada más arrancar).
        APIManager.Ensure();

        if (resultText != null)
            resultText.text = "";

        if (restartButton != null)
            restartButton.SetActive(false);

        UpdateScore();
    }

    private void Update()
    {
        if (gameEnded || lander == null)
            return;

        float dt = Time.deltaTime;
        if (dt <= 0f)
            return;

        // Velocidad instantánea: de aquí sale la punta y la media
        // (media = distancia / tiempo, pesada por frame).
        float speed = lander.Velocity.magnitude;

        distance += speed * dt;

        if (speed > maxSpeed)
            maxSpeed = speed;
    }

	public void FinishLanding(
		LanderController lander,
		LandingPad pad,
		Vector2 impactVelocity)
	{
		if (gameEnded)
			return;

		gameEnded = true;

		float verticalSpeed = Mathf.Abs(impactVelocity.y);
		float horizontalSpeed = Mathf.Abs(impactVelocity.x);
		float angle = lander.Angle;

		bool success =
			pad != null &&
			verticalSpeed <= maxVerticalSpeed &&
			horizontalSpeed <= maxHorizontalSpeed &&
			angle <= maxLandingAngle;

		Debug.Log(
			$"LANDING CHECK | Vertical: {verticalSpeed:F2} | " +
			$"Horizontal: {horizontalSpeed:F2} | " +
			$"Angle: {angle:F2} | " +
			$"Pad: {pad != null} | Success: {success}"
		);

		lander.Freeze();

		if (success)
		{
			int multiplier = pad.ScoreMultiplier;

			int earnedPoints = baseLandingPoints * multiplier;

			currentScore += earnedPoints;

			UpdateScore();

			ShowResult(
				"LANDING SUCCESSFUL! +" +
				earnedPoints + " (" + multiplier + "X)"
			);
		}
		else if (pad != null)
		{
			ShowResult("HARD LANDING!");
		}
		else
		{
			ShowResult("CRASH!");
		}

		// Toda partida terminada —buena, dura o crash— se registra en
		// el backend antes de que nadie vea el podio: el leaderboard y
		// los logros se alimentan de aquí.
		SendResult(lander);
	}

	/**
	 * Monta el payload con las stats congeladas al terminar y lo
	 * manda al puente. Un solo envío por partida: `gameEnded` ya
	 * está en true y FinishLanding no vuelve a entrar.
	 */
	private void SendResult(LanderController finished)
	{
		float elapsed = Time.time - startTime;

		if (elapsed < 0.001f)
			elapsed = 0.001f;

		long timeMs = (long)(elapsed * 1000f);

		if (timeMs < 1)
			timeMs = 1;

		MatchPayload payload = new MatchPayload
		{
			mode = APIManager.ResolveMode(),
			score = currentScore,
			maxSpeed = maxSpeed,
			// Media pesada por tiempo: distancia recorrida / segundos.
			avgSpeed = distance / elapsed,
			distance = distance,
			// El terreno todavía no se destruye en el juego: 0.
			terrainTons = 0f,
			asteroidsDestroyed = 0,
			playerHits = 0,
			hitAllPlayers = false,
			// Lo que se consumió: tanque lleno - lo que queda.
			fuel = finished != null
				? finished.MaxFuel - finished.Fuel
				: 0f,
			timeMs = timeMs,
		};

		APIManager.Ensure().SendMatch(payload);
	}

    private void UpdateScore()
    {
        if (pointsText != null)
        {
            pointsText.text =
                "POINTS: " + currentScore.ToString("0000");
        }
    }

    private void ShowResult(string message)
    {
        if (resultText != null)
            resultText.text = message;

        if (restartButton != null)
            restartButton.SetActive(true);
    }

    public void RestartGame()
    {
        SceneManager.LoadScene(
            SceneManager.GetActiveScene().name
        );
    }
}
