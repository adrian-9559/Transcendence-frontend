using TMPro;
using UnityEngine;

[ExecuteAlways]
public class CircularText : MonoBehaviour
{
    [SerializeField] string _text = "BAKE NFT · BAKE NFT · BAKE NFT · ";
    [SerializeField] float _radius = 90.0f;
    [SerializeField] float _rotationSpeed = 25.0f;
    [SerializeField] TMP_FontAsset _font;
    [SerializeField] float _fontSize = 8.0f;
    [SerializeField] Color _color = Color.white;

    bool _dirty = true;

    void OnValidate() => this._dirty = true;
    void OnEnable()   => this._dirty = true;

    void Update()
    {
        if (this._dirty)
        {
            Build();
            this._dirty = false;
        }

        if (Application.isPlaying)
            this.transform.Rotate(0.0f, 0.0f, -this._rotationSpeed * Time.deltaTime);
    }

    void Build()
    {
        for (var i = this.transform.childCount - 1; i >= 0; i--)
        {
            var child = this.transform.GetChild(i).gameObject;
            if (Application.isPlaying) Destroy(child);
            else DestroyImmediate(child);
        }

        if (string.IsNullOrEmpty(this._text)) return;

        var step = 360.0f / this._text.Length;
        for (var i = 0; i < this._text.Length; i++)
        {
            var go = new GameObject(this._text[i].ToString());
            go.transform.SetParent(this.transform, false);
            go.hideFlags = HideFlags.DontSave;

            var tmp = go.AddComponent<TextMeshProUGUI>();
            tmp.text = this._text[i].ToString();
            if (this._font != null) tmp.font = this._font;
            tmp.fontSize = this._fontSize;
            tmp.color = this._color;
            tmp.alignment = TextAlignmentOptions.Center;
            tmp.raycastTarget = false;

            var rt = go.GetComponent<RectTransform>();
            rt.sizeDelta = new Vector2(20.0f, 20.0f);

            var angle = 90.0f - i * step;
            var rad = angle * Mathf.Deg2Rad;
            rt.anchoredPosition = new Vector2(Mathf.Cos(rad) * this._radius, Mathf.Sin(rad) * this._radius);
            rt.localRotation = Quaternion.Euler(0.0f, 0.0f, angle - 90.0f);
        }
    }
}
