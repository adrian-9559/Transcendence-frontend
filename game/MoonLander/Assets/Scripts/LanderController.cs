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

    public float Fuel => currentFuel;
    public float MaxFuel => maxFuel;
    public Vector2 Velocity => rb.linearVelocity;
    public float Angle => Mathf.Abs(
        Mathf.DeltaAngle(0f, rb.rotation)
    );

    private void Awake()
    {
        rb = GetComponent<Rigidbody2D>();
        currentFuel = maxFuel;
    }

	private void Update()
	{
		if (!controlsEnabled)
			return;

		Keyboard keyboard = Keyboard.current;

		if (keyboard == null)
			return;

		rotationInput = 0f;

		if (keyboard.leftArrowKey.isPressed ||
			keyboard.aKey.isPressed)
			rotationInput += 1f;

		if (keyboard.rightArrowKey.isPressed ||
			keyboard.dKey.isPressed)
			rotationInput -= 1f;

		thrustInput =
			keyboard.upArrowKey.isPressed ||
			keyboard.wKey.isPressed ||
			keyboard.spaceKey.isPressed;
	}

    private void FixedUpdate()
    {
        if (!controlsEnabled)
            return;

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


	private void OnCollisionEnter2D(Collision2D collision)
	{
		if (!controlsEnabled)
			return;

		LandingPad pad =
			collision.collider.GetComponent<LandingPad>();

		// Capture velocity at the moment of impact.
		Vector2 impactVelocity = collision.relativeVelocity;

		DisableControls();

		if (GameManager.Instance != null)
		{
			GameManager.Instance.FinishLanding(
				this,
				pad,
				impactVelocity
			);
		}
		else
		{
			Freeze();
		}
	}

}
