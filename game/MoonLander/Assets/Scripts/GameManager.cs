
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.UI;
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

    [Header("Result menu — app style")]
    [Tooltip("Estructura en blanco, como los menús de la web.")]
    [SerializeField] private Color successColor = new Color(0.949f, 0.996f, 1f);
    [Tooltip("Fuego: aterrizaje fuera de límites (web: --color-fire).")]
    [SerializeField] private Color hardColor = new Color(1f, 0.478f, 0.102f);
    [Tooltip("Error: casco perdido (web: --color-alert).")]
    [SerializeField] private Color crashColor = new Color(1f, 0.231f, 0.322f);
    [Tooltip("Subtítulo apagado (web: --color-vector-dim).")]
    [SerializeField] private Color dimColor = new Color(0.431f, 0.561f, 0.592f);

    private GameObject resultPanel;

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

        // El menú de fin de partida se viste por código con el
        // lenguaje de los menús de la web (fondo void, titulares
        // en mayúsculas con espaciado, botón oscuro con texto
        // claro): así no hay que tocar el .unity a mano.
        EnsureResultPanel();
        StyleRestartButton();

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
				"LANDING SUCCESSFUL",
				$"+{earnedPoints} PTS · {multiplier}X MULTIPLIER",
				successColor
			);
		}
		else if (pad != null)
		{
			ShowResult(
				"HARD LANDING",
				"OVER LIMITS — NO POINTS",
				hardColor
			);
		}
		else
		{
			ShowResult(
				"CRASH",
				"HULL LOST — FLY AGAIN",
				crashColor
			);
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

    /**
     * Menú de fin de partida con el lenguaje de los menús de la web:
     * titular en mayúsculas con espaciado en el color del resultado
     * y subtítulo apagado debajo (rich text de TMP). El fondo
     * atenúa el juego como un overlay `bg-void/90` y el botón ya
     * viene vestido desde `StyleRestartButton`.
     */
    private void ShowResult(string title, string subtitle, Color accent)
    {
        if (resultText != null)
        {
            resultText.fontStyle = FontStyles.Bold;
            resultText.characterSpacing = 12f;
            resultText.text =
                "<size=150%><color=#" +
                ColorUtility.ToHtmlStringRGB(accent) +
                ">" + title + "</color></size>\n" +
                "<size=60%><color=#" +
                ColorUtility.ToHtmlStringRGB(dimColor) +
                ">" + subtitle + "</color></size>";

            resultText.transform.SetAsLastSibling();
        }

        if (resultPanel != null)
            resultPanel.SetActive(true);

        if (restartButton != null)
        {
            restartButton.SetActive(true);
            restartButton.transform.SetAsLastSibling();
        }
    }

    /**
     * Telón de fondo del menú: negro al 88% a pantalla completa,
     * insertado justo debajo del texto del resultado para que el
     * juego quede atenuado detrás como en los overlays de la web.
     */
    private void EnsureResultPanel()
    {
        if (resultPanel != null || resultText == null)
            return;

        resultPanel = new GameObject(
            "ResultPanel",
            typeof(RectTransform),
            typeof(Image)
        );

        RectTransform rect =
            resultPanel.GetComponent<RectTransform>();

        rect.SetParent(resultText.transform.parent, false);
        rect.anchorMin = Vector2.zero;
        rect.anchorMax = Vector2.one;
        rect.offsetMin = Vector2.zero;
        rect.offsetMax = Vector2.zero;

        Image image = resultPanel.GetComponent<Image>();
        image.color = new Color(0f, 0f, 0f, 0.88f);

        // Debajo del texto: el texto manda, como en la web.
        resultPanel.transform.SetSiblingIndex(
            resultText.transform.GetSiblingIndex()
        );

        resultPanel.SetActive(false);
    }

    /**
     * El botón blanco por defecto de uGUI vestido de botón de la
     * web: fondo oscuro casi negro, texto claro en mayúsculas con
     * espaciado. El resaltado al pasar el ratón aclara el fondo.
     */
    private void StyleRestartButton()
    {
        if (restartButton == null)
            return;

        Button button =
            restartButton.GetComponent<Button>();

        if (button != null)
        {
            ColorBlock colors = button.colors;
            colors.normalColor = new Color(0.07f, 0.09f, 0.10f, 1f);
            colors.highlightedColor = new Color(0.16f, 0.22f, 0.24f, 1f);
            colors.pressedColor = new Color(0.03f, 0.05f, 0.06f, 1f);
            colors.selectedColor = colors.highlightedColor;
            button.colors = colors;
        }

        TMP_Text label =
            restartButton.GetComponentInChildren<TMP_Text>();

        if (label != null)
        {
            label.text = "RESTART";
            label.color = new Color(0.949f, 0.996f, 1f, 1f);
            label.fontStyle = FontStyles.Bold;
            label.characterSpacing = 12f;
        }
    }

    public void RestartGame()
    {
        SceneManager.LoadScene(
            SceneManager.GetActiveScene().name
        );
    }
}
