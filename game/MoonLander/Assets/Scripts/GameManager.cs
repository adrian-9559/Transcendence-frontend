
using System.Collections;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.UI;
using TMPro;

public class GameManager : MonoBehaviour
{
    public static GameManager Instance { get; private set; }

    // Límites de aterrizaje expuestos para que el HUD pueda avisar
    // en vivo (sin texto nuevo) de cuándo el descenso va pasado.
    public float MaxVerticalSpeed => maxVerticalSpeed;
    public float MaxHorizontalSpeed => maxHorizontalSpeed;
    public float MaxLandingAngle => maxLandingAngle;

    [Header("Landing limits")]
    [SerializeField] private float maxVerticalSpeed = 2.5f;
    [SerializeField] private float maxHorizontalSpeed = 1.5f;
    [SerializeField] private float maxLandingAngle = 10f;

    [Header("Landing grade")]
    [Tooltip("Giro (grados/seg) a partir del cual la nota baja.")]
    [SerializeField] private float smoothAngularSpeed = 55f;
    [Tooltip("Puntos de un aterrizaje válido pero justo.")]
    [Range(0f, 1f)]
    [SerializeField] private float minQualityReward = 0.5f;
    [Tooltip("Puntos de un aterrizaje perfecto.")]
    [Range(1f, 3f)]
    [SerializeField] private float maxQualityReward = 1.5f;

    [Header("Result timing")]
    [Tooltip("Segundos de impacto visible antes de tapar la escena.")]
    [SerializeField] private float resultDelay = 0.45f;
    [Tooltip("Duración del fundido del menú de resultado.")]
    [SerializeField] private float resultFade = 0.3f;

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

    /** ¿El descenso ya terminó? (HUD deja de emitir tras el aviso final). */
    public bool GameEnded => gameEnded;

    /** ¿El casco se perdió? En carrera la cámara pasa a seguir al rival. */
    public bool Crashed { get; private set; }

    // Estadísticas de la partida, para POST /api/matches. Se muestrean
    // cada frame mientras se vuela y se congelan al terminar.
    private LanderController lander;
    private TerrainGenerator terrain;
    private float startTime;
    private float maxSpeed;
    private float distance;
    // Mecánicas que alimentan logros: asteroides rotos con el motor y
    // toneladas de terreno arrancadas por las explosiones.
    private int asteroidsDestroyed;
    private float terrainTonsDestroyed;

    private void Awake()
    {
        Instance = this;

        Physics2D.gravity = new Vector2(0f, -1.62f);

        // Tras un frame largo (p. ej. el del horneado de un trozo),
        // el defecto (0,333 s) intentaba recuperar el tiempo perdido
        // lanzando una ráfaga de pasos de física fija: segundo tirón
        // encadenado al primero. Con 0,1 s el juego va un pelo a
        // cámara lenta un instante y se resincroniza solo.
        Time.maximumDeltaTime = 0.1f;
    }

    private void Start()
    {
        // Nada transitorio de la partida anterior cuela en esta.
        Time.timeScale = 1f;
        APIManager.ResetTransientInput();

        currentScore = 0;

        lander = FindAnyObjectByType<LanderController>();
        terrain = FindAnyObjectByType<TerrainGenerator>();
        startTime = Time.time;
        maxSpeed = 0f;
        distance = 0f;

        // La APIManager vive fuera de la escena (se crea aquí para
        // que la web pueda mandarle el modo nada más arrancar).
        APIManager.Ensure();

        // En carrera, cada carga de escena (la inicial y cada RETRY)
        // reanuncia el descenso: la web vuelve el estado a `flying`.
        if (APIManager.ResolveMode() == "race")
        {
            WebBridge.NotifyRaceStart();
            RivalIndicator.ClearActive();
        }

        if (resultText != null)
            resultText.text = "";

        if (restartButton != null)
            restartButton.SetActive(false);

        // En la web POINTS no pinta nada a mitad de partida (en vuelo
        // siempre es 0: los puntos solo existen al aterrizar) y el
        // total ya sale en el modal de resultado. En el Editor sigue.
        if (WebBridge.OnWeb && pointsText != null)
            pointsText.gameObject.SetActive(false);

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
		Vector2 impactVelocity,
		Vector2 contactPoint)
	{
		if (gameEnded)
			return;

		gameEnded = true;

		// Solo cuenta la caída real: un rebote hacia arriba no debe
		// puntuar como si el golpe hubiera sido brutal.
		float descentSpeed = Mathf.Max(0f, -impactVelocity.y);
		float horizontalSpeed = Mathf.Abs(impactVelocity.x);
		float angle = lander.Angle;
		float spin = lander.AngularSpeed;

		bool onPad = pad != null;

		// Aterrizar vale en cualquier sitio: plataformas o terreno
		// llano. Solo mandan los límites de velocidad e inclinación y
		// apoyar las DOS patas; sin plataforma no hay multiplicador
		// (se usa 1) y el terreno no tiene centro que premiar.
		int multiplier = onPad ? pad.ScoreMultiplier : 1;

		bool withinLimits =
			descentSpeed <= maxVerticalSpeed &&
			horizontalSpeed <= maxHorizontalSpeed &&
			angle <= maxLandingAngle;

		bool bothLegs = lander.BothFeetGrounded;

		bool success = withinLimits && bothLegs;

		float quality = success
			? LandingQuality(
				lander,
				pad,
				descentSpeed,
				horizontalSpeed,
				angle,
				spin
			)
			: 0f;

		Debug.Log(
			$"LANDING CHECK | X: {lander.transform.position.x:F1} | " +
			$"Descent: {descentSpeed:F2} | " +
			$"Horizontal: {horizontalSpeed:F2} | " +
			$"Angle: {angle:F2} | Spin: {spin:F1} | " +
			$"Pad: {onPad} | BothFeet: {bothLegs} | Quality: {quality:F2} | " +
			$"Success: {success}"
		);

		// La nave se asienta (rebote corto y polvo) antes de que el
		// menú tape la escena.
		lander.SettleLanding(success);

		if (success)
		{
			float reward = Mathf.Lerp(
				minQualityReward,
				maxQualityReward,
				quality
			);

			int earnedPoints = Mathf.RoundToInt(
				baseLandingPoints *
				multiplier *
				reward
			);

			currentScore += earnedPoints;

			UpdateScore();

			// El polvo es más suave cuanto mejor fue el contacto.
			lander.PlayImpactBurst(
				contactPoint,
				0.18f + 0.32f * (1f - quality)
			);

			ShowResult(
				"success",
				LandingTitle(quality),
				onPad
					? $"+{earnedPoints} PTS · {multiplier}X MULTIPLIER"
					: $"+{earnedPoints} PTS · OPEN GROUND",
				earnedPoints,
				multiplier,
				quality,
				resultDelay
			);
		}
		// Sin HARD LANDING: pasarse de los límites o apoyar una sola
		// pata es casco perdido, con explosión y sin puntos.
		else
		{
			Crashed = true;
			lander.PlayExplosion(contactPoint);

			// La explosión excava su cráter: cuenta como terreno destruido.
			if (terrain != null)
				terrainTonsDestroyed += terrain.DestroyTerrainAt(contactPoint);

			ShowResult(
				"crash",
				"CRASH",
				!withinLimits
					? "OVER LIMITS — HULL LOST"
					: "LAND ON BOTH LEGS — HULL LOST",
				0,
				1,
				0f,
				resultDelay + 1.05f
			);
		}

		// Toda partida terminada —buena o crash— se registra en
		// el backend antes de que nadie vea el podio: el leaderboard y
		// los logros se alimentan de aquí.
		SendResult(lander);
	}

	/**
	 * Nota de 0 a 1 del aterrizaje: manda el peor eje (caída, deriva,
	 * inclinación y giro) y premia caer cerca del centro de la
	 * plataforma. Con ella se escalan los puntos y el titular.
	 */
	private float LandingQuality(
		LanderController ship,
		LandingPad pad,
		float descentSpeed,
		float horizontalSpeed,
		float angle,
		float spin)
	{
		float worst = Mathf.Max(
			Mathf.Clamp01(descentSpeed / maxVerticalSpeed),
			Mathf.Clamp01(horizontalSpeed / maxHorizontalSpeed),
			Mathf.Clamp01(angle / maxLandingAngle),
			Mathf.Clamp01(
				spin / Mathf.Max(1f, smoothAngularSpeed)
			)
		);

		float softness = 1f - worst;

		// Sin plataforma no hay centro que premiar: la nota es solo
		// lo suave que fue el contacto.
		if (pad == null || pad.HalfWidth <= 0.01f)
			return Mathf.Clamp01(softness);

		float offset = pad.DistanceFromCenter(
			ship.transform.position.x
		);

		float centering = 1f - Mathf.Clamp01(
			offset / (pad.HalfWidth * 1.05f)
		);

		return Mathf.Clamp01(
			softness * 0.72f + centering * 0.28f
		);
	}

	private static string LandingTitle(float quality)
	{
		if (quality >= 0.72f)
			return "PERFECT LANDING";

		if (quality >= 0.4f)
			return "LANDING SUCCESSFUL";

		return "ROUGH LANDING";
	}

	/**
	 * Cuenta un asteroide roto por contacto con el motor encendido
	 * (lo llama `LanderController` antes de destruir la roca).
	 * @param _point EN: Contact point (reserved for FX). / ES: Punto de contacto (reservado para FX).
	 */
	public void RegisterAsteroidDestroyed(Vector2 _point)
	{
		asteroidsDestroyed++;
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
			terrainTons = terrainTonsDestroyed,
			asteroidsDestroyed = asteroidsDestroyed,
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
     * Fin de partida para la web: titular, subtítulo, puntos y
     * desenlace viajan al modal de la app (`moonlander:match-result`),
     * que ya viene con el estilo y el color de tema del usuario.
     * El retardo deja ver el desenlace antes del modal: corto en un
     * aterrizaje (polvo y asentamiento) y largo en un crash para no
     * tapar la explosión. Si no hay página que avisar (Editor), se
     * usa el panel de Unity de toda la vida como respaldo.
     */
    private void ShowResult(
        string outcome,
        string title,
        string subtitle,
        int points,
        int multiplier,
        float quality,
        float delay)
    {
        MatchResultEvent result = new MatchResultEvent
        {
            outcome = outcome,
            title = title,
            subtitle = subtitle,
            points = points,
            multiplier = multiplier,
            quality = quality,
        };

        StartCoroutine(NotifyResultDelayed(result, title, subtitle, delay));
    }

    private IEnumerator NotifyResultDelayed(
        MatchResultEvent result,
        string title,
        string subtitle,
        float delay)
    {
        if (delay > 0f)
            yield return new WaitForSeconds(delay);

        bool delivered =
            WebBridge.NotifyResult(JsonUtility.ToJson(result));

        // Sin página (Editor): el panel de Unity de respaldo.
        if (delivered)
            yield break;

        Color accent = result.outcome == "success"
            ? successColor
            : result.outcome == "hard"
                ? hardColor
                : crashColor;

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

            // Oculto hasta que termine el fundido del telón.
            resultText.gameObject.SetActive(false);
        }

        StartCoroutine(RevealResult());
    }

    /**
     * Deja ver el impacto (polvo, fuego, la nave asentándose) y solo
     * después entra el menú con un fundido corto. Sin este respiro,
     * el overlay tapaba el aterrizaje en el mismo frame del golpe.
     */
    private IEnumerator RevealResult()
    {
        if (resultDelay > 0f)
            yield return new WaitForSeconds(resultDelay);

        if (resultPanel != null)
        {
            resultPanel.SetActive(true);

            Image background =
                resultPanel.GetComponent<Image>();

            if (background != null && resultFade > 0f)
            {
                Color color = background.color;
                float targetAlpha = color.a;
                float elapsed = 0f;

                while (elapsed < resultFade)
                {
                    elapsed += Time.deltaTime;

                    color.a = Mathf.Lerp(
                        0f,
                        targetAlpha,
                        Mathf.Clamp01(elapsed / resultFade)
                    );

                    background.color = color;

                    yield return null;
                }

                color.a = targetAlpha;
                background.color = color;
            }
        }

        if (resultText != null)
            resultText.gameObject.SetActive(true);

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
        Time.timeScale = 1f;
        SceneManager.LoadScene(
            SceneManager.GetActiveScene().name
        );
    }
}
