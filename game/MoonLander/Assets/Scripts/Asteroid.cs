using System.Collections.Generic;
using UnityEngine;

/**
 * Asteroide a la deriva: roca procedural con collider propio,
 * generada por `TerrainGenerator` desde la semilla del mapa (los dos
 * pilotos de una carrera ven los mismos, en las mismas posiciones).
 *
 * Se destruye si la nave lo toca **con el motor encendido**
 * (`LanderController` lo resuelve: cuenta el logro y salta el
 * aterrizaje). Sin motor, el contacto es un golpe más y manda la
 * evaluación normal de aterrizaje. Solo marca; quien destruye y
 * cuenta es el lander con el `GameManager`.
 */
public class Asteroid : MonoBehaviour
{
	/** Rocas ya rotas en este descenso (no reaparecen al reconstruir el trozo). */
	private static readonly HashSet<string> DestroyedKeys = new();

	/** Limpia el registro (generación nueva de terreno). */
	public static void ClearDestroyed()
	{
		DestroyedKeys.Clear();
	}

	/** ¿Esta roca (nombre estable trozo_slot) ya se rompió en el descenso? */
	public static bool IsDestroyed(string key)
	{
		return DestroyedKeys.Contains(key);
	}

	/** Marca esta roca como rota en lo que queda de descenso. */
	public void MarkDestroyed()
	{
		DestroyedKeys.Add(gameObject.name);
	}

	/** Giro lento de la roca (solo visual). */
	private float spinSpeed;

	private void Awake()
	{
		// Giro determinista por posición: dos clientes con la misma
		// semilla giran igual sin hablar entre sí.
		spinSpeed = ((transform.position.x * 37f + transform.position.y * 91f) % 14f) - 7f;
	}

	private void Update()
	{
		transform.Rotate(0f, 0f, spinSpeed * Time.deltaTime);
	}
}
