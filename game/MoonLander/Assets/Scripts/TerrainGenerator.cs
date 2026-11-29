
using System;
using System.Collections.Generic;
using TMPro;
using UnityEngine;

public class TerrainGenerator : MonoBehaviour
{
	[Header("Terrain")]
	[SerializeField] private bool fitCameraWidth = true;
	[SerializeField] private float fallbackWidth = 30f;
	[SerializeField] private int sampleCount = 160;
	[SerializeField] private int controlPointCount = 15;
	[SerializeField] private float averageHeight = -3.2f;
	[SerializeField] private float heightVariation = 2.2f;
	[SerializeField] private float detailAmount = 0.12f;

    [Header("Landing zones")]
    [SerializeField] private int numberOfPads = 3;
    [SerializeField] private float minimumPadWidthFraction = 0.065f;
    [SerializeField] private float widePadWidthFraction = 0.16f;
    [SerializeField] private float narrowPadWidthFraction = 0.075f;
    [SerializeField] private float maximumFlatAngle = 2.5f;
    [SerializeField] private int minimumMultiplier = 2;
    [SerializeField] private int maximumMultiplier = 5;

    [Header("Visual")]
    [SerializeField] private float lineWidth = 0.035f;
    [SerializeField] private float labelOffset = 0.35f;
    [SerializeField] private float labelFontSize = 1.5f;
    [SerializeField] private Color terrainColor = Color.gray;
    [SerializeField] private Material terrainMaterial;

    [Header("Generation")]
    [SerializeField] private int randomSeed = 0;
    [SerializeField] private bool disableOldTerrain = true;

    private Vector2[] terrainPoints;
    private float terrainWidth;
    private float localMinX;
    private float verticalScale;
    private System.Random random;

    private struct LandingZone
    {
        public int startIndex;
        public int endIndex;
        public float width;
        public int multiplier;
    }

    private void Awake()
    {
        GenerateTerrain();
    }

    public void GenerateTerrain()
    {
        ClearGeneratedObjects();

        if (disableOldTerrain)
        {
            Collider2D[] oldColliders =
                GetComponents<Collider2D>();

            foreach (Collider2D oldCollider in oldColliders)
                oldCollider.enabled = false;

            SpriteRenderer oldSprite =
                GetComponent<SpriteRenderer>();

            if (oldSprite != null)
                oldSprite.enabled = false;
        }

        Camera cam = Camera.main;

        if (fitCameraWidth && cam != null && cam.orthographic)
        {
            terrainWidth =
                cam.orthographicSize * 2f * cam.aspect * 0.98f;

            verticalScale = cam.orthographicSize / 5f;
        }
        else
        {
            terrainWidth = fallbackWidth;
            verticalScale = 1f;
        }

        float cameraWorldX = cam != null
            ? cam.transform.position.x
            : transform.position.x;

        float cameraLocalX = transform.InverseTransformPoint(
            new Vector3(cameraWorldX, transform.position.y,
            transform.position.z)
        ).x;

        localMinX = cameraLocalX - terrainWidth / 2f;

        int seed = randomSeed == 0
            ? UnityEngine.Random.Range(1, 999999999)
            : randomSeed;

        random = new System.Random(seed);

		terrainPoints = GenerateProfile();

		List<LandingZone> zones = InsertLandingZones();

        DrawTerrain();
        CreateColliders(zones);
        CreateLabels(zones);

        Debug.Log(
            "Terrain generated. Seed: " + seed +
            " | Landing zones: " + zones.Count
        );
    }

    private Vector2[] GenerateProfile()
    {
        int segments = Mathf.Max(50, sampleCount);
        int anchorsCount = Mathf.Max(5, controlPointCount);

        float spacing = terrainWidth / segments;

        float[] anchors = new float[anchorsCount];

        for (int i = 0; i < anchorsCount; i++)
        {
            anchors[i] = averageHeight * verticalScale +
                RandomRange(
                    -heightVariation * verticalScale,
                    heightVariation * verticalScale
                );
        }

        Vector2[] points = new Vector2[segments + 1];
		
		float noiseOffset = RandomRange(0f, 1000f);

        for (int i = 0; i <= segments; i++)
        {
            float progress =
                (float)i / segments * (anchorsCount - 1);

            int left = Mathf.FloorToInt(progress);
            int right = Mathf.Min(left + 1, anchorsCount - 1);

            float t = progress - left;

            float y = Mathf.Lerp(
                anchors[left],
                anchors[right],
                t
            );

			float smoothDetail = Mathf.PerlinNoise(
				noiseOffset + i * 0.025f,
				0f
			);

			y += (smoothDetail - 0.5f) * 2f *
				detailAmount * verticalScale;

            float x = localMinX + spacing * i;

            points[i] = new Vector2(x, y);
        }

        return points;
    }



	private List<LandingZone> InsertLandingZones()
	{
		List<LandingZone> zones = new List<LandingZone>();

		int count = Mathf.Clamp(numberOfPads, 0, 6);

		if (count == 0)
			return zones;

		float spacing = terrainWidth /
			(terrainPoints.Length - 1);

		float minimumGap = terrainWidth * 0.035f;

		List<float> padWidths = new List<float>();

		// Generate different platform widths.
		for (int i = 0; i < count; i++)
		{
			float t = count == 1
				? 0.5f
				: (float)i / (count - 1);

			float widthFraction = Mathf.Lerp(
				widePadWidthFraction,
				narrowPadWidthFraction,
				t
			);

			widthFraction *= RandomRange(0.85f, 1.15f);

			padWidths.Add(terrainWidth * widthFraction);
		}

		// Shuffle platform widths.
		for (int i = padWidths.Count - 1; i > 0; i--)
		{
			int swapIndex = random.Next(i + 1);

			float temp = padWidths[i];
			padWidths[i] = padWidths[swapIndex];
			padWidths[swapIndex] = temp;
		}

		// Store previously selected platform positions.
		List<Vector2> selectedPads = new List<Vector2>();

		for (int i = 0; i < count; i++)
		{
			float padWidth = padWidths[i];
			float halfWidth = padWidth * 0.5f;

			float minCenter = localMinX +
				halfWidth + spacing * 2f;

			float maxCenter = localMinX + terrainWidth -
				halfWidth - spacing * 2f;

			float centerX = 0f;
			bool positionFound = false;

			// Find a random position without overlapping
			// previously generated landing platforms.
			for (int attempt = 0; attempt < 100; attempt++)
			{
				float candidate = RandomRange(
					minCenter,
					maxCenter
				);

				bool valid = true;

				foreach (Vector2 selected in selectedPads)
				{
					float requiredDistance =
						(padWidth + selected.y) * 0.5f +
						minimumGap;

					if (Mathf.Abs(candidate - selected.x) <
						requiredDistance)
					{
						valid = false;
						break;
					}
				}

				if (valid)
				{
					centerX = candidate;
					positionFound = true;
					break;
				}
			}

			if (!positionFound)
			{
				Debug.LogWarning(
					"Could not find a position for landing pad " + i
				);

				continue;
			}

			int padSegments = Mathf.Max(
				2,
				Mathf.CeilToInt(padWidth / spacing)
			);

			padSegments = Mathf.Min(
				padSegments,
				terrainPoints.Length - 4
			);

			int centerIndex = Mathf.RoundToInt(
				(centerX - localMinX) / spacing
			);

			int start = centerIndex - padSegments / 2;

			start = Mathf.Clamp(
				start,
				1,
				terrainPoints.Length - padSegments - 2
			);

			int end = start + padSegments;

			int middle = start + padSegments / 2;

			float flatHeight = terrainPoints[middle].y;

			// Flatten the platform.
			for (int j = start; j <= end; j++)
			{
				terrainPoints[j].y = flatHeight;
			}

			float actualWidth =
				terrainPoints[end].x -
				terrainPoints[start].x;

			float multiplierProgress = Mathf.InverseLerp(
				terrainWidth * minimumPadWidthFraction,
				terrainWidth * widePadWidthFraction,
				actualWidth
			);

			int multiplier = Mathf.RoundToInt(
				Mathf.Lerp(
					maximumMultiplier,
					minimumMultiplier,
					multiplierProgress
				)
			);

			// Register the generated landing platform.
			zones.Add(new LandingZone
			{
				startIndex = start,
				endIndex = end,
				width = actualWidth,
				multiplier = multiplier
			});

			selectedPads.Add(
				new Vector2(centerX, actualWidth)
			);
		}

		return zones;
	}


    private void DrawTerrain()
    {
        LineRenderer line = GetComponent<LineRenderer>();

        if (line == null)
            line = gameObject.AddComponent<LineRenderer>();

        line.useWorldSpace = false;
        line.loop = false;
        line.positionCount = terrainPoints.Length;

        line.startWidth = lineWidth * verticalScale;
        line.endWidth = lineWidth * verticalScale;

        line.startColor = terrainColor;
        line.endColor = terrainColor;

        line.numCornerVertices = 0;
        line.numCapVertices = 0;
        line.sortingOrder = 0;

        if (terrainMaterial != null)
        {
            line.sharedMaterial = terrainMaterial;
        }
        else
        {
            Shader shader = Shader.Find(
                "Universal Render Pipeline/2D/Sprite-Unlit-Default"
            );

            if (shader == null)
                shader = Shader.Find("Sprites/Default");

            if (shader != null)
                line.material = new Material(shader);
        }

        Vector3[] positions =
            new Vector3[terrainPoints.Length];

        for (int i = 0; i < terrainPoints.Length; i++)
        {
            positions[i] = new Vector3(
                terrainPoints[i].x,
                terrainPoints[i].y,
                0f
            );
        }

        line.SetPositions(positions);
    }

    private void CreateColliders(List<LandingZone> zones)
    {
        int cursor = 0;
        int terrainId = 0;

        foreach (LandingZone zone in zones)
        {
            if (zone.startIndex > cursor)
            {
                CreateEdgeCollider(
                    "Generated_Rock_" + terrainId++,
                    cursor,
                    zone.startIndex,
                    null
                );
            }

            CreateEdgeCollider(
                "Generated_Pad_" + terrainId++,
                zone.startIndex,
                zone.endIndex,
                zone
            );

            cursor = zone.endIndex;
        }

        if (cursor < terrainPoints.Length - 1)
        {
            CreateEdgeCollider(
                "Generated_Rock_" + terrainId,
                cursor,
                terrainPoints.Length - 1,
                null
            );
        }
    }

    private void CreateEdgeCollider(
        string objectName,
        int start,
        int end,
        LandingZone? zone)
    {
        int count = end - start + 1;

        if (count < 2)
            return;

        GameObject segment = new GameObject(
            "Generated_" + objectName
        );

        segment.transform.SetParent(transform, false);

        EdgeCollider2D edge =
            segment.AddComponent<EdgeCollider2D>();

        Vector2[] path = new Vector2[count];

        Array.Copy(
            terrainPoints,
            start,
            path,
            0,
            count
        );

        edge.points = path;


		if (zone.HasValue)
		{
			LandingPad pad =
				segment.AddComponent<LandingPad>();

			pad.Configure(
				zone.Value.width,
				zone.Value.multiplier
			);

			// Create a separate visual line for the platform.
			LineRenderer padLine =
				segment.AddComponent<LineRenderer>();

			padLine.useWorldSpace = false;
			padLine.loop = false;
			padLine.positionCount = count;

			Vector3[] padPositions = new Vector3[count];

			for (int i = 0; i < count; i++)
			{
				padPositions[i] = new Vector3(
					path[i].x,
					path[i].y,
					-0.01f
				);
			}

			padLine.SetPositions(padPositions);

			LineRenderer mainLine =
				GetComponent<LineRenderer>();

			if (mainLine != null)
			{
				padLine.sharedMaterial = mainLine.sharedMaterial;
				padLine.sortingOrder = mainLine.sortingOrder + 1;
			}

			padLine.startWidth = lineWidth * verticalScale * 1.6f;
			padLine.endWidth = lineWidth * verticalScale * 1.6f;

			padLine.startColor = terrainColor;
			padLine.endColor = terrainColor;
		}

    }

    private void CreateLabels(List<LandingZone> zones)
    {
        for (int i = 0; i < zones.Count; i++)
        {
            LandingZone zone = zones[i];

            float centerX = (
                terrainPoints[zone.startIndex].x +
                terrainPoints[zone.endIndex].x
            ) * 0.5f;

            float height = terrainPoints[
                zone.startIndex
            ].y;

            GameObject labelObject = new GameObject(
                "Generated_Label_" + i
            );

            labelObject.transform.SetParent(
                transform,
                false
            );

            labelObject.transform.localPosition =
                new Vector3(
                    centerX,
                    height - labelOffset * verticalScale,
                    -0.1f
                );

            TextMeshPro label =
                labelObject.AddComponent<TextMeshPro>();

            label.text = zone.multiplier + "X";
            label.fontSize = labelFontSize * verticalScale;
            label.alignment = TextAlignmentOptions.Center;
            label.color = terrainColor;
            label.textWrappingMode = TextWrappingModes.NoWrap;

            label.rectTransform.sizeDelta =
                new Vector2(3f * verticalScale,
                            1f * verticalScale);

            MeshRenderer mesh =
                labelObject.GetComponent<MeshRenderer>();

            if (mesh != null)
                mesh.sortingOrder = 5;
        }
    }

    public float GetHeightAt(float worldX)
    {
        if (terrainPoints == null || terrainPoints.Length < 2)
            return transform.position.y;

        Vector3 probe = transform.InverseTransformPoint(
            new Vector3(
                worldX,
                transform.position.y,
                transform.position.z
            )
        );

        float x = Mathf.Clamp(
            probe.x,
            terrainPoints[0].x,
            terrainPoints[terrainPoints.Length - 1].x
        );

        int index = 0;

        while (index < terrainPoints.Length - 2 &&
               x > terrainPoints[index + 1].x)
        {
            index++;
        }

        float t = Mathf.InverseLerp(
            terrainPoints[index].x,
            terrainPoints[index + 1].x,
            x
        );

        float y = Mathf.Lerp(
            terrainPoints[index].y,
            terrainPoints[index + 1].y,
            t
        );

        return transform.TransformPoint(
            new Vector3(x, y, 0f)
        ).y;
    }

    private float RandomRange(float min, float max)
    {
        return Mathf.Lerp(
            min,
            max,
            (float)random.NextDouble()
        );
    }

    private void ClearGeneratedObjects()
    {
        for (int i = transform.childCount - 1; i >= 0; i--)
        {
            Transform child = transform.GetChild(i);

            if (!child.name.StartsWith("Generated_"))
                continue;

            if (Application.isPlaying)
                Destroy(child.gameObject);
            else
                DestroyImmediate(child.gameObject);
        }
    }
}
