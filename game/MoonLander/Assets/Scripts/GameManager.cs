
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
    [SerializeField] private int baseLandingPoints = 1000;
    [SerializeField] private int perfectLandingBonus = 500;
    [SerializeField] private float speedScoreMultiplier = 100f;
    [SerializeField] private float angleScoreMultiplier = 20f;

    [Header("UI")]
    [SerializeField] private TMP_Text resultText;
    [SerializeField] private TMP_Text scoreText;
    [SerializeField] private GameObject restartButton;

    private bool gameEnded;
    private int score;

    private void Awake()
    {
        Instance = this;
        Physics2D.gravity = new Vector2(0f, -1.62f);
    }

    private void Start()
    {
        score = 0;
        UpdateScore();

        if (resultText != null)
            resultText.text = "";

        if (restartButton != null)
            restartButton.SetActive(false);
    }

    public void FinishLanding(
        LanderController lander,
        bool onPad)
    {
        if (gameEnded)
            return;

        gameEnded = true;

        Vector2 velocity = lander.Velocity;

        float verticalSpeed = Mathf.Abs(velocity.y);
        float horizontalSpeed = Mathf.Abs(velocity.x);
        float angle = lander.Angle;

        bool success =
            onPad &&
            verticalSpeed <= maxVerticalSpeed &&
            horizontalSpeed <= maxHorizontalSpeed &&
            angle <= maxLandingAngle;

        if (success)
        {
            CalculateScore(verticalSpeed, horizontalSpeed, angle);

            lander.Freeze();
            ShowResult("LANDING SUCCESSFUL!\n+" + score + " POINTS");
        }
        else
        {
            lander.DisableControls();

            if (!onPad)
                ShowResult("CRASH!");
            else
                ShowResult("HARD LANDING!");
        }
    }

    private void CalculateScore(
        float verticalSpeed,
        float horizontalSpeed,
        float angle)
    {
        float speedPenalty =
            (verticalSpeed + horizontalSpeed) * speedScoreMultiplier;

        float anglePenalty =
            angle * angleScoreMultiplier;

        int earnedPoints = Mathf.Max(
            0,
            baseLandingPoints -
            Mathf.RoundToInt(speedPenalty) -
            Mathf.RoundToInt(anglePenalty)
        );

        bool perfectLanding =
            verticalSpeed <= 0.5f &&
            horizontalSpeed <= 0.5f &&
            angle <= 2f;

        if (perfectLanding)
            earnedPoints += perfectLandingBonus;

        score += earnedPoints;
        UpdateScore();
    }

    private void UpdateScore()
    {
        if (scoreText != null)
            scoreText.text = "SCORE: " + score;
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
        Scene currentScene = SceneManager.GetActiveScene();
        SceneManager.LoadScene(currentScene.name);
    }
}
