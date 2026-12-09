
using UnityEngine;

public class CameraFollow : MonoBehaviour
{
    [SerializeField] private Transform target;
    [SerializeField] private float smoothSpeed = 5f;
    [SerializeField] private float cameraOffset = -10f;

    private void LateUpdate()
    {
        if (target == null)
            return;

        Vector3 destination = new Vector3(
            target.position.x,
            target.position.y,
            cameraOffset
        );

        transform.position = Vector3.Lerp(
            transform.position,
            destination,
            smoothSpeed * Time.deltaTime
        );
    }
}
