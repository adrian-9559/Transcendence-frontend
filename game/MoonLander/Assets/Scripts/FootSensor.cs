using UnityEngine;

/**
 * Sensor de una pata del tren de aterrizaje: un trigger circular bajo
 * el casco que avisa al `LanderController` cuando esa pata toca suelo.
 * El aterrizaje solo vale con las DOS patas apoyadas.
 */
public class FootSensor : MonoBehaviour
{
    [Tooltip("L = pata izquierda, R = pata derecha.")]
    [SerializeField] private string footId = "L";

    private LanderController lander;

    private void Awake()
    {
        lander = GetComponentInParent<LanderController>();
    }

    /** La pata se configura por código al crear el sensor. */
    public void Configure(string id)
    {
        footId = id;
        gameObject.name = "FootSensor_" + id;
    }

    private void OnTriggerEnter2D(Collider2D other)
    {
        if (lander != null && other != null && !other.isTrigger)
            lander.SetFootGrounded(footId, true);
    }

    private void OnTriggerExit2D(Collider2D other)
    {
        if (lander != null && other != null && !other.isTrigger)
            lander.SetFootGrounded(footId, false);
    }
}
