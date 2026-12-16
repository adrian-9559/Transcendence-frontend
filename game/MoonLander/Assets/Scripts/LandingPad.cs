using System.Collections.Generic;
using UnityEngine;

/**
 * Plataforma de aterrizaje. Además de marcar el tramo del terreno,
 * sabe dónde está en el mundo para que el aterrizaje se evalúe por
 * la posición del casco y no por el collider que toque primero.
 */
public class LandingPad : MonoBehaviour
{
    public float Width { get; private set; }
    public int ScoreMultiplier { get; private set; }

    /** Centro horizontal del tramo, en coordenadas de mundo. */
    public float CenterX { get; private set; }

    /** Mitad del ancho real del tramo, en unidades de mundo. */
    public float HalfWidth { get; private set; }

    private static readonly List<LandingPad> Active =
        new List<LandingPad>();

    private EdgeCollider2D edge;
    private bool measured;

    private void OnEnable()
    {
        if (!Active.Contains(this))
            Active.Add(this);

        measured = false;
    }

    private void OnDisable()
    {
        Active.Remove(this);
    }

    public void Configure(float width, int multiplier)
    {
        Width = width;
        ScoreMultiplier = multiplier;
        measured = false;
    }

    /** ¿Cae `worldX` dentro de la plataforma? */
    public bool Contains(float worldX)
    {
        Measure();

        return worldX >= CenterX - HalfWidth &&
               worldX <= CenterX + HalfWidth;
    }

    /** Distancia horizontal del punto al centro de la plataforma. */
    public float DistanceFromCenter(float worldX)
    {
        Measure();

        return Mathf.Abs(worldX - CenterX);
    }

    /**
     * Plataforma que hay bajo `worldX`. Se resuelve por geometría y
     * no por el collider del contacto: así rozar la roca de al lado
     * con una pata no convierte un aterrizaje centrado en crash.
     */
    public static LandingPad FindAt(float worldX)
    {
        LandingPad best = null;
        float bestDistance = float.MaxValue;

        for (int i = 0; i < Active.Count; i++)
        {
            LandingPad pad = Active[i];

            if (pad == null || !pad.Contains(worldX))
                continue;

            float distance = pad.DistanceFromCenter(worldX);

            if (distance < bestDistance)
            {
                bestDistance = distance;
                best = pad;
            }
        }

        return best;
    }

    /**
     * El EdgeCollider2D existe antes que este componente, pero sus
     * puntos solo son válidos cuando el terreno ya está generado: se
     * miden la primera vez que hacen falta y se cachean.
     */
    private void Measure()
    {
        if (measured)
            return;

        measured = true;

        edge = GetComponent<EdgeCollider2D>();

        if (edge == null || edge.pointCount < 2)
        {
            CenterX = transform.position.x;
            HalfWidth = Mathf.Max(0f, Width * 0.5f);
            return;
        }

        float min = float.MaxValue;
        float max = float.MinValue;

        for (int i = 0; i < edge.pointCount; i++)
        {
            Vector2 point = transform.TransformPoint(
                edge.points[i]
            );

            if (point.x < min)
                min = point.x;

            if (point.x > max)
                max = point.x;
        }

        CenterX = (min + max) * 0.5f;
        HalfWidth = (max - min) * 0.5f;

        if (Width <= 0f)
            Width = HalfWidth * 2f;
    }
}
