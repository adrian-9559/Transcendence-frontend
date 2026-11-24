using UnityEngine;

public class LandingPad : MonoBehaviour
{
    [SerializeField] private int scoreMultiplier = 2;

    public int ScoreMultiplier => scoreMultiplier;
}
