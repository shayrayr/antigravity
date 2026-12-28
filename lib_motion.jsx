/**
 * lib_motion.jsx — Reusable Motion Design Academy ExtendScript Library (AE 2025 / ES3)
 *
 * Include via: #include "../09_Reusable_JSX/lib_motion.jsx" (or $.evalFile)
 * Provides:
 * - Composition setup with motion blur & shutter angle
 * - Multi-stop gradient + vignette background builder
 * - Speed & Value Graph temporal easing presets (1D, 2D, 3D)
 * - Reusable overshoot keyframe builder
 * - Native Text Animator + Range Selector builder (char/word, ramp up/down)
 * - Trim Paths shape line builder
 * - Responsive sourceRectAtTime() backing pill builder
 */

var MotionLib = (function () {
  function clampInfluence(val) {
    if (val < 0.1) return 0.1;
    if (val > 100) return 100;
    return val;
  }

  function makeEaseArray(dims, speed, influence) {
    var arr = [];
    var inf = clampInfluence(influence);
    for (var i = 0; i < dims; i++) {
      arr.push(new KeyframeEase(speed, inf));
    }
    return arr;
  }

  /**
   * Apply temporal ease to a single keyframe index (1-based) on any property.
   * Automatically detects spatial vs 1D/2D/3D property dimensions.
   */
  function easeKey(prop, keyIndex, inSpeed, inInf, outSpeed, outInf) {
    var dims = 1;
    if (!prop.isSpatial) {
      var v = prop.keyValue(keyIndex);
      if (v instanceof Array) {
        dims = v.length;
      }
    }
    var easeIn = makeEaseArray(dims, inSpeed, inInf);
    var easeOut = makeEaseArray(dims, outSpeed, outInf);
    prop.setTemporalEaseAtKey(keyIndex, easeIn, easeOut);
  }

  /**
   * Named Graph Editor presets:
   * - "snappy_in": fast launch, silky settle (inInf=88, outInf=33)
   * - "whip_in": extreme whip settle (inInf=95, outInf=20)
   * - "smooth_io": balanced S-curve (inInf=75, outInf=75)
   * - "accel_out": slow start, fast exit (inInf=25, outInf=85)
   * - "editorial_glide": ultra-long luxury deceleration (inInf=96, outInf=15)
   * - "sharp_impact": high-velocity slam into crisp stop (inInf=15, outInf=92)
   */
  function applyPresetCurve(prop, k1, k2, presetName) {
    if (presetName === "whip_in") {
      easeKey(prop, k1, 0, 20, 0, 65);
      easeKey(prop, k2, 0, 95, 0, 20);
    } else if (presetName === "smooth_io") {
      easeKey(prop, k1, 0, 75, 0, 75);
      easeKey(prop, k2, 0, 75, 0, 75);
    } else if (presetName === "accel_out") {
      easeKey(prop, k1, 0, 25, 0, 85);
      easeKey(prop, k2, 0, 25, 0, 85);
    } else if (presetName === "editorial_glide") {
      easeKey(prop, k1, 0, 15, 0, 55);
      easeKey(prop, k2, 0, 96, 0, 15);
    } else if (presetName === "sharp_impact") {
      easeKey(prop, k1, 0, 15, 0, 92);
      easeKey(prop, k2, 0, 45, 0, 15);
    } else {
      // snappy_in default
      easeKey(prop, k1, 0, 33, 0, 50);
      easeKey(prop, k2, 0, 88, 0, 33);
    }
  }

  function setOvershootSequence(prop, tStart, tPeak, tRebound, tSettle, startVal, targetVal, overshootDelta) {
    var peakVal = [];
    var reboundVal = [];
    for (var i = 0; i < targetVal.length; i++) {
      peakVal.push(targetVal[i] + overshootDelta[i]);
      reboundVal.push(targetVal[i] - overshootDelta[i] * 0.35);
    }
    prop.setValueAtTime(tStart, startVal);
    prop.setValueAtTime(tPeak, peakVal);
    prop.setValueAtTime(tRebound, reboundVal);
    prop.setValueAtTime(tSettle, targetVal);
    var n = prop.numKeys;
    easeKey(prop, n - 3, 0, 25, 0, 65);
    easeKey(prop, n - 2, 0, 80, 0, 45);
    easeKey(prop, n - 1, 0, 68, 0, 55);
    easeKey(prop, n,     0, 88, 0, 25);
  }

  function getSpringExpression(amp, freq, decay) {
    var a = typeof amp === "number" ? amp : 0.06;
    var f = typeof freq === "number" ? freq : 3.0;
    var d = typeof decay === "number" ? decay : 6.0;
    return (
      "var n = 0;\n" +
      "if (numKeys > 0) {\n" +
      "  n = nearestKey(time).index;\n" +
      "  if (key(n).time > time) n--;\n" +
      "}\n" +
      "if (n === 0) { value; } else {\n" +
      "  var t = time - key(n).time;\n" +
      "  if (t > 0 && t < 1.2) {\n" +
      "    var v = velocityAtTime(key(n).time - thisComp.frameDuration / 10);\n" +
      "    value + v * " + a + " * Math.sin(t * " + f + " * 2 * Math.PI) / Math.exp(t * " + d + ");\n" +
      "  } else { value; }\n" +
      "}"
    );
  }

  function addExpressionTextAnimator(textLayer, name, propMap, amountExpr, basedOn) {
    var animators = textLayer.property("ADBE Text Properties").property("ADBE Text Animators");
    var anim = animators.addProperty("ADBE Text Animator");
    anim.name = name;
    var props = anim.property("ADBE Text Animator Properties");
    for (var matchName in propMap) {
      if (propMap.hasOwnProperty(matchName)) {
        props.addProperty(matchName).setValue(propMap[matchName]);
      }
    }
    var expSel = anim.property("ADBE Text Selectors").addProperty("ADBE Text Expressible Selector");
    if (typeof basedOn === "number") {
      expSel.property("ADBE Text Range Type2").setValue(basedOn);
    }
    expSel.property("ADBE Text Expressible Amount").expression = amountExpr;
    return anim;
  }

  /**
   * Create composition with professional motion blur settings.
   */
  function setupComp(name, width, height, duration, fps, shutterAngle) {
    var comp = app.project.items.addComp(name, width, height, 1.0, duration, fps);
    comp.motionBlur = true;
    comp.shutterAngle = typeof shutterAngle === "number" ? shutterAngle : 150;
    return comp;
  }

  /**
   * Create a deep gradient background with subtle radial vignette (never flat black).
   */
  function addDepthBackground(comp, topColor, bottomColor, vignetteOpacity) {
    var bg = comp.layers.addSolid(bottomColor, "BG_Gradient", comp.width, comp.height, 1.0, comp.duration);
    var ramp = bg.property("ADBE Effect Parade").addProperty("ADBE Ramp");
    ramp.property("ADBE Ramp-0001").setValue([comp.width * 0.5, 0]);
    ramp.property("ADBE Ramp-0002").setValue(topColor);
    ramp.property("ADBE Ramp-0003").setValue([comp.width * 0.5, comp.height]);
    ramp.property("ADBE Ramp-0004").setValue(bottomColor);

    var vig = comp.layers.addSolid([0, 0, 0], "BG_Vignette", comp.width, comp.height, 1.0, comp.duration);
    var mask = vig.property("ADBE Mask Parade").addProperty("ADBE Mask Atom");
    var shape = new Shape();
    var rx = comp.width * 0.55;
    var ry = comp.height * 0.55;
    var cx = comp.width * 0.5;
    var cy = comp.height * 0.5;
    var k = 0.5522847;
    shape.vertices = [[cx, cy - ry], [cx + rx, cy], [cx, cy + ry], [cx - rx, cy]];
    shape.inTangents = [[-rx * k, 0], [0, -ry * k], [rx * k, 0], [0, ry * k]];
    shape.outTangents = [[rx * k, 0], [0, ry * k], [-rx * k, 0], [0, -ry * k]];
    shape.closed = true;
    mask.property("ADBE Mask Shape").setValue(shape);
    mask.inverted = true;
    mask.property("ADBE Mask Feather").setValue([320, 320]);
    vig.property("ADBE Transform Group").property("ADBE Opacity").setValue(
      typeof vignetteOpacity === "number" ? vignetteOpacity : 45
    );
    return { bg: bg, vignette: vig };
  }

  /**
   * Create editable native TextLayer with clean styling.
   */
  function addText(comp, copy, name, fontSize, fillColor, tracking, justification) {
    var layer = comp.layers.addText(copy);
    layer.name = name;
    layer.motionBlur = true;
    var textProp = layer.property("ADBE Text Properties").property("ADBE Text Document");
    var doc = textProp.value;
    doc.fontSize = fontSize;
    doc.fillColor = fillColor;
    if (typeof tracking === "number") doc.tracking = tracking;
    doc.justification = justification || ParagraphJustification.CENTER_JUSTIFY;
    textProp.setValue(doc);
    return layer;
  }

  /**
   * Add a Trim Paths animated stroke line.
   */
  function addTrimLine(comp, name, startPt, endPt, strokeColor, strokeWidth, startTime, endTime) {
    var shapeLayer = comp.layers.addShape();
    shapeLayer.name = name;
    shapeLayer.motionBlur = true;
    shapeLayer.property("ADBE Transform Group").property("ADBE Position").setValue([0, 0]);
    var grp = shapeLayer.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
    var pathProp = grp.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Group");
    var s = new Shape();
    s.vertices = [startPt, endPt];
    s.closed = false;
    pathProp.property("ADBE Vector Shape").setValue(s);

    var stroke = grp.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Stroke");
    stroke.property("ADBE Vector Stroke Color").setValue(strokeColor);
    stroke.property("ADBE Vector Stroke Width").setValue(strokeWidth);
    stroke.property("ADBE Vector Stroke Line Cap").setValue(2); // Round cap

    var trim = grp.property("ADBE Vectors Group").addProperty("ADBE Vector Filter - Trim");
    var endProp = trim.property("ADBE Vector Trim End");
    endProp.setValueAtTime(startTime, 0);
    endProp.setValueAtTime(endTime, 100);
    applyPresetCurve(endProp, 1, 2, "whip_in");
    return shapeLayer;
  }

  /**
   * Add a glassmorphic rounded UI card (ShapeLayer with translucent fill + crisp edge stroke).
   */
  function addGlassCard(comp, name, width, height, radius, fillColor, fillOpacity, strokeColor, strokeOpacity) {
    var card = comp.layers.addShape();
    card.name = name;
    card.motionBlur = true;
    var grp = card.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
    var rect = grp.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Rect");
    rect.property("ADBE Vector Rect Size").setValue([width, height]);
    rect.property("ADBE Vector Rect Roundness").setValue(radius);

    var fill = grp.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Fill");
    fill.property("ADBE Vector Fill Color").setValue(fillColor || [1, 1, 1, 1]);
    fill.property("ADBE Vector Fill Opacity").setValue(typeof fillOpacity === "number" ? fillOpacity : 16);

    var stroke = grp.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Stroke");
    stroke.property("ADBE Vector Stroke Color").setValue(strokeColor || [1, 1, 1, 1]);
    stroke.property("ADBE Vector Stroke Width").setValue(1.5);
    stroke.property("ADBE Vector Stroke Opacity").setValue(typeof strokeOpacity === "number" ? strokeOpacity : 38);
    return card;
  }

  /**
   * Add a Slider-driven animated counter TextLayer (e.g. "0%" -> "125%").
   */
  function addCounterText(comp, name, suffix, startVal, endVal, tStart, tEnd, fontSize, fillColor) {
    var layer = addText(comp, startVal + (suffix || ""), name, fontSize, fillColor, -10, ParagraphJustification.CENTER_JUSTIFY);
    var sliderFx = layer.property("ADBE Effect Parade").addProperty("ADBE Slider Control");
    sliderFx.name = "Counter_Value";
    var slider = sliderFx.property("ADBE Slider Control-0001");
    slider.setValueAtTime(tStart, startVal);
    slider.setValueAtTime(tEnd, endVal);
    applyPresetCurve(slider, 1, 2, "snappy_in");
    var textProp = layer.property("ADBE Text Properties").property("ADBE Text Document");
    var sfx = suffix ? JSON.stringify(suffix) : '""';
    textProp.expression = 'Math.round(effect("Counter_Value")("Slider")) + ' + sfx + ';';
    return layer;
  }

  return {
    easeKey: easeKey,
    applyPresetCurve: applyPresetCurve,
    setOvershootSequence: setOvershootSequence,
    getSpringExpression: getSpringExpression,
    addExpressionTextAnimator: addExpressionTextAnimator,
    setupComp: setupComp,
    addDepthBackground: addDepthBackground,
    addText: addText,
    addTrimLine: addTrimLine,
    addGlassCard: addGlassCard,
    addCounterText: addCounterText
  };
})();
