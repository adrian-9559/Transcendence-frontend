using System.Collections;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

public class CyberButtonHover : MonoBehaviour, IPointerEnterHandler, IPointerExitHandler, IPointerDownHandler, IPointerUpHandler
{
    [SerializeField] RectTransform _target;
    [SerializeField] Image _glow;
    [SerializeField] float _hoverScaleAdd = 0.06f;
    [SerializeField] float _pressScaleAdd = -0.06f;
    [SerializeField] float _idleGlowAlpha = 0.2f;
    [SerializeField] float _hoverGlowAlpha = 0.55f;
    [SerializeField] float _duration = 0.12f;

    Coroutine _anim;
    float _baseScale;
    float _currentScale;
    float _currentGlow;

    void Start()
    {
        if (this._target == null) this._target = this.GetComponent<RectTransform>();
        this._baseScale = this._target.localScale.x;
        this._currentScale = this._baseScale;
        this._currentGlow = this._idleGlowAlpha;
        SetGlowAlpha(this._idleGlowAlpha);
    }

    public void OnPointerEnter(PointerEventData _) => Animate(this._baseScale + this._hoverScaleAdd, this._hoverGlowAlpha);
    public void OnPointerExit(PointerEventData _)  => Animate(this._baseScale,                       this._idleGlowAlpha);
    public void OnPointerDown(PointerEventData _)  => Animate(this._baseScale + this._pressScaleAdd, this._hoverGlowAlpha);
    public void OnPointerUp(PointerEventData _)    => Animate(this._baseScale + this._hoverScaleAdd, this._hoverGlowAlpha);

    void Animate(float toScale, float toGlow)
    {
        if (this._anim != null) StopCoroutine(this._anim);
        this._anim = StartCoroutine(AnimRoutine(this._currentScale, toScale, this._currentGlow, toGlow));
    }

    IEnumerator AnimRoutine(float fromScale, float toScale, float fromGlow, float toGlow)
    {
        var t = 0.0f;
        while (t < 1.0f)
        {
            t += Time.deltaTime / this._duration;
            this._currentScale = Mathf.Lerp(fromScale, toScale, t);
            this._currentGlow  = Mathf.Lerp(fromGlow,  toGlow,  t);
            var s = this._currentScale;
            this._target.localScale = new Vector3(s, s, 1.0f);
            SetGlowAlpha(this._currentGlow);
            yield return null;
        }
    }

    void SetGlowAlpha(float alpha)
    {
        if (this._glow == null) return;
        var c = this._glow.color;
        this._glow.color = new Color(c.r, c.g, c.b, alpha);
    }
}
