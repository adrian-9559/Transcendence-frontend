using System.Collections;
using UnityEngine;
using UnityEngine.InputSystem;

public class LanderController : MonoBehaviour
{
    [Header("Movement")]
    [SerializeField] private float thrustForce = 3.5f;
    [SerializeField] private float rotationSpeed = 90f;

    [Header("Fuel")]
    [SerializeField] private float maxFuel = 100f;
    [SerializeField] private float fuelConsumption = 12f;

    private Rigidbody2D rb;
    private float currentFuel;
    private float rotationInput;
    private bool thrustInput;
    private bool controlsEnabled = true;
    private LanderEffects effects;

    // Velocidad del último paso de física: sirve para no infravalorar
    // el golpe si el solver ya ha amortiguado `relativeVelocity`.
    private Vector2 preImpactVelocity;

    public float Fuel => currentFuel;
    public float MaxFuel => maxFuel;
    public Vector2 Velocity => rb.linearVelocity;
    public float Angle => Mathf.Abs(
        Mathf.DeltaAngle(0f, rb.rotation)
    );

    /** Giro actual en grados por segundo (absoluto). */
    public float AngularSpeed => Mathf.Abs(rb.angularVelocity);

    /**
     * ¿Está el motor encendido AHORA? Es lo que usa el FX para el
     * fuego: necesita input, controles activos y combustible. Si el
     * tanque llega a 0, el motor se apaga y la llama se extingue.
     */
    public bool IsThrusting =>
        controlsEnabled && thrustInput && currentFuel > 0f;

    private void Awake()
    {
        rb = GetComponent<Rigidbody2D>();
        currentFuel = maxFuel;

        // El FX vive en el mismo GameObject que la nave y se crea por
        // código: la escena no se toca y el reinicio lo reconstruye.
        effects = gameObject.AddComponent<LanderEffects>();
    }

	private void Update()
	{
		if (!controlsEnabled)
			return;

		Keyboard keyboard = Keyboard.current;

		if (keyboard == null)
			return;

		// Teclas configurables desde el menú OPTIONS de la web:
		// cada acción usa la lista que mandó `APIManager.SetBindings`
		// (o los defaults de fábrica mientras nadie la cambie).
		rotationInput = 0f;

		if (APIManager.AnyPressed(keyboard, APIManager.LeftKeys))
			rotationInput += 1f;

		if (APIManager.AnyPressed(keyboard, APIManager.RightKeys))
			rotationInput -= 1f;

		thrustInput =
			APIManager.AnyPressed(keyboard, APIManager.ThrustKeys);
	}

    private void FixedUpdate()
    {
        if (!controlsEnabled)
            return;

        preImpactVelocity = rb.linearVelocity;

        if (rotationInput != 0f)
        {
            rb.MoveRotation(
                rb.rotation +
                rotationInput * rotationSpeed *
                Time.fixedDeltaTime
            );
        }

        if (thrustInput && currentFuel > 0f)
        {
            rb.AddForce(transform.up * thrustForce);

            currentFuel -= fuelConsumption *
                Time.fixedDeltaTime;

            currentFuel = Mathf.Max(0f, currentFuel);
        }
    }

    public void DisableControls()
    {
        controlsEnabled = false;
        thrustInput = false;
        rotationInput = 0f;
    }

    public void Freeze()
    {
        DisableControls();

        rb.linearVelocity = Vector2.zero;
        rb.angularVelocity = 0f;
        rb.bodyType = RigidbodyType2D.Static;
    }

    /**
     * Cierra el aterrizaje dejando que la nave se asiente: se corta
     * el motor, se frena casi del todo y se deja caer el último
     * centímetro sobre la plataforma. Después se congela. Así el
     * impacto se ve (rebote corto, polvo) en vez de quedar el casco
     * clavado en el aire con la velocidad a cero.
     */
    public void SettleLanding(bool tidy)
    {
        DisableControls();

        StartCoroutine(SettleRoutine(tidy));
    }

    private IEnumerator SettleRoutine(bool tidy)
    {
        float damping = tidy ? 0.15f : 0.5f;

        rb.linearVelocity = new Vector2(
            rb.linearVelocity.x * damping,
            rb.linearVelocity.y * (tidy ? 0.1f : 0.5f)
        );

        rb.angularVelocity *= tidy ? 0.1f : 0.5f;

        float wait = tidy ? 0.18f : 0.12f;
        float elapsed = 0f;

        while (elapsed < wait)
        {
            elapsed += Time.deltaTime;
            yield return null;
        }

        Freeze();
    }

    /** Encadena el golpe contra el regolito con la intensidad dada. */
    public void PlayImpactBurst(
        Vector2 contactPoint,
        float severity)
    {
        if (effects != null)
            effects.PlayImpactBurst(contactPoint, severity);
    }

    /** Explosión completa del casco (crash): fogonazo, onda y escombros. */
    public void PlayExplosion(Vector2 contactPoint)
    {
        if (effects != null)
            effects.PlayExplosion(contactPoint);
    }

	private void OnCollisionEnter2D(Collision2D collision)
	{
		if (!controlsEnabled)
			return;

		// Velocity and contact are captured at the moment of impact.
		// Se queda con la componente más desfavorable de la velocidad
		// relativa y la del último paso de física: el golpe nunca se
		// mide de menos.
		Vector2 impactVelocity = collision.relativeVelocity;

		if (preImpactVelocity.y < impactVelocity.y)
			impactVelocity.y = preImpactVelocity.y;

		if (Mathf.Abs(preImpactVelocity.x) >
			Mathf.Abs(impactVelocity.x))
		{
			impactVelocity.x = preImpactVelocity.x;
		}

		Vector2 contactPoint = collision.contactCount > 0
			? collision.GetContact(0).point
			: (Vector2)transform.position;

		// La plataforma se resuelve por la posición del casco: rozar
		// con una pata la roca de al lado no invalida un aterrizaje
		// centrado en la plataforma.
		LandingPad pad = LandingPad.FindAt(transform.position.x);

		DisableControls();

		if (GameManager.Instance != null)
		{
			GameManager.Instance.FinishLanding(
				this,
				pad,
				impactVelocity,
				contactPoint
			);
		}
		else
		{
			if (effects != null)
				effects.PlayExplosion(contactPoint);

			Freeze();
		}
	}

}
