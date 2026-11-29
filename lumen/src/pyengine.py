# LUMEN, moteur Python (scikit-image / SciPy). Même pipeline que le moteur JS, algorithmes de référence.
import json
import numpy as np
from scipy import ndimage as ndi
from skimage import filters, measure, morphology, segmentation, feature, restoration

try:
    from pyodide.ffi import to_js
except ImportError:  # exécution en Python natif (tests)
    def to_js(x, **kw):
        return x


def _channel(rgba, raw, h, w, maxv, ch, minv=0.0):
    if raw is not None:
        return ((raw.reshape(h, w).astype(np.float32) - np.float32(minv)) * np.float32(255.0 / max(maxv - minv, 1e-30))).astype(np.float32)
    a = rgba.reshape(h, w, 4).astype(np.float32)
    if ch == 'r':
        return a[..., 0].copy()
    if ch == 'g':
        return a[..., 1].copy()
    if ch == 'b':
        return a[..., 2].copy()
    return (0.299 * a[..., 0] + 0.587 * a[..., 1] + 0.114 * a[..., 2]).astype(np.float32)


def _rolling_ball(g, radius):
    # même principe qu'ImageJ : on réduit l'image pour garder un calcul rapide
    shrink = max(1, int(radius // 10))
    if shrink > 1:
        hh, ww = (g.shape[0] // shrink) * shrink, (g.shape[1] // shrink) * shrink
        small = g[:hh, :ww].reshape(hh // shrink, shrink, ww // shrink, shrink).mean(axis=(1, 3))
    else:
        small = g
    bg = restoration.rolling_ball(small, radius=max(2, radius / shrink))
    if shrink > 1:
        bg = ndi.zoom(bg, (g.shape[0] / bg.shape[0], g.shape[1] / bg.shape[1]), order=1)
    return bg[:g.shape[0], :g.shape[1]]


def _hist256(g):
    b = np.clip(np.floor(g), 0, 255).astype(np.intp)
    return np.bincount(b.ravel(), minlength=256)[:256]


def run_core(rgba, raw, w, h, maxv, steps, minv=0.0):
    gray = _channel(rgba, raw, h, w, maxv, 'gray', minv)
    meas = gray
    mask = None
    labels = None
    hist = None
    thr = None
    rows = []
    info = {}
    warn = []
    particles = False

    for i, st in enumerate(steps):
        if st.get('on') is False:
            continue
        op = st['op']

        def need():
            if mask is None:
                warn.append('Étape %d : seuillage requis avant' % (i + 1))
                info[i] = 'ignoré'
                return False
            return True

        if op == 'channel':
            gray = _channel(rgba, raw, h, w, maxv, st.get('ch', 'gray'), minv)
            meas = gray
            mask = None
        elif op == 'background':
            r = float(st.get('radius', 40))
            if st.get('method') == 'rolling':
                bg = _rolling_ball(gray, r)
                gray = np.clip(gray - bg, 0, 255).astype(np.float32)
            else:
                bg = filters.gaussian(gray, sigma=r, preserve_range=True)
                gray = np.clip(gray - bg + bg.mean(), 0, 255).astype(np.float32)
            mask = None
        elif op == 'blur':
            gray = filters.gaussian(gray, sigma=float(st.get('sigma', 1)), preserve_range=True).astype(np.float32)
            mask = None
        elif op == 'bc':
            gray = np.clip((gray - 128.0) * float(st.get('c', 1)) + 128.0 + float(st.get('b', 0)), 0, 255).astype(np.float32)
            mask = None
        elif op == 'invert':
            gray = (255.0 - gray).astype(np.float32)
            mask = None
        elif op == 'pycode':
            ns = {'np': np, 'ndi': ndi, 'filters': filters, 'measure': measure, 'morphology': morphology,
                  'segmentation': segmentation, 'feature': feature, 'restoration': restoration}
            try:
                exec(st.get('code', ''), ns)
                fn = ns.get('process')
                if fn is None:
                    raise ValueError('définissez process(gray, mask)')
                out = fn(gray.copy(), None if mask is None else mask.copy())
                outs = out if isinstance(out, tuple) else (out,)
                new_gray, new_mask = None, None
                for o in outs:
                    if o is None:
                        continue
                    o = np.asarray(o)
                    if o.shape != gray.shape:
                        raise ValueError('forme %s au lieu de %s' % (o.shape, gray.shape))
                    if o.dtype == bool:
                        new_mask = o
                    else:
                        new_gray = np.clip(o, 0, 255).astype(np.float32)
                if new_gray is not None:
                    gray = new_gray
                    mask = None
                if new_mask is not None:
                    mask = new_mask
                info[i] = 'code Python exécuté'
            except Exception as e:  # erreur utilisateur : on la remonte sans planter le pipeline
                warn.append('Étape %d (Python) : %s' % (i + 1, e))
                info[i] = 'erreur : %s' % e
        elif op == 'threshold':
            hist = _hist256(gray)
            method = st.get('method', 'otsu')
            objects = st.get('objects', 'bright')
            ref = float(filters.threshold_otsu(gray))
            text = ''
            if method == 'manual':
                t = float(st.get('value', 128)) + 1.0 - 1e-6
            elif method == 'li':
                t = float(filters.threshold_li(gray))
            elif method == 'triangle':
                t = float(filters.threshold_triangle(gray))
            elif method == 'yen':
                t = float(filters.threshold_yen(gray))
            elif method == 'isodata':
                t = float(filters.threshold_isodata(gray))
            elif method in ('adaptive', 'sauvola'):
                t = None
            else:
                t = ref
            if t is None:
                rad = int(max(3, st.get('radius', 25)))
                if method == 'sauvola':
                    loc = filters.threshold_sauvola(gray, window_size=rad | 1)
                    mask = (gray > loc) if objects == 'bright' else (gray <= loc)
                else:
                    loc = filters.gaussian(gray, sigma=rad, preserve_range=True)
                    off = float(st.get('offset', 5))
                    mask = (gray > loc + off) if objects == 'bright' else (gray < loc - off)
                thr = {'t': None, 'otsu': int(round(ref)), 'objects': objects}
                text = 'local'
            else:
                mask = (gray > t) if objects == 'bright' else (gray <= t)
                thr = {'t': int(round(t)), 'otsu': int(round(ref)), 'objects': objects}
                text = 'T = %d (%.1f %%)' % (round(t), 100.0 * mask.mean())
            info[i] = text
        elif op == 'morph':
            if need():
                s = ndi.generate_binary_structure(2, 2)
                n = int(st.get('n', 1))
                mode = st.get('mode', 'open')
                if mode == 'erode':
                    mask = ndi.binary_erosion(mask, s, iterations=n, border_value=1)
                elif mode == 'dilate':
                    mask = ndi.binary_dilation(mask, s, iterations=n)
                elif mode == 'close':
                    mask = ndi.binary_closing(mask, s, iterations=n)
                else:
                    mask = ndi.binary_opening(mask, s, iterations=n)
        elif op == 'stardist':
            # Hors navigateur (script exporté) : bibliothèque StarDist officielle, même modèle pré-entraîné.
            try:
                from stardist.models import StarDist2D
                from csbdeep.utils import normalize as _sdnorm
            except ImportError:
                warn.append('Étape %d : installez stardist et tensorflow (pip install stardist tensorflow)' % (i + 1))
                info[i] = 'ignoré'
                continue
            he = st.get('kind') == 'he'
            _m = StarDist2D.from_pretrained('2D_versatile_he' if he else '2D_versatile_fluo')
            _x = _sdnorm(np.asarray(rgba).reshape(h, w, 4)[..., :3].astype(np.float32), 1, 99.8, axis=(0, 1, 2)) if he else _sdnorm(gray, 1, 99.8)
            _kw = {'nms_thresh': float(st.get('nms', 0.3))}
            if float(st.get('prob', 0)) > 0:
                _kw['prob_thresh'] = float(st['prob'])
            _lab, _ = _m.predict_instances(_x, **_kw)
            from skimage.segmentation import find_boundaries
            mask = (_lab > 0) & ~find_boundaries(_lab, mode='inner', connectivity=2)
            info[i] = '%d noyaux détectés' % int(_lab.max())
        elif op == 'fill':
            if need():
                mask = ndi.binary_fill_holes(mask)
        elif op == 'watershed':
            if need():
                dist = ndi.distance_transform_edt(mask)
                sm = filters.gaussian(dist, sigma=1, preserve_range=True)
                sm[~mask] = 0
                lab0 = measure.label(mask, connectivity=2)
                sep = int(st.get('sep', 4))
                tol = float(st.get('tol', 1))
                pk = feature.peak_local_max(sm, min_distance=sep, threshold_abs=1.5, labels=lab0, exclude_border=False)
                if tol > 0 and len(pk):
                    hm = morphology.h_maxima(sm, tol) > 0
                    pk = np.array([p for p in pk if hm[p[0], p[1]]]) if len(pk) else pk
                markers = np.zeros(mask.shape, dtype=np.int32)
                for k, p in enumerate(pk, start=1):
                    markers[p[0], p[1]] = k
                if len(pk) > 1:
                    ws = segmentation.watershed(-sm, markers, mask=mask, connectivity=2, watershed_line=True)
                    mask = ws > 0
                info[i] = '%d germes' % len(pk)
        elif op == 'analyze':
            if need():
                lab = measure.label(mask, connectivity=2)
                props = measure.regionprops(lab, intensity_image=meas)
                kept = np.zeros(lab.max() + 1, dtype=np.int32)
                rid = 0
                min_a = float(st.get('minArea', 0))
                max_a = float(st.get('maxArea', 0))
                min_c = float(st.get('minCirc', 0))
                for p in props:
                    a = float(p.area)
                    if min_a and a < min_a:
                        continue
                    if max_a and a > max_a:
                        continue
                    y0, x0, y1, x1 = p.bbox
                    if st.get('edges') and (x0 == 0 or y0 == 0 or x1 == w or y1 == h):
                        continue
                    per = float(p.perimeter) if p.perimeter > 0 else 1.0
                    circ = min(1.0, 4.0 * np.pi * a / (per * per))
                    if min_c and circ < min_c:
                        continue
                    rid += 1
                    kept[p.label] = rid
                    cy, cx = p.centroid
                    ang = float(np.degrees(p.orientation) + 90.0) % 180.0
                    mean = float(p.intensity_mean)
                    rows.append({
                        'id': rid, 'x': float(cx) + 0.5, 'y': float(cy) + 0.5, 'area': a, 'perim': per, 'circ': circ,
                        'major': float(p.axis_major_length), 'minor': float(max(p.axis_minor_length, 1e-9)),
                        'ar': float(p.axis_major_length / max(p.axis_minor_length, 1e-9)), 'angle': ang,
                        'mean': mean, 'rawInt': mean * a, 'ed': float(p.equivalent_diameter_area),
                        'bx': int(x0), 'by': int(y0), 'bw': int(x1 - x0), 'bh': int(y1 - y0),
                        'solidity': float(p.solidity), 'ecc': float(p.eccentricity), 'feret': float(p.feret_diameter_max)})
                labels = kept[lab]
                particles = True
                info[i] = '%d particules' % len(rows)

    if hist is None:
        hist = _hist256(gray)
    meta = {'rows': rows, 'thr': thr, 'info': info, 'warn': warn, 'hist': [int(v) for v in hist], 'particles': particles}
    if labels is None:
        labels = np.zeros(gray.shape, dtype=np.int32)
    if mask is None:
        mask = np.zeros(gray.shape, dtype=bool)
    return meta, labels.astype(np.int32), mask.astype(np.uint8), gray.astype(np.float32)


def run_pipeline_js(rgba_js, raw_js, w, h, maxv, steps_json, minv=0.0, rawtype='u16'):
    rgba = np.frombuffer(rgba_js.to_py(), dtype=np.uint8)
    raw = None
    if raw_js is not None:
        raw = np.frombuffer(raw_js.to_py(), dtype=np.float32 if rawtype == 'f32' else np.uint16)
    steps = json.loads(steps_json)
    meta, labels, mask, gray = run_core(rgba, raw, int(w), int(h), float(maxv), steps, float(minv))
    return to_js([json.dumps(meta), labels.ravel(), mask.ravel(), gray.ravel()])
