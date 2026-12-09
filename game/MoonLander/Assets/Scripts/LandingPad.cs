
using UnityEngine;

public class LandingPad : MonoBehaviour
{
    public float Width { get; private set; }
    public int ScoreMultiplier { get; private set; }

    public void Configure(float width, int multiplier)
    {
        Width = width;
        ScoreMultiplier = multiplier;
    }
}
