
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

    private void Awake()
    {
        Instance = this;

        Physics2D.gravity = new Vector2(0f, -1.62f);
    }

    private void Start()
    {
        currentScore = 0;

        if (resultText != null)
            resultText.text = "";

        if (restartButton != null)
            restartButton.SetActive(false);

        UpdateScore();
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
