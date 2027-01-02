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
     * Ángulo firmado respecto a la vertical (grados): 0 = recto,
     * positivo inclinado a la derecha. Lo usa el artificial horizon
     * que pinta la web; `Angle` sigue siendo el valor absoluto, que
     * es con el que se evalúa el aterrizaje.
     */
    public float SignedAngle => Mathf.DeltaAngle(0f, rb.rotation);

    /**
     * ¿Está el motor encendido AHORA? Es lo que usa el FX para el
     * fuego: necesita input, controles activos y combustible. Si el
     * tanque llega a 0, el motor se apaga y la llama se extingue.
     */
    public bool IsThrusting =>
        controlsEnabled && thrustInput && currentFuel > 0f;

    // Estado de las patas: lo escriben los `FootSensor` al tocar
    // suelo. El aterrizaje solo vale con las dos apoyadas.
    private bool leftFootGrounded;
    private bool rightFootGrounded;

    /** ¿Pata izquierda y derecha tocando suelo ahora mismo? */
    public bool BothFeetGrounded => leftFootGrounded && rightFootGrounded;

    /** Lo llaman los `FootSensor` de cada pata. */
    public void SetFootGrounded(string footId, bool grounded)
    {
        if (footId == "L")
            leftFootGrounded = grounded;
        else if (footId == "R")
            rightFootGrounded = grounded;
    }

    private void Awake()
    {
        rb = GetComponent<Rigidbody2D>();
        currentFuel = maxFuel;

        // En carrera la nave nace congelada: despega con el GO del
        // servidor (ambos pilotos listos), no al cargar cada cliente.
        if (APIManager.ResolveMode() == "race")
        {
            controlsEnabled = false;
            if (rb != null)
                rb.simulated = false;
        }

        // El FX vive en el mismo GameObject que la nave y se crea por
        // código: la escena no se toca y el reinicio lo reconstruye.
        effects = gameObject.AddComponent<LanderEffects>();

        BuildFootSensors();
    }

    /**
     * Dos triggers circulares bajo el casco (uno por pata), creados
     * por código desde el `BoxCollider2D` del casco: no hay que tocar
     * la escena y la posición escala sola con el tamaño del collider.
     * Cuelgan lo justo por debajo del casco para que la pata toque
     * antes que la panza.
     */
    private void BuildFootSensors()
    {
        BoxCollider2D hullCollider = GetComponent<BoxCollider2D>();

        if (hullCollider == null)
            return;

        Vector2 hullSize = hullCollider.size;
        float halfW = hullSize.x * 0.5f;
        float halfH = hullSize.y * 0.5f;

        CreateFootSensor("L", new Vector2(-(halfW - 0.6f), -halfH - 0.2f));
        CreateFootSensor("R", new Vector2(halfW - 0.6f, -halfH - 0.2f));
    }

    private void CreateFootSensor(string footId, Vector2 localPos)
    {
        GameObject sensor = new GameObject("FootSensor_" + footId);
        sensor.transform.SetParent(transform, false);
        sensor.transform.localPosition = new Vector3(localPos.x, localPos.y, 0f);

        CircleCollider2D trigger = sensor.AddComponent<CircleCollider2D>();
        trigger.isTrigger = true;
        trigger.radius = 0.9f;

        FootSensor script = sensor.AddComponent<FootSensor>();
        script.Configure(footId);
    }

	private void Update()
	{
		if (!controlsEnabled)
			return;

		Keyboard keyboard = Keyboard.current;

		// Teclas configurables desde el menú OPTIONS de la web:
		// cada acción usa la lista que mandó `APIManager.SetBindings`
		// (o los defaults de fábrica mientras nadie la cambie). En
		// móvil puede no haber teclado (`Keyboard.current == null`):
		// la entrada táctil (`APIManager.SetTouch`) funciona igual
		// sin él, así que aquí no se sale antes.
		rotationInput = 0f;
		thrustInput = false;

		if (keyboard != null)
		{
			if (APIManager.AnyPressed(keyboard, APIManager.LeftKeys))
				rotationInput += 1f;

			if (APIManager.AnyPressed(keyboard, APIManager.RightKeys))
				rotationInput -= 1f;

			thrustInput =
				APIManager.AnyPressed(keyboard, APIManager.ThrustKeys);
		}

		if (APIManager.TouchLeft)
			rotationInput += 1f;

		if (APIManager.TouchRight)
			rotationInput -= 1f;

		if (APIManager.TouchThrust)
			thrustInput = true;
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

    /** GO de la carrera: la nave despierta (física + controles). */
    public void BeginDescent()
    {
        if (rb == null)
            rb = GetComponent<Rigidbody2D>();
        if (rb != null)
            rb.simulated = true;
        controlsEnabled = true;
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
		// Asteroide con el motor encendido: se rompe y cuenta (no es un
		// aterrizaje); sin motor, sigue el golpe normal de aquí abajo.
		Asteroid rock = collision.gameObject.GetComponent<Asteroid>();
		if (rock != null && IsThrusting)
		{
			if (GameManager.Instance != null)
				GameManager.Instance.RegisterAsteroidDestroyed(contactPoint);
			rock.MarkDestroyed();
			PlayImpactBurst(contactPoint, 0.4f);
			Destroy(rock.gameObject);
			return;
		}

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
