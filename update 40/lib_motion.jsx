/**
 * lib_motion.jsx — Reusable Motion Design Academy ExtendScript Library (AE 2025 / ES3)
 *
 * Include via: #include "../09_Reusable_JSX/lib_motion.jsx" (or $.evalFile)
 * Provides:
 * - Composition setup with motion blur & shutter angle
 * - Multi-stop gradient + vignette background builder
 * - Speed & Value Graph temporal easing presets (1D, 2D, 3D)
 * - Reusable overshoot keyframe builder
 * - Native Text Animator + Expression Selector builder
 * - Trim Paths shape line builder
 * - Glass card and slider-driven counter builders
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
      easeKey(prop, k1, 0, 20, 0, 15);
      easeKey(prop, k2, 0, 95, 0, 20);
    } else if (presetName === "smooth_io") {
      easeKey(prop, k1, 0, 75, 0, 75);
      easeKey(prop, k2, 0, 75, 0, 75);
    } else if (presetName === "accel_out") {
      easeKey(prop, k1, 0, 25, 0, 85);
      easeKey(prop, k2, 0, 25, 0, 85);
    } else if (presetName === "editorial_glide") {
      easeKey(prop, k1, 0, 15, 0, 20);
      easeKey(prop, k2, 0, 96, 0, 15);
    } else if (presetName === "sharp_impact") {
      easeKey(prop, k1, 0, 15, 0, 92);
      easeKey(prop, k2, 0, 45, 0, 15);
    } else {
      // snappy_in default
      easeKey(prop, k1, 0, 33, 0, 20);
      easeKey(prop, k2, 0, 88, 0, 33);
    }
  }

  function setOvershootSequence(prop, tStart, tPeak, tRebound, tSettle, startVal, targetVal, overshootDelta) {
    function offset(factor) {
      if (!(targetVal instanceof Array)) {
        return targetVal + overshootDelta * factor;
      }
      var out = [];
      for (var i = 0; i < targetVal.length; i++) {
        out.push(targetVal[i] + overshootDelta[i] * factor);
      }
      return out;
    }
    var times = [tStart, tPeak, tRebound, tSettle];
    var values = [startVal, offset(1), offset(-0.35), targetVal];
    var eases = [[25, 20], [80, 45], [68, 55], [88, 25]]; // [inInfluence, outInfluence]
    var i;
    for (i = 0; i < 4; i++) {
      prop.setValueAtTime(times[i], values[i]);
    }
    for (i = 0; i < 4; i++) {
      easeKey(prop, prop.nearestKeyIndex(times[i]), 0, eases[i][0], 0, eases[i][1]);
    }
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
    var sfx = '"' + String(suffix || "").replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
    textProp.expression = 'Math.round(effect("Counter_Value")("Slider")) + ' + sfx + ';';
    return layer;
  }

  /**
   * Add a continuous comp-wide subtle scale push null (zero dead pause).
   */
  function addContinuousPush(comp, startScale, endScale) {
    var push = comp.layers.addNull();
    push.name = "CTRL_Push";
    push.property("ADBE Transform Group").property("ADBE Position").setValue([comp.width * 0.5, comp.height * 0.5]);
    var s0 = typeof startScale === "number" ? startScale : 100;
    var s1 = typeof endScale === "number" ? endScale : 104;
    push.property("ADBE Transform Group").property("ADBE Scale").expression =
      "s = linear(time, 0, thisComp.duration, " + s0 + ", " + s1 + "); [s, s]";
    return push;
  }

  /**
   * Core smooth_titles.jsx engine: Expression Selector with Quint Ease-Out In + Cubic Ease-In Out,
   * per-unit delay, and 180-deg Motion Blur. Zero dead pauses, zero sudden pops.
   */
  function addSmoothTextAnimator(comp, textLayer, opts) {
    comp.motionBlur = true;
    comp.shutterAngle = 180;
    textLayer.motionBlur = true;

    var o = opts || {};
    var basedOn = typeof o.basedOn === "number" ? o.basedOn : 1; // 1=Chars, 3=Words, 4=Lines
    var inStart = typeof o.inStart === "number" ? o.inStart : 0.15;
    var inDur = typeof o.inDur === "number" ? o.inDur : 0.95;
    var outStart = typeof o.outStart === "number" ? o.outStart : 2.35;
    var outDur = typeof o.outDur === "number" ? o.outDur : 0.55;
    var unitDelay = typeof o.unitDelay === "number" ? o.unitDelay : 0.025;
    var exitSign = typeof o.exitSign === "number" ? o.exitSign : -1;

    var anims = textLayer.property("ADBE Text Properties").property("ADBE Text Animators");
    var anim = anims.addProperty("ADBE Text Animator");
    anim.name = o.name || "Smooth_Animator";
    var props = anim.property("ADBE Text Animator Properties");
    var propMap = o.propMap || { "ADBE Text Position 3D": [0, 120, 0] };
    for (var matchName in propMap) {
      if (propMap.hasOwnProperty(matchName)) {
        props.addProperty(matchName).setValue(propMap[matchName]);
      }
    }

    var sel = anim.property("ADBE Text Selectors").addProperty("ADBE Text Expressible Selector");
    sel.property("ADBE Text Range Type2").setValue(basedOn);

    var outTerm = (typeof o.outStart === "number")
      ? ("b = Math.min(Math.max((time - " + outStart + " - d) / " + outDur + ", 0), 1);\n" +
         "v = 100 * Math.pow(1 - a, 5) " + (exitSign < 0 ? "- " : "+ ") + "100 * Math.pow(b, 3);\n")
      : ("v = 100 * Math.pow(1 - a, 5);\n");

    sel.property("ADBE Text Expressible Amount").expression =
      "d = (textIndex - 1) * " + unitDelay + ";\n" +
      "a = Math.min(Math.max((time - " + inStart + " - d) / " + inDur + ", 0), 1);\n" +
      outTerm +
      "[v, v, v]";
    return anim;
  }

  /**
   * L01 Reusable 1: Characters masked rise with Quint Ease-Out + Cubic Ease-In (smooth_titles.jsx engine).
   */
  function animateCharsMaskedRise(comp, textLayer, parentCtrl, tStart, tEnd, riseY, overshootY, tOutStart, tOutEnd) {
    var r = textLayer.sourceRectAtTime(0, false);
    var lineH = r.height * 0.52;
    var x0 = r.left - 50, x1 = r.left + r.width + 50;
    // Two fixed masks on the text layer (one per line) so letters rise cleanly inside their own window
    var y1a = r.top - 6, y1b = r.top + lineH + 4;
    var y2a = r.top + r.height - lineH - 4, y2b = r.top + r.height + 6;
    var rects = [[x0, y1a, x1, y1b], [x0, y2a, x1, y2b]];
    for (var i = 0; i < rects.length; i++) {
      var s = new Shape();
      s.vertices = [[rects[i][0], rects[i][1]], [rects[i][2], rects[i][1]], [rects[i][2], rects[i][3]], [rects[i][0], rects[i][3]]];
      s.closed = true;
      textLayer.property("ADBE Mask Parade").addProperty("ADBE Mask Atom").property("ADBE Mask Shape").setValue(s);
    }

    return addSmoothTextAnimator(comp, textLayer, {
      name: "Smooth_Char_Rise",
      basedOn: 1,
      inStart: tStart,
      inDur: Math.max(0.4, (tEnd - tStart)),
      outStart: tOutStart,
      outDur: (typeof tOutStart === "number" && typeof tOutEnd === "number") ? (tOutEnd - tOutStart) : 0.50,
      unitDelay: 0.025,
      exitSign: -1,
      propMap: { "ADBE Text Position 3D": [0, riseY || 110, 0] }
    });
  }

  /**
   * L01 Reusable 2: Words smooth Quint scale snap (128% -> 100%) centered per Word + smooth accent word.
   */
  function animateWordsSnapAccent(comp, textLayer, tStart, tEnd, startScale, accentWordIdx, accentColor, accentTime, tOutStart, tOutEnd) {
    var moreOpts = textLayer.property("ADBE Text Properties").property("ADBE Text More Options");
    moreOpts.property("ADBE Text Anchor Point Option").setValue(2); // 2 = Word
    moreOpts.property("ADBE Text Anchor Point Align").setValue([0, -28]);

    var sc = startScale || 128;
    addSmoothTextAnimator(comp, textLayer, {
      name: "Smooth_Word_Snap",
      basedOn: 3,
      inStart: tStart,
      inDur: Math.max(0.4, (tEnd - tStart)),
      outStart: tOutStart,
      outDur: (typeof tOutStart === "number" && typeof tOutEnd === "number") ? (tOutEnd - tOutStart) : 0.50,
      unitDelay: 0.11,
      exitSign: 1,
      propMap: { "ADBE Text Scale 3D": [sc, sc, 100], "ADBE Text Opacity": 0 }
    });

    if (typeof accentWordIdx === "number") {
      var anims = textLayer.property("ADBE Text Properties").property("ADBE Text Animators");
      var aAcc = anims.addProperty("ADBE Text Animator");
      aAcc.name = "Smooth_Word_Accent";
      var at = typeof accentTime === "number" ? accentTime : (tEnd + 0.08);
      var accScale = aAcc.property("ADBE Text Animator Properties").addProperty("ADBE Text Scale 3D");
      accScale.setValueAtTime(at, [100, 100, 100]);
      accScale.setValueAtTime(at + 0.22, [112, 112, 100]);
      accScale.setValueAtTime(at + 0.55, [100, 100, 100]);
      applyPresetCurve(accScale, 1, 2, "smooth_io");
      applyPresetCurve(accScale, 2, 3, "editorial_glide");

      var accCol = aAcc.property("ADBE Text Animator Properties").addProperty("ADBE Text Fill Color");
      accCol.setValueAtTime(at, [0.96, 0.97, 0.99, 1]);
      accCol.setValueAtTime(at + 0.25, accentColor || [1.0, 0.75, 0.2, 1]);

      var sAcc = aAcc.property("ADBE Text Selectors").addProperty("ADBE Text Selector");
      var advAcc = sAcc.property("ADBE Text Range Advanced");
      advAcc.property("ADBE Text Range Units").setValue(2);
      advAcc.property("ADBE Text Range Type2").setValue(3);
      sAcc.property("ADBE Text Index Start").setValue(accentWordIdx);
      sAcc.property("ADBE Text Index End").setValue(accentWordIdx + 1);
    }
  }

  /**
   * L01 Reusable 3: 2-line opposite-side Quint Ease-Out slide in & opposite-side Cubic Ease-In exit.
   */
  function animateLinesOppositeSlide(comp, textLayer, tStart, tEnd, slideX, lineStagger, tOutStart, tOutEnd) {
    comp.motionBlur = true;
    comp.shutterAngle = 180;
    textLayer.motionBlur = true;
    var dx = slideX || 460;
    var stag = typeof lineStagger === "number" ? lineStagger : 0.14;
    var inDur = Math.max(0.4, tEnd - tStart);
    var outDur = (typeof tOutStart === "number" && typeof tOutEnd === "number") ? (tOutEnd - tOutStart) : 0.50;
    var anims = textLayer.property("ADBE Text Properties").property("ADBE Text Animators");

    function addLine(name, lineIdx, xOffset, sT, oT) {
      var anim = anims.addProperty("ADBE Text Animator");
      anim.name = name;
      anim.property("ADBE Text Animator Properties").addProperty("ADBE Text Position 3D").setValue([xOffset, 0, 0]);
      anim.property("ADBE Text Animator Properties").addProperty("ADBE Text Opacity").setValue(0);
      var sel = anim.property("ADBE Text Selectors").addProperty("ADBE Text Expressible Selector");
      sel.property("ADBE Text Range Type2").setValue(4); // Lines
      var outExpr = (typeof oT === "number")
        ? ("b = Math.min(Math.max((time - " + oT + ") / " + outDur + ", 0), 1);\n" +
           "v = 100 * Math.pow(1 - a, 5) + 100 * Math.pow(b, 3);\n")
        : ("v = 100 * Math.pow(1 - a, 5);\n");
      sel.property("ADBE Text Expressible Amount").expression =
        "if (textIndex !== " + (lineIdx + 1) + ") { [0, 0, 0]; } else {\n" +
        "  a = Math.min(Math.max((time - " + sT + ") / " + inDur + ", 0), 1);\n" +
        "  " + outExpr +
        "  [v, v, v];\n" +
        "}";
    }

    addLine("Smooth_Line1_Left", 0, -dx, tStart, tOutStart);
    addLine("Smooth_Line2_Right", 1, dx, tStart + stag, (typeof tOutStart === "number") ? (tOutStart + 0.06) : null);
  }

  /**
   * Approved L01 Standard (4s, 1080x1920, 30fps, SIZE=150, LINE=190, CTRL_Push 100->104%).
   * Creates one TextLayer per word with Anchor Point centered on each word.
   */
  function buildSmoothTitleComp(compName, badgeText, words, accentIdx, opts) {
    var o = opts || {};
    var W = o.width || 1080, H = o.height || 1920, DUR = o.duration || 4.0, FPS = o.fps || 30;
    var SIZE = o.fontSize || 150, LINE = o.lineSpacing || 190, FONT = o.font || "Montserrat-ExtraBold";
    var comp = setupComp(compName, W, H, DUR, FPS, 180);
    addDepthBackground(comp, [0.055, 0.075, 0.125], [0.015, 0.02, 0.035], 50);
    var push = addContinuousPush(comp, 100, 104);

    if (badgeText) {
      var badge = addText(comp, badgeText, "UI_Version_Badge", 24, [0.55, 0.78, 1.0], 130, ParagraphJustification.CENTER_JUSTIFY);
      var bDoc = badge.property("ADBE Text Properties").property("ADBE Text Document").value;
      bDoc.font = FONT;
      badge.property("ADBE Text Properties").property("ADBE Text Document").setValue(bDoc);
      badge.property("ADBE Transform Group").property("ADBE Position").setValue([W * 0.5, 200]);
      badge.motionBlur = false;
    }

    var wordList = words || ["CRAFTING", "MOTION", "WITH", "PURPOSE"];
    var acc = typeof accentIdx === "number" ? accentIdx : (wordList.length - 1);
    var layers = [];
    for (var i = 0; i < wordList.length; i++) {
      var layer = comp.layers.addText(wordList[i]);
      var src = layer.property("ADBE Text Properties").property("ADBE Text Document");
      var doc = src.value;
      doc.resetCharStyle();
      doc.font = FONT;
      doc.fontSize = SIZE;
      doc.applyFill = true;
      doc.fillColor = (i === acc) ? [1, 0.75, 0.2] : [0.96, 0.97, 0.98];
      doc.justification = ParagraphJustification.CENTER_JUSTIFY;
      src.setValue(doc);
      layer.name = "TXT_" + wordList[i];
      layer.motionBlur = true;

      var r = layer.sourceRectAtTime(0, false);
      layer.property("ADBE Transform Group").property("ADBE Anchor Point").setValue([
        r.left + r.width * 0.5,
        r.top + r.height * 0.5
      ]);
      var y = H * 0.5 + (i - (wordList.length - 1) / 2) * LINE;
      layer.property("ADBE Transform Group").property("ADBE Position").setValue([W * 0.5, y]);
      layer.parent = push;
      layers.push({ layer: layer, rect: r });
    }

  return { comp: comp, push: push, layers: layers, fontSize: SIZE };
  }

  /**
   * Approved Characters 4s: Fixed mask on layer + rise > mask height (SIZE*1.45), Quint in + Cubic out.
   */
  function animateCharsMaskedRise4s(comp, layer, rect, index, fontSize) {
    var sz = fontSize || 150;
    var x0 = rect.left - 45, x1 = rect.left + rect.width + 45;
    var y0 = rect.top - 8, y1 = rect.top + rect.height + 8;
    var shape = new Shape();
    shape.vertices = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    shape.closed = true;
    layer.property("ADBE Mask Parade").addProperty("ADBE Mask Atom").property("ADBE Mask Shape").setValue(shape);

    return addSmoothTextAnimator(comp, layer, {
      name: "Smooth_Char_Rise",
      basedOn: 1,
      inStart: 0.12 + index * 0.12,
      inDur: 0.90,
      outStart: 2.85 + index * 0.06,
      outDur: 0.55,
      unitDelay: 0.024,
      exitSign: -1,
      propMap: { "ADBE Text Position 3D": [0, sz * 1.45, 0] }
    });
  }

  /**
   * Approved Words 4s: Separate TextLayer per word, anchor centered, scales the LAYER (not letters).
   */
  function animateWordLayerScale4s(layer, index) {
    var inStart = 0.12 + index * 0.14;
    var inDur = 0.85;
    var outStart = 2.85 + index * 0.07;
    var outDur = 0.55;
    layer.property("ADBE Transform Group").property("ADBE Scale").expression =
      "a = Math.min(Math.max((time - " + inStart + ") / " + inDur + ", 0), 1);\n" +
      "b = Math.min(Math.max((time - " + outStart + ") / " + outDur + ", 0), 1);\n" +
      "s = 100 + 26 * Math.pow(1 - a, 5) - 20 * Math.pow(b, 3);\n" +
      "[s, s]";
    layer.property("ADBE Transform Group").property("ADBE Opacity").expression =
      "a = Math.min(Math.max((time - " + inStart + ") / " + (inDur * 0.65) + ", 0), 1);\n" +
      "b = Math.min(Math.max((time - " + outStart + ") / " + outDur + ", 0), 1);\n" +
      "100 * (1 - Math.pow(1 - a, 5)) * (1 - Math.pow(b, 3))";
  }

  /**
   * Approved Lines 4s: Alternating +/-1100px opposite-side Quint slide in & Cubic slide out.
   */
  function animateLinesOppositeSlide4s(comp, layer, index) {
    var dir = (index % 2 === 0) ? -1100 : 1100;
    return addSmoothTextAnimator(comp, layer, {
      name: "Smooth_Line_Slide",
      basedOn: 4,
      inStart: 0.12 + index * 0.12,
      inDur: 0.90,
      outStart: 2.85 + index * 0.07,
      outDur: 0.55,
      unitDelay: 0.0,
      exitSign: 1,
      propMap: { "ADBE Text Position 3D": [dir, 0, 0], "ADBE Text Opacity": 0 }
    });
  }

  /**
   * Approved Level 2 Style A: Framed Header Title (line stretch -> frame open -> masked text rise -> reverse exit).
   * Parameters: comp, textStr, accentColor, fontSize, duration, opts
   */
  function addFramedHeaderTitle(comp, textStr, accentColor, fontSize, duration, opts) {
    var o = opts || {};
    var W = comp.width, H = comp.height;
    var dur = typeof duration === "number" ? duration : comp.duration;
    var sz = typeof fontSize === "number" ? fontSize : 112;
    var strokeW = typeof o.strokeWidth === "number" ? o.strokeWidth : 18;
    var col = accentColor || [1.0, 0.72, 0.0, 1.0];
    var fontName = o.font || "Montserrat-ExtraBold";
    var parentCtrl = o.parentCtrl || null;

    var txt = comp.layers.addText(textStr || "HEADER");
    txt.name = "TXT_" + (textStr || "HEADER").replace(/\s+/g, "_");
    txt.motionBlur = true;
    var tProp = txt.property("ADBE Text Properties").property("ADBE Text Document");
    var tDoc = tProp.value;
    tDoc.resetCharStyle();
    tDoc.font = fontName;
    tDoc.fontSize = sz;
    tDoc.tracking = typeof o.tracking === "number" ? o.tracking : 60;
    tDoc.applyFill = true;
    tDoc.fillColor = o.textColor || [0.96, 0.97, 0.98];
    tDoc.justification = ParagraphJustification.CENTER_JUSTIFY;
    tProp.setValue(tDoc);

    var r = txt.sourceRectAtTime(0, false);
    var boxW = o.boxWidth || Math.round(r.width + sz * 1.6);
    var boxH = o.boxHeight || Math.round(r.height + sz * 1.15);

    var frameLayer = comp.layers.addShape();
    frameLayer.name = "GEO_Header_Frame";
    frameLayer.motionBlur = true;
    frameLayer.property("ADBE Transform Group").property("ADBE Position").setValue([W * 0.5, H * 0.5]);
    if (parentCtrl) frameLayer.parent = parentCtrl;

    var fGrp = frameLayer.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
    var fRect = fGrp.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Rect");
    var outStart = Math.max(1.8, dur - 0.82);
    fRect.property("ADBE Vector Rect Size").expression =
      "wIn = Math.min(Math.max((time - 0.10) / 0.38, 0), 1);\n" +
      "wOut = Math.min(Math.max((time - " + (outStart + 0.24) + ") / 0.40, 0), 1);\n" +
      "w = " + boxW + " * (1 - Math.pow(1 - wIn, 5)) * (1 - Math.pow(wOut, 3));\n" +
      "hIn = Math.min(Math.max((time - 0.28) / 0.50, 0), 1);\n" +
      "hOut = Math.min(Math.max((time - " + outStart + ") / 0.38, 0), 1);\n" +
      "hBase = (w > 4) ? " + strokeW + " : 0;\n" +
      "h = hBase + (" + (boxH - strokeW) + ") * (1 - Math.pow(1 - hIn, 5)) * (1 - Math.pow(hOut, 3));\n" +
      "[w, h]";

    var fStroke = fGrp.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Stroke");
    fStroke.property("ADBE Vector Stroke Color").setValue(col);
    fStroke.property("ADBE Vector Stroke Width").setValue(strokeW);
    fStroke.property("ADBE Vector Stroke Opacity").expression =
      "(time >= 0.10 && time <= " + (outStart + 0.64) + ") ? 100 : 0";

    var matteLayer = comp.layers.addShape();
    matteLayer.name = "MATTE_Header_Box";
    matteLayer.property("ADBE Transform Group").property("ADBE Position").setValue([W * 0.5, H * 0.5]);
    if (parentCtrl) matteLayer.parent = parentCtrl;
    var mGrp = matteLayer.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
    var mRect = mGrp.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Rect");
    mRect.property("ADBE Vector Rect Size").expression =
      "sz = thisComp.layer(\"GEO_Header_Frame\").content(\"Group 1\").content(\"Rectangle Path 1\").size;\n" +
      "[Math.max(0, sz[0] - " + (strokeW * 2) + "), Math.max(0, sz[1] - " + (strokeW * 2) + ")]";
    var mFill = mGrp.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Fill");
    mFill.property("ADBE Vector Fill Color").setValue([1, 1, 1, 1]);

    txt.moveBefore(matteLayer);
    matteLayer.moveBefore(txt);
    txt.property("ADBE Transform Group").property("ADBE Anchor Point").setValue([r.left + r.width * 0.5, r.top + r.height * 0.5]);
    txt.property("ADBE Transform Group").property("ADBE Position").setValue([W * 0.5, H * 0.5]);
    if (parentCtrl) txt.parent = parentCtrl;
    txt.setTrackMatte(matteLayer, TrackMatteType.ALPHA);

    addSmoothTextAnimator(comp, txt, {
      name: "Smooth_Header_Text",
      basedOn: 1,
      inStart: 0.41,
      inDur: 0.72,
      outStart: outStart - 0.46,
      outDur: 0.45,
      unitDelay: 0.025,
      exitSign: -1,
      propMap: { "ADBE Text Position 3D": [0, Math.round(sz * 1.35), 0] }
    });

    return { frame: frameLayer, matte: matteLayer, text: txt };
  }

  /**
   * Approved Level 2 Style B: Staggered Fitted Bars (+20% size: 130px, 198px gap, 4f stagger, Track Matte).
   * Parameters: comp, lines, barColor, textColor, fontSize, opts
   */
  function addStaggeredBarsTitle(comp, lines, barColor, textColor, fontSize, opts) {
    var o = opts || {};
    var W = comp.width, H = comp.height;
    var dur = typeof o.duration === "number" ? o.duration : comp.duration;
    var sz = typeof fontSize === "number" ? fontSize : 130;
    var lineGap = o.lineGap || Math.round(sz * 1.52);
    var stagger = (typeof o.staggerFrames === "number" ? o.staggerFrames : 4) / comp.frameRate;
    var fontName = o.font || "Montserrat-ExtraBold";
    var bCol = barColor || [0.96, 0.97, 0.99, 1];
    var tCol = textColor || [0.04, 0.05, 0.08];
    var parentCtrl = o.parentCtrl || null;
    var words = lines || ["BOLD", "MINIMAL", "TITLES"];
    var results = [];

    for (var i = 0; i < words.length; i++) {
      var y = H * 0.5 + (i - (words.length - 1) / 2) * lineGap;
      var revIdx = words.length - 1 - i;

      var txt = comp.layers.addText(words[i]);
      txt.name = "TXT_" + words[i].replace(/\s+/g, "_");
      txt.motionBlur = true;
      var tProp = txt.property("ADBE Text Properties").property("ADBE Text Document");
      var tDoc = tProp.value;
      tDoc.resetCharStyle();
      tDoc.font = fontName;
      tDoc.fontSize = sz;
      tDoc.tracking = typeof o.tracking === "number" ? o.tracking : 20;
      tDoc.applyFill = true;
      tDoc.fillColor = tCol;
      tDoc.justification = ParagraphJustification.CENTER_JUSTIFY;
      tProp.setValue(tDoc);

      var r = txt.sourceRectAtTime(0, false);
      var barW = Math.round(r.width + sz * 1.02);
      var barH = Math.round(r.height + sz * 0.50);
      var barInStart = 0.12 + i * stagger;
      var barOutStart = Math.max(2.0, dur - 1.05) + revIdx * 0.11;

      var bar = comp.layers.addShape();
      bar.name = "GEO_Bar_" + i;
      bar.motionBlur = true;
      bar.property("ADBE Transform Group").property("ADBE Position").setValue([W * 0.5, y]);
      if (parentCtrl) bar.parent = parentCtrl;
      var bGrp = bar.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
      var bRect = bGrp.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Rect");
      bRect.property("ADBE Vector Rect Size").expression =
        "a = Math.min(Math.max((time - " + barInStart + ") / 0.60, 0), 1);\n" +
        "b = Math.min(Math.max((time - " + barOutStart + ") / 0.45, 0), 1);\n" +
        "w = " + barW + " * (1 - Math.pow(1 - a, 5)) * (1 - Math.pow(b, 3));\n" +
        "[w, " + barH + "]";
      var bFill = bGrp.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Fill");
      bFill.property("ADBE Vector Fill Color").setValue(bCol);
      bFill.property("ADBE Vector Fill Opacity").expression =
        "(time >= " + barInStart + " && time <= " + (barOutStart + 0.46) + ") ? 100 : 0";

      var matte = comp.layers.addShape();
      matte.name = "MATTE_Bar_" + i;
      matte.property("ADBE Transform Group").property("ADBE Position").setValue([W * 0.5, y]);
      if (parentCtrl) matte.parent = parentCtrl;
      var mGrp = matte.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
      var mRect = mGrp.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Rect");
      mRect.property("ADBE Vector Rect Size").expression =
        "thisComp.layer(\"GEO_Bar_" + i + "\").content(\"Group 1\").content(\"Rectangle Path 1\").size";
      var mFill = mGrp.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Fill");
      mFill.property("ADBE Vector Fill Color").setValue([1, 1, 1, 1]);

      txt.moveBefore(bar);
      matte.moveBefore(txt);
      txt.property("ADBE Transform Group").property("ADBE Anchor Point").setValue([r.left + r.width * 0.5, r.top + r.height * 0.5]);
      txt.property("ADBE Transform Group").property("ADBE Position").setValue([W * 0.5, y]);
      if (parentCtrl) txt.parent = parentCtrl;
      txt.setTrackMatte(matte, TrackMatteType.ALPHA);

      addSmoothTextAnimator(comp, txt, {
        name: "Smooth_BarText_" + i,
        basedOn: 1,
        inStart: barInStart + stagger,
        inDur: 0.65,
        outStart: barOutStart - 0.43 - revIdx * 0.02,
        outDur: 0.40,
        unitDelay: 0.022,
        exitSign: -1,
        propMap: { "ADBE Text Position 3D": [0, Math.round(barH * 1.15), 0] }
      });

      results.push({ bar: bar, matte: matte, text: txt });
    }
    return results;
  }

  /**
   * Approved Level 2 Style C: Two tilted (-7 deg) offset bars from opposite sides + masked subhead.
   */
  function addTiltedBarsTitle(comp, topText, bottomText, subText, topColor, bottomColor, opts) {
    var o = opts || {};
    var W = comp.width, H = comp.height;
    var ANGLE = typeof o.angle === "number" ? o.angle : -7;
    var STAGGER = 4 / comp.frameRate;
    var FONT = o.font || "Montserrat-ExtraBold";
    var parentCtrl = o.parentCtrl || null;

    var items = [
      { text: topText || "FAST &", pos: [W * 0.5 - 65, H * 0.5 - 82], barColor: topColor || [1.0, 0.72, 0.0, 1.0], fromDir: -1, barIn: 0.12, barOut: 3.05, txtOut: 2.68 },
      { text: bottomText || "CLEAN", pos: [W * 0.5 + 65, H * 0.5 + 82], barColor: bottomColor || [0.96, 0.97, 0.99, 1.0], fromDir: 1, barIn: 0.12 + STAGGER, barOut: 2.92, txtOut: 2.58 }
    ];

    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var txt = comp.layers.addText(it.text);
      txt.name = "TXT_Tilted_" + i;
      txt.motionBlur = true;
      var tProp = txt.property("ADBE Text Properties").property("ADBE Text Document");
      var tDoc = tProp.value;
      tDoc.resetCharStyle();
      tDoc.font = FONT;
      tDoc.fontSize = o.fontSize || 112;
      tDoc.tracking = 20;
      tDoc.applyFill = true;
      tDoc.fillColor = o.textColor || [0.04, 0.05, 0.08];
      tDoc.justification = ParagraphJustification.CENTER_JUSTIFY;
      tProp.setValue(tDoc);

      var r = txt.sourceRectAtTime(0, false);
      var barW = Math.round(r.width + 120);
      var barH = Math.round(r.height + 54);

      var bar = comp.layers.addShape();
      bar.name = "GEO_TiltedBar_" + i;
      bar.motionBlur = true;
      bar.property("ADBE Transform Group").property("ADBE Position").setValue(it.pos);
      bar.property("ADBE Transform Group").property("ADBE Rotate Z").setValue(ANGLE);
      if (parentCtrl) bar.parent = parentCtrl;
      var bGrp = bar.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
      var bRect = bGrp.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Rect");
      bRect.property("ADBE Vector Rect Size").expression =
        "a = Math.min(Math.max((time - " + it.barIn + ") / 0.60, 0), 1);\n" +
        "b = Math.min(Math.max((time - " + it.barOut + ") / 0.45, 0), 1);\n" +
        "w = " + barW + " * (1 - Math.pow(1 - a, 5)) * (1 - Math.pow(b, 3));\n" +
        "[w, " + barH + "]";
      bRect.property("ADBE Vector Rect Position").expression =
        "w = content(\"Rectangle Path 1\").size[0];\n" +
        "[(" + it.fromDir + ") * (" + barW + " - w) * 0.5, 0]";
      var bFill = bGrp.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Fill");
      bFill.property("ADBE Vector Fill Color").setValue(it.barColor);
      bFill.property("ADBE Vector Fill Opacity").expression =
        "(time >= " + it.barIn + " && time <= " + (it.barOut + 0.46) + ") ? 100 : 0";

      var matte = comp.layers.addShape();
      matte.name = "MATTE_TiltedBar_" + i;
      matte.property("ADBE Transform Group").property("ADBE Position").setValue(it.pos);
      matte.property("ADBE Transform Group").property("ADBE Rotate Z").setValue(ANGLE);
      if (parentCtrl) matte.parent = parentCtrl;
      var mGrp = matte.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
      var mRect = mGrp.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Rect");
      mRect.property("ADBE Vector Rect Size").expression =
        "thisComp.layer(\"GEO_TiltedBar_" + i + "\").content(\"Group 1\").content(\"Rectangle Path 1\").size";
      mRect.property("ADBE Vector Rect Position").expression =
        "thisComp.layer(\"GEO_TiltedBar_" + i + "\").content(\"Group 1\").content(\"Rectangle Path 1\").position";
      var mFill = mGrp.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Fill");
      mFill.property("ADBE Vector Fill Color").setValue([1, 1, 1, 1]);

      txt.moveBefore(bar);
      matte.moveBefore(txt);
      txt.property("ADBE Transform Group").property("ADBE Anchor Point").setValue([r.left + r.width * 0.5, r.top + r.height * 0.5]);
      txt.property("ADBE Transform Group").property("ADBE Position").setValue(it.pos);
      txt.property("ADBE Transform Group").property("ADBE Rotate Z").setValue(ANGLE);
      if (parentCtrl) txt.parent = parentCtrl;
      txt.setTrackMatte(matte, TrackMatteType.ALPHA);

      addSmoothTextAnimator(comp, txt, {
        name: "Smooth_TiltedText_" + i,
        basedOn: 1,
        inStart: it.barIn + STAGGER,
        inDur: 0.65,
        outStart: it.txtOut,
        outDur: 0.40,
        unitDelay: 0.022,
        exitSign: -1,
        propMap: { "ADBE Text Position 3D": [0, Math.round(barH * 1.15), 0] }
      });
    }

    if (subText) {
      var sub = comp.layers.addText(subText);
      sub.name = "TXT_" + subText.replace(/\s+/g, "_");
      var sProp = sub.property("ADBE Text Properties").property("ADBE Text Document");
      var sDoc = sProp.value;
      sDoc.resetCharStyle();
      sDoc.font = FONT;
      sDoc.fontSize = 68;
      sDoc.tracking = 20;
      sDoc.applyFill = true;
      sDoc.fillColor = [0.88, 0.91, 0.96];
      sDoc.justification = ParagraphJustification.CENTER_JUSTIFY;
      sProp.setValue(sDoc);

      var sr = sub.sourceRectAtTime(0, false);
      var sx0 = sr.left - 30, sx1 = sr.left + sr.width + 30;
      var sy0 = sr.top - 8, sy1 = sr.top + sr.height + 8;
      var sShape = new Shape();
      sShape.vertices = [[sx0, sy0], [sx1, sy0], [sx1, sy1], [sx0, sy1]];
      sShape.closed = true;
      sub.property("ADBE Mask Parade").addProperty("ADBE Mask Atom").property("ADBE Mask Shape").setValue(sShape);

      sub.property("ADBE Transform Group").property("ADBE Anchor Point").setValue([sr.left + sr.width * 0.5, sr.top + sr.height * 0.5]);
      sub.property("ADBE Transform Group").property("ADBE Position").setValue([W * 0.5 + 45, H * 0.5 + 235]);
      sub.property("ADBE Transform Group").property("ADBE Rotate Z").setValue(ANGLE);
      if (parentCtrl) sub.parent = parentCtrl;

      // Entry: masked rise + fade + gentle tracking (60 -> 20), NO motion blur
      addSmoothTextAnimator(comp, sub, {
        name: "Smooth_Sub_In",
        basedOn: 1,
        inStart: 0.62,
        inDur: 0.70,
        outStart: null,
        unitDelay: 0.015,
        propMap: { "ADBE Text Position 3D": [0, 95, 0], "ADBE Text Tracking Amount": 40, "ADBE Text Opacity": 0 }
      });
      // Exit: reverse masked drop + fade, NO tracking spread
      var sAnim = sub.property("ADBE Text Properties").property("ADBE Text Animators").addProperty("ADBE Text Animator");
      sAnim.name = "Smooth_Sub_Out";
      sAnim.property("ADBE Text Animator Properties").addProperty("ADBE Text Position 3D").setValue([0, 95, 0]);
      sAnim.property("ADBE Text Animator Properties").addProperty("ADBE Text Opacity").setValue(0);
      var sSel = sAnim.property("ADBE Text Selectors").addProperty("ADBE Text Expressible Selector");
      sSel.property("ADBE Text Range Type2").setValue(1);
      sSel.property("ADBE Text Expressible Amount").expression =
        "d = (textIndex - 1) * 0.015;\n" +
        "b = Math.min(Math.max((time - 2.45 - d) / 0.40, 0), 1);\n" +
        "v = 100 * Math.pow(b, 3);\n" +
        "[v, v, v]";

      // Disable motion blur on subhead (addSmoothTextAnimator sets comp.motionBlur=true, so set sub.motionBlur=false AFTER)
      sub.motionBlur = false;
    }
  }

  /**
   * Approved Level 3 Morph Helper: returns ES3 expression snippet eio(t) for smooth ease-in-out morphs.
   * Use power=3 (Cubic, responsive) for fast transitions, power=5 (Quintic) for heavy luxury morphs.
   */
  function getEaseInOutSnippet(power) {
    var p = (power === 5) ? 5 : 3;
    var mul = (p === 5) ? 16 : 4;
    return "function eio(t){ return (t < 0.5) ? " + mul + " * Math.pow(t, " + p + ") : 1 - Math.pow(-2 * t + 2, " + p + ") / 2; }\n";
  }

  /**
   * Approved Level 4 Beat-Sync Helper: creates a Null whose Scale pulses 100 -> (100+amount) -> 100
   * starting preFrames before each beat so peak lands on the exact beat frame.
   */
  function addBeatPulseNull(comp, name, beatFrames, parentCtrl, opts) {
    opts = opts || {};
    var fps = comp.frameRate || 30;
    var amount = (typeof opts.amount === "number") ? opts.amount : 4;
    var preF = (typeof opts.preFrames === "number") ? opts.preFrames : 3;
    var postF = (typeof opts.postFrames === "number") ? opts.postFrames : 9;
    var n = comp.layers.addNull();
    n.name = name || "CTRL_Beat_Pulse";
    n.property("ADBE Transform Group").property("ADBE Position").setValue([comp.width * 0.5, comp.height * 0.5]);
    if (parentCtrl) n.parent = parentCtrl;
    var times = [];
    for (var i = 0; i < beatFrames.length; i++) {
      times.push((beatFrames[i] / fps).toFixed(5));
    }
    n.property("ADBE Transform Group").property("ADBE Scale").expression =
      getEaseInOutSnippet(3) +
      "var beats = [" + times.join(", ") + "];\n" +
      "var pre = " + (preF / fps) + ";\n" +
      "var post = " + (postF / fps) + ";\n" +
      "var s = 100;\n" +
      "for (var i = 0; i < beats.length; i++) {\n" +
      "  var dt = time - (beats[i] - pre);\n" +
      "  if (dt >= 0 && dt < (pre + post)) {\n" +
      "    if (dt < pre) { s += " + amount + " * eio(dt / pre); }\n" +
      "    else { s += " + amount + " * (1 - eio((dt - pre) / post)); }\n" +
      "  }\n" +
      "}\n" +
      "[s, s]";
    return n;
  }

  /**
   * Approved Level 4 Accent Underline: grows smoothly (Quint ease-out) from center 20px below text
   * and collapses (Cubic ease-in) with the headline exit.
   */
  function addTextUnderline(comp, textLayer, rect, opts) {
    opts = opts || {};
    var color = opts.color || [1.0, 0.72, 0.0, 1.0];
    var offsetY = (typeof opts.offsetY === "number") ? opts.offsetY : 20;
    var thickness = (typeof opts.thickness === "number") ? opts.thickness : 6;
    var widthRatio = (typeof opts.widthRatio === "number") ? opts.widthRatio : 0.48;
    var inStart = (typeof opts.inStart === "number") ? opts.inStart : 0;
    var inDur = (typeof opts.inDur === "number") ? opts.inDur : 0.40;
    var outStart = (typeof opts.outStart === "number") ? opts.outStart : 3.0;
    var outDur = (typeof opts.outDur === "number") ? opts.outDur : 0.333;

    var pos = textLayer.property("ADBE Transform Group").property("ADBE Position").value;
    var ul = comp.layers.addShape();
    ul.name = opts.name || "GEO_Text_Underline";
    ul.motionBlur = true;
    ul.property("ADBE Transform Group").property("ADBE Position").setValue([pos[0], pos[1] + Math.round(rect.height * 0.5 + offsetY)]);
    if (textLayer.parent) ul.parent = textLayer.parent;
    ul.moveAfter(textLayer);

    var grp = ul.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
    var rc = grp.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Rect");
    var maxW = Math.round(rect.width * widthRatio);
    rc.property("ADBE Vector Rect Size").expression =
      "tIn = Math.min(Math.max((time - " + inStart + ") / " + inDur + ", 0), 1);\n" +
      "wIn = 1 - Math.pow(1 - tIn, 5);\n" +
      "tOut = Math.min(Math.max((time - " + outStart + ") / " + outDur + ", 0), 1);\n" +
      "wOut = 1 - Math.pow(tOut, 3);\n" +
      "[" + maxW + " * wIn * wOut, " + thickness + "]";
    var fl = grp.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Fill");
    fl.property("ADBE Vector Fill Color").setValue(color);
    ul.property("ADBE Transform Group").property("ADBE Opacity").expression =
      "(time >= " + inStart + " && time < " + (outStart + outDur) + ") ? 100 : 0";
    return ul;
  }

  /**
   * Level 7 Transition 1: Whip Pan (Single Null + Motion Tile Mirror Edges + Adjustment Layer Directional Blur)
   * outLayer & inLayer are locked side-by-side on CTRL_WhipPan (zero black gap).
   */
  function addWhipPanTransition(comp, outLayer, inLayer, opts) {
    opts = opts || {};
    var cutTime = (typeof opts.cutTime === "number") ? opts.cutTime : comp.duration * 0.5;
    var dur = (typeof opts.duration === "number") ? opts.duration : 0.467; // 14f @ 30fps
    var dir = opts.direction || "left"; // "left", "right"
    var blurMax = (typeof opts.blurMax === "number") ? opts.blurMax : 75;
    var half = dur * 0.5;
    var t0 = cutTime - half;
    var W = comp.width, H = comp.height;
    var sign = (dir === "left") ? -1 : 1;

    var ctrl = comp.layers.addNull();
    ctrl.name = "CTRL_WhipPan";
    ctrl.property("ADBE Transform Group").property("ADBE Position").expression =
      "t1 = Math.min(Math.max((time - " + t0 + ") / " + half + ", 0), 1);\n" +
      "t2 = Math.min(Math.max((time - " + cutTime + ") / " + half + ", 0), 1);\n" +
      "x = (time < " + cutTime + ") ? (" + (W * 0.5) + " + (" + (sign * W * 0.5) + ") * Math.pow(t1, 3)) : (" + (W * 0.5 + sign * W * 0.5) + " + (" + (sign * W * 0.5) + ") * (1 - Math.pow(1 - t2, 4)));\n" +
      "[x, " + (H * 0.5) + "]";

    outLayer.motionBlur = true;
    inLayer.motionBlur = true;
    outLayer.parent = ctrl;
    inLayer.parent = ctrl;
    outLayer.property("ADBE Transform Group").property("ADBE Position").setValue([0, 0]);
    inLayer.property("ADBE Transform Group").property("ADBE Position").setValue([-sign * W, 0]);

    var adj = comp.layers.addSolid([1, 1, 1], opts.adjName || "FX_WhipPan_Blur", W, H, 1.0, comp.duration);
    adj.adjustmentLayer = true;
    adj.moveToBeginning();
    // Motion Tile (Mirror Edges) before Directional Blur prevents edge bleed without overlapping A & B
    var mt = adj.property("ADBE Effect Parade").addProperty("ADBE Tile");
    mt.property("ADBE Tile-0004").setValue(120); // Output Width
    mt.property("ADBE Tile-0005").setValue(100); // Output Height
    mt.property("ADBE Tile-0006").setValue(1);   // Mirror Edges ON
    var dBlur = adj.property("ADBE Effect Parade").addProperty("ADBE Motion Blur");
    dBlur.property("ADBE Motion Blur-0001").setValue(90);
    dBlur.property("ADBE Motion Blur-0002").expression =
      "t = (time - " + t0 + ") / " + dur + ";\n" +
      "(t >= 0 && t <= 1) ? " + blurMax + " * Math.sin(t * Math.PI) : 0";
    return adj;
  }

  /**
   * Level 7 Transition 2: Zoom Through (Full-screen BG + Content-only 100->300% ease-in / 40->100% ease-out)
   * Zero black frame or shrinking box (dabba).
   */
  function addZoomThroughTransition(comp, outLayer, inLayer, opts) {
    opts = opts || {};
    var cutTime = (typeof opts.cutTime === "number") ? opts.cutTime : comp.duration * 0.5;
    var dur = (typeof opts.duration === "number") ? opts.duration : 0.533; // 16f @ 30fps
    var blurMax = (typeof opts.blurMax === "number") ? opts.blurMax : 34;
    var half = dur * 0.5;
    var t0 = cutTime - half;

    if (opts.outBg) {
      opts.outBg.property("ADBE Transform Group").property("ADBE Opacity").expression =
        "(time < " + cutTime + ") ? 100 : 0";
    }
    if (opts.inBg) {
      opts.inBg.property("ADBE Transform Group").property("ADBE Opacity").expression =
        "(time >= " + cutTime + ") ? 100 : 0";
    }

    outLayer.motionBlur = true;
    inLayer.motionBlur = true;
    // A: 100 -> 180% (t^2, 20%/f at cutTime); B: 60 -> 100% (1-(1-t)^4, 20%/f at cutTime)
    outLayer.property("ADBE Transform Group").property("ADBE Scale").expression =
      "t = Math.min(Math.max((time - " + t0 + ") / " + half + ", 0), 1);\n" +
      "s = 100 + 80 * Math.pow(t, 2);\n" +
      "[s, s]";
    outLayer.property("ADBE Transform Group").property("ADBE Opacity").expression =
      "(time < " + cutTime + ") ? 100 : 0";

    inLayer.property("ADBE Transform Group").property("ADBE Scale").expression =
      "t = Math.min(Math.max((time - " + cutTime + ") / " + half + ", 0), 1);\n" +
      "s = 60 + 40 * (1 - Math.pow(1 - t, 4));\n" +
      "[s, s]";
    inLayer.property("ADBE Transform Group").property("ADBE Opacity").expression =
      "(time >= " + cutTime + ") ? 100 : 0";

    var adj = comp.layers.addSolid([1, 1, 1], opts.adjName || "FX_ZoomThrough_Blur", comp.width, comp.height, 1.0, comp.duration);
    adj.adjustmentLayer = true;
    adj.moveToBeginning();
    var rBlur = adj.property("ADBE Effect Parade").addProperty("ADBE Radial Blur");
    rBlur.property("ADBE Radial Blur-0001").expression =
      "t = (time - " + t0 + ") / " + dur + ";\n" +
      "(t >= 0 && t <= 1) ? " + blurMax + " * Math.sin(t * Math.PI) : 0";
    rBlur.property("ADBE Radial Blur-0003").setValue(2);
    return adj;
  }

  /**
   * Level 7 Transition 3: Colour Shape Wipe (with gentle push on A and settle on B)
   */
  function addColourShapeWipeTransition(comp, outLayer, inLayer, opts) {
    opts = opts || {};
    var cutTime = (typeof opts.cutTime === "number") ? opts.cutTime : comp.duration * 0.5;
    var dur = (typeof opts.duration === "number") ? opts.duration : 0.60; // 18f @ 30fps
    var colors = opts.colors || [[0.96, 0.65, 0.14, 1], [0.97, 0.94, 0.90, 1], [0.08, 0.05, 0.03, 1]];
    var stagger = (typeof opts.stagger === "number") ? opts.stagger : (2 / (comp.frameRate || 30));
    var W = comp.width, H = comp.height;
    var t0 = cutTime - dur * 0.5;

    // Explicit Scale keyframes: A pushes 100 -> 106% (f0..cutTime), B settles 106 -> 100% (cutTime..cutTime+0.67s)
    var sA = outLayer.property("ADBE Transform Group").property("ADBE Scale");
    sA.setValueAtTime(0, [100, 100]);
    sA.setValueAtTime(cutTime, [106, 106]);
    sA.setInterpolationTypeAtKey(1, KeyframeInterpolationType.BEZIER, KeyframeInterpolationType.BEZIER);
    sA.setInterpolationTypeAtKey(2, KeyframeInterpolationType.BEZIER, KeyframeInterpolationType.BEZIER);
    outLayer.property("ADBE Transform Group").property("ADBE Opacity").expression =
      "(time < " + cutTime + ") ? 100 : 0";

    var sB = inLayer.property("ADBE Transform Group").property("ADBE Scale");
    sB.setValueAtTime(cutTime, [106, 106]);
    sB.setValueAtTime(cutTime + 20 / (comp.frameRate || 30), [100, 100]);
    sB.setInterpolationTypeAtKey(1, KeyframeInterpolationType.BEZIER, KeyframeInterpolationType.BEZIER);
    sB.setInterpolationTypeAtKey(2, KeyframeInterpolationType.BEZIER, KeyframeInterpolationType.BEZIER);
    sB.setTemporalEaseAtKey(2, [new KeyframeEase(0, 85), new KeyframeEase(0, 85), new KeyframeEase(0, 85)], [new KeyframeEase(0, 33), new KeyframeEase(0, 33), new KeyframeEase(0, 33)]);
    inLayer.property("ADBE Transform Group").property("ADBE Opacity").expression =
      "(time >= " + cutTime + ") ? 100 : 0";

    var panels = [];
    for (var i = 0; i < colors.length; i++) {
      var sh = comp.layers.addShape();
      sh.name = "FX_ShapeWipe_" + i;
      sh.motionBlur = true;
      sh.moveToBeginning();
      var g = sh.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
      var r = g.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Rect");
      r.property("ADBE Vector Rect Size").setValue([W + 80, H + 80]);
      g.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Color").setValue(colors[i]);

      var ps = t0 + i * stagger;
      var pd = dur - (colors.length - 1) * stagger;
      sh.property("ADBE Transform Group").property("ADBE Position").expression =
        getEaseInOutSnippet(3) +
        "t = Math.min(Math.max((time - " + ps + ") / " + pd + ", 0), 1);\n" +
        "x = " + (W * 1.5 + 80) + " + (" + (-(W * 2 + 160)) + ") * eio(t);\n" +
        "[x, " + (H * 0.5) + "]";
      sh.property("ADBE Transform Group").property("ADBE Opacity").expression =
        "(time >= " + ps + " && time <= " + (ps + pd) + ") ? 100 : 0";
      panels.push(sh);
    }
    return panels;
  }

  /**
   * Level 7 Approved Cup Zoom-Through Helper:
   * Zooms into coffee rim (100->560% around coffeeAnchor) while coffee rounds to fill 4 corners,
   * fades out steam before cut, holds #3D1E0F at cut fading to bg over 8f, and eases-out CTA 75->100%.
   */
  function addCupZoomThroughTransition(comp, pushLayer, coffeeAnchor, opts) {
    opts = opts || {};
    var cutTime = (typeof opts.cutTime === "number") ? opts.cutTime : (211 / 30);
    var inDur = (typeof opts.inDur === "number") ? opts.inDur : (16 / 30);
    var outDur = (typeof opts.outDur === "number") ? opts.outDur : (14 / 30);
    var W = comp.width, H = comp.height;
    var t0 = cutTime - inDur;

    var ctrl = comp.layers.addNull();
    ctrl.name = "CTRL_CupZoom";
    ctrl.property("ADBE Transform Group").property("ADBE Position").expression =
      "(time < " + cutTime + ") ? [" + coffeeAnchor[0] + ", " + coffeeAnchor[1] + "] : [" + (W * 0.5) + ", " + (H * 0.5) + "]";
    ctrl.property("ADBE Transform Group").property("ADBE Scale").expression =
      "if (time >= " + t0 + " && time < " + cutTime + ") {\n" +
      "  t = (time - " + t0 + ") / " + inDur + ";\n" +
      "  s = 100 + 460 * Math.pow(t, 2.2);\n" +
      "  [s, s];\n" +
      "} else if (time >= " + cutTime + " && time < " + (cutTime + outDur) + ") {\n" +
      "  t = (time - " + cutTime + ") / " + outDur + ";\n" +
      "  s = 75 + 25 * (1 - Math.pow(1 - t, 4));\n" +
      "  [s, s];\n" +
      "} else { [100, 100]; }";

    pushLayer.parent = ctrl;
    pushLayer.property("ADBE Transform Group").property("ADBE Position").expression =
      "(time < " + cutTime + ") ? [" + (W * 0.5 - coffeeAnchor[0]) + ", " + (H * 0.5 - coffeeAnchor[1]) + "] : [0, 0]";

    var bgFlash = comp.layers.addSolid([0.239, 0.118, 0.059], "BG_Espresso_CutFade", W, H, 1.0, comp.duration);
    bgFlash.moveAfter(pushLayer);
    bgFlash.property("ADBE Transform Group").property("ADBE Opacity").expression =
      "(time < " + cutTime + ") ? 0 : Math.max(0, 100 * (1 - (time - " + cutTime + ") / (8/" + (comp.frameRate || 30) + ")))";

    var adj = comp.layers.addSolid([1, 1, 1], "FX_CupZoom_Blur", W, H, 1.0, comp.duration);
    adj.adjustmentLayer = true;
    adj.moveToBeginning();
    var rb = adj.property("ADBE Effect Parade").addProperty("ADBE Radial Blur");
    rb.property("ADBE Radial Blur-0001").expression =
      "t = (time - " + (cutTime - 10 / 30) + ") / " + (20 / 30) + "; (t >= 0 && t <= 1) ? 34 * Math.sin(t * Math.PI) : 0";
    rb.property("ADBE Radial Blur-0003").setValue(2);
    return { ctrl: ctrl, bgFlash: bgFlash, adj: adj };
  }

  /**
   * Stage 7B — Match Cut Morph (Single 8-vertex closed Shape Path morph, zero cross-fade).
   * opts: { pos:[540,960], keyframes:[{time, shape, color, rotation}], easeInfluence:50 }
   */
  function addMatchCutMorph(comp, opts) {
    opts = opts || {};
    var pos = opts.pos || [comp.width * 0.5, comp.height * 0.5];
    var keys = opts.keyframes || [];
    var inf = (typeof opts.easeInfluence === "number") ? opts.easeInfluence : 50;

    var sh = comp.layers.addShape();
    sh.name = opts.name || "GEO_MatchCut_Morph";
    sh.motionBlur = true;
    var grp = sh.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
    var vecs = grp.property("ADBE Vectors Group");
    vecs.addProperty("ADBE Vector Shape - Group");
    vecs.addProperty("ADBE Vector Graphic - Fill");
    var pathProp = grp.property("ADBE Vectors Group").property(1).property("ADBE Vector Shape");
    var colProp = grp.property("ADBE Vectors Group").property(2).property("ADBE Vector Fill Color");

    sh.property("ADBE Transform Group").property("ADBE Position").setValue(pos);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (k.shape) pathProp.setValueAtTime(k.time, k.shape);
      if (k.color) colProp.setValueAtTime(k.time, k.color);
      if (typeof k.rotation === "number") sh.property("ADBE Transform Group").property("ADBE Rotate Z").setValueAtTime(k.time, k.rotation);
    }
    var easeIO = new KeyframeEase(0, clampInfluence(inf));
    for (var j = 1; j <= pathProp.numKeys; j++) {
      pathProp.setTemporalEaseAtKey(j, [easeIO], [easeIO]);
    }
    for (var c = 1; c <= colProp.numKeys; c++) {
      colProp.setTemporalEaseAtKey(c, [easeIO], [easeIO]);
    }
    var rotProp = sh.property("ADBE Transform Group").property("ADBE Rotate Z");
    for (var r = 1; r <= rotProp.numKeys; r++) {
      rotProp.setTemporalEaseAtKey(r, [easeIO], [easeIO]);
    }
    return sh;
  }

  /**
   * Stage 7B — Mask Reveal Transition (Expanding Alpha Matte reveals layerB inside).
   * opts: { startTime: 36/30, endTime: 51/30, ringColor: [0.91,0.64,0.16], ringWidth: 24, easeInfluence: 55 }
   */
  function addMaskRevealTransition(comp, layerB, opts) {
    opts = opts || {};
    var t0 = (typeof opts.startTime === "number") ? opts.startTime : (36 / 30);
    var t1 = (typeof opts.endTime === "number") ? opts.endTime : (51 / 30);
    var inf = (typeof opts.easeInfluence === "number") ? opts.easeInfluence : 55;
    var W = comp.width, H = comp.height;
    var diag = Math.ceil(Math.sqrt(W * W + H * H)) + 20;

    var matte = comp.layers.addShape();
    matte.name = "MATTE_Portal";
    matte.moveBefore(layerB);
    matte.property("ADBE Transform Group").property("ADBE Position").setValue([W * 0.5, H * 0.5]);
    var mGrp = matte.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
    mGrp.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Ellipse").property("ADBE Vector Ellipse Size").setValue([diag, diag]);
    mGrp.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Color").setValue([1, 1, 1]);

    var easeIO = new KeyframeEase(0, clampInfluence(inf));
    var ms = matte.property("ADBE Transform Group").property("ADBE Scale");
    ms.setValueAtTime(0, [0, 0]);
    ms.setValueAtTime(t0, [0, 0]);
    ms.setValueAtTime(t1, [100, 100]);
    ms.setTemporalEaseAtKey(2, [easeIO, easeIO, easeIO], [easeIO, easeIO, easeIO]);
    ms.setTemporalEaseAtKey(3, [easeIO, easeIO, easeIO], [easeIO, easeIO, easeIO]);

    if (typeof layerB.setTrackMatte === "function") {
      layerB.setTrackMatte(matte, TrackMatteType.ALPHA);
    } else {
      layerB.trackMatteType = TrackMatteType.ALPHA;
    }

    var edgeRing = null;
    if (opts.ringColor) {
      edgeRing = comp.layers.addShape();
      edgeRing.name = "Portal_Edge_Ring";
      edgeRing.moveBefore(matte);
      edgeRing.property("ADBE Transform Group").property("ADBE Position").setValue([W * 0.5, H * 0.5]);
      var eGrp = edgeRing.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
      eGrp.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Ellipse").property("ADBE Vector Ellipse Size").setValue([diag, diag]);
      var eStr = eGrp.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Stroke");
      eStr.property("ADBE Vector Stroke Color").setValue(opts.ringColor);
      eStr.property("ADBE Vector Stroke Width").setValue(opts.ringWidth || 24);
      var es = edgeRing.property("ADBE Transform Group").property("ADBE Scale");
      es.setValueAtTime(0, [0, 0]);
      es.setValueAtTime(t0, [0, 0]);
      es.setValueAtTime(t1, [100, 100]);
      es.setTemporalEaseAtKey(2, [easeIO, easeIO, easeIO], [easeIO, easeIO, easeIO]);
      es.setTemporalEaseAtKey(3, [easeIO, easeIO, easeIO], [easeIO, easeIO, easeIO]);
    }
    return { matte: matte, edgeRing: edgeRing };
  }

  /**
   * Stage 7B — Push Transition (Scene B pushes Scene A out, slight overshoot, zero gap).
   * opts: { startTime: 34/30, peakTime: 52/30, settleTime: 60/30, overshootPx: 36, padColor: [r,g,b] }
   */
  function addPushTransition(comp, layerA, layerB, opts) {
    opts = opts || {};
    var t0 = (typeof opts.startTime === "number") ? opts.startTime : (34 / 30);
    var tPeak = (typeof opts.peakTime === "number") ? opts.peakTime : (52 / 30);
    var tSettle = (typeof opts.settleTime === "number") ? opts.settleTime : (60 / 30);
    var ov = (typeof opts.overshootPx === "number") ? opts.overshootPx : 36;
    var W = comp.width, H = comp.height;

    var rig = comp.layers.addNull();
    rig.name = "CTRL_Push_Rig";
    rig.property("ADBE Transform Group").property("ADBE Position").setValue([W * 0.5, H * 0.5]);

    if (opts.padColor) {
      var pad = comp.layers.addSolid(opts.padColor, "BG_B_OvershootPad", ov * 4, H, 1.0, comp.duration);
      pad.moveAfter(layerB);
      pad.parent = rig;
      pad.property("ADBE Transform Group").property("ADBE Position").setValue([W + W * 0.5, 0]);
    }

    layerA.motionBlur = true;
    layerA.parent = rig;
    layerA.property("ADBE Transform Group").property("ADBE Position").setValue([0, 0]);

    layerB.motionBlur = true;
    layerB.parent = rig;
    layerB.property("ADBE Transform Group").property("ADBE Position").setValue([W, 0]);

    var pos = rig.property("ADBE Transform Group").property("ADBE Position");
    pos.setValueAtTime(0, [W * 0.5, H * 0.5]);
    pos.setValueAtTime(t0, [W * 0.5, H * 0.5]);
    pos.setValueAtTime(tPeak, [-W * 0.5 - ov, H * 0.5]);
    pos.setValueAtTime(tSettle, [-W * 0.5, H * 0.5]);

    var easeIO = new KeyframeEase(0, 70);
    var easeOut = new KeyframeEase(0, 75);
    var easeFlat = new KeyframeEase(0, 33);
    pos.setTemporalEaseAtKey(2, [easeIO], [easeIO]);
    pos.setTemporalEaseAtKey(3, [easeOut], [easeIO]);
    pos.setTemporalEaseAtKey(4, [easeOut], [easeFlat]);
    return rig;
  }

  /**
   * Match Cut Shape Preset 1: 8-vertex clockwise Circle Shape (zero self-intersection with Bean/Cup).
   */
  function makeCircleShape(radius) {
    var r = (typeof radius === "number") ? radius : 175;
    return makeCoffeeBeanShape(r, r);
  }

  /**
   * Match Cut Shape Preset 2: 8-vertex clockwise Coffee Bean Oval Shape.
   */
  function makeCoffeeBeanShape(rx, ry) {
    var radX = (typeof rx === "number") ? rx : 195;
    var radY = (typeof ry === "number") ? ry : 132;
    var s = new Shape();
    var k = 0.2652;
    var verts = [], inT = [], outT = [];
    for (var i = 0; i < 8; i++) {
      var th = (-90 + i * 45) * Math.PI / 180.0;
      var vx = radX * Math.cos(th);
      var vy = radY * Math.sin(th);
      var ox = -k * radX * Math.sin(th);
      var oy =  k * radY * Math.cos(th);
      verts.push([vx, vy]);
      outT.push([ox, oy]);
      inT.push([-ox, -oy]);
    }
    s.vertices = verts;
    s.inTangents = inT;
    s.outTangents = outT;
    s.closed = true;
    return s;
  }

  /**
   * Match Cut Shape Preset 3: 8-vertex clockwise Coffee Cup Bowl Shape (crisp rim corners).
   */
  function makeCoffeeCupBowlShape(cupWidth, cupHeight) {
    var w = (typeof cupWidth === "number") ? cupWidth : 360;
    var hw = w * 0.5;
    var ch = (typeof cupHeight === "number") ? cupHeight : Math.round(w * 0.68);
    var s = new Shape();
    s.vertices = [
      [0, -ch * 0.44],
      [hw, -ch * 0.44],
      [hw * 0.92, -ch * 0.04],
      [hw * 0.59, ch * 0.38],
      [0, ch * 0.50],
      [-hw * 0.59, ch * 0.38],
      [-hw * 0.92, -ch * 0.04],
      [-hw, -ch * 0.44]
    ];
    s.inTangents = [
      [-hw * 0.22, 0],
      [-6, 0],
      [6, -ch * 0.14],
      [hw * 0.15, -ch * 0.11],
      [hw * 0.26, 0],
      [hw * 0.18, ch * 0.09],
      [6, ch * 0.16],
      [0, 6]
    ];
    s.outTangents = [
      [hw * 0.22, 0],
      [0, 6],
      [-6, ch * 0.16],
      [-hw * 0.18, ch * 0.09],
      [-hw * 0.26, 0],
      [-hw * 0.15, -ch * 0.11],
      [-6, -ch * 0.14],
      [6, 0]
    ];
    s.closed = true;
    return s;
  }

  /**
   * Stage 7C — Liquid Wipe Transition (2-layer depth: front coffee + 3f lead-ahead amber,
   * 3400px tall oversized wave with animated Bezier crests + Turbulent Displace Evolution + 5 droplets).
   * Signature: addLiquidWipe(colourFront, colourBack, start, duration, opts)
   * Note: If first arg is a CompItem, shifts args automatically.
   */
  function addLiquidWipe(colourFront, colourBack, start, duration, opts) {
    var comp;
    if (colourFront && typeof colourFront.layers !== "undefined") {
      comp = colourFront;
      colourFront = colourBack;
      colourBack = start;
      start = duration;
      duration = opts;
      opts = arguments[5] || {};
    } else {
      opts = opts || {};
      comp = opts.comp || app.project.activeItem;
    }
    var fps = comp.frameRate || 30;
    var W = comp.width, H = comp.height;
    var dur = (typeof duration === "number") ? duration : 0.80;
    var tStart = (typeof start === "number") ? start : (33 / fps);
    var tMid = tStart + dur * 0.5;
    var tEnd = tStart + dur;
    var leadSec = (typeof opts.leadFrames === "number" ? opts.leadFrames : 3) / fps;

    var cFront = colourFront || [61 / 255, 30 / 255, 15 / 255];   // #3D1E0F
    var cBack  = colourBack  || [217 / 255, 138 / 255, 54 / 255]; // #D98A36

    var waveW = Math.max(W + 280, 1360); // >= 140px side bleed
    var waveH = (typeof opts.waveHeight === "number") ? Math.max(opts.waveHeight, 3600) : 3600;
    var hw = waveW * 0.5;
    var hh = waveH * 0.5;

    if (comp.motionBlurSamplesPerFrame < 32) comp.motionBlurSamplesPerFrame = 32;
    if (comp.motionBlurAdaptiveSampleLimit < 128) comp.motionBlurAdaptiveSampleLimit = 128;

    // 7-point asymmetric irregular wave (one big crest 140-180px, two smaller crests, left != right)
    function makeWaveShape(topOffs, botOffs) {
      var s = new Shape();
      var xs = [-hw, -hw * 0.66, -hw * 0.30, 0.04 * hw, hw * 0.38, hw * 0.72, hw];
      var verts = [], inT = [], outT = [];
      for (var i = 0; i < 7; i++) {
        verts.push([xs[i], -hh + topOffs[i]]);
        inT.push([i === 0 ? 0 : -110, 0]);
        outT.push([i === 6 ? 0 : 110, 0]);
      }
      for (var j = 6; j >= 0; j--) {
        verts.push([xs[j], hh + botOffs[j]]);
        inT.push([j === 6 ? 0 : 110, 0]);
        outT.push([j === 0 ? 0 : -110, 0]);
      }
      s.vertices = verts;
      s.inTangents = inT;
      s.outTangents = outT;
      s.closed = true;
      return s;
    }

    // Distinct shapes for Front vs Back waves (asymmetric, 140-180px amplitude)
    var shFrontA = makeWaveShape([-95, 110, -175, 95, -120, 140, -70],  [85, -125, 165, -90, 130, -110, 75]);
    var shFrontB = makeWaveShape([-60, 135, -105, 120, -180, 90, -115], [70, -115, 125, -170, 95, -130, 80]);
    var shFrontC = makeWaveShape([-120, 95, -165, 110, -90, 145, -80],  [95, -140, 115, -95, 175, -105, 65]);

    var shBackA  = makeWaveShape([-135, 80, -110, 140, -170, 95, -105], [115, -95, 130, -160, 105, -120, 90]);
    var shBackB  = makeWaveShape([-85, 150, -165, 85, -115, 125, -75],  [80, -145, 110, -120, 165, -95, 110]);
    var shBackC  = makeWaveShape([-110, 105, -140, 130, -175, 85, -95], [100, -115, 170, -85, 120, -135, 80]);

    function buildWaveLayer(name, col, t0, tM, t1, shA, shB, shC) {
      var l = comp.layers.addShape();
      l.name = name;
      l.motionBlur = true;
      l.inPoint = t0;
      l.outPoint = t1 + (1 / fps);
      var g = l.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
      var v = g.property("ADBE Vectors Group");
      v.addProperty("ADBE Vector Shape - Group");
      v.addProperty("ADBE Vector Graphic - Fill");
      var pProp = g.property("ADBE Vectors Group").property(1).property("ADBE Vector Shape");
      g.property("ADBE Vectors Group").property(2).property("ADBE Vector Fill Color").setValue(col);

      pProp.setValueAtTime(t0, shA);
      pProp.setValueAtTime(tM, shB);
      pProp.setValueAtTime(t1, shC);

      var pos = l.property("ADBE Transform Group").property("ADBE Position");
      var yBot = H + hh + 190;
      var yMid = H * 0.5;
      var yTop = -hh - 190;
      pos.expression =
        "var t0 = " + t0 + "; var tM = " + tM + "; var t1 = " + t1 + ";\n" +
        "if (time <= t0) { [" + (W * 0.5) + ", " + yBot + "]; }\n" +
        "else if (time < tM) {\n" +
        "  var u = Math.pow((time - t0) / (tM - t0), 2.4);\n" +
        "  [" + (W * 0.5) + ", " + yBot + " + (" + yMid + " - " + yBot + ") * u];\n" +
        "} else if (time < t1) {\n" +
        "  var u = 1 - Math.pow(1 - (time - tM) / (t1 - tM), 2.4);\n" +
        "  [" + (W * 0.5) + ", " + yMid + " + (" + yTop + " - " + yMid + ") * u];\n" +
        "} else { [" + (W * 0.5) + ", " + yTop + "]; }";

      var td = l.property("ADBE Effect Parade").addProperty("ADBE Turbulent Displace");
      td.property("Amount").setValue(34);
      td.property("Size").setValue(120);
      td.property("Complexity").setValue(2);
      td.property("Evolution").setValueAtTime(t0, 0);
      td.property("Evolution").setValueAtTime(t1, 260);
      return l;
    }

    var backWave  = buildWaveLayer("FX_LiquidWave_Back",  cBack,  tStart - leadSec, tMid - leadSec, tEnd - leadSec, shBackA, shBackB, shBackC);
    var frontWave = buildWaveLayer("FX_LiquidWave_Front", cFront, tStart, tMid, tEnd, shFrontA, shFrontB, shFrontC);
    frontWave.moveBefore(backWave);

    // 5 Droplets (24-48px, motionBlur OFF, opacity 0 before wave arrives, splash arc up & fall back)
    var dropSpecs = [
      { x: 240, sz: 32, edge: "top",    arc: 180, tLaunch: tStart + 2 / fps, tLand: tMid - 1 / fps, col: cBack },
      { x: 520, sz: 46, edge: "top",    arc: 220, tLaunch: tStart + 3 / fps, tLand: tMid,           col: cFront },
      { x: 810, sz: 26, edge: "top",    arc: 160, tLaunch: tStart + 4 / fps, tLand: tMid + 1 / fps, col: cBack },
      { x: 350, sz: 40, edge: "bottom", arc: 170, tLaunch: tMid + 2 / fps,   tLand: tEnd - 1 / fps, col: cFront },
      { x: 740, sz: 28, edge: "bottom", arc: 150, tLaunch: tMid + 3 / fps,   tLand: tEnd - 1 / fps, col: cBack }
    ];
    var droplets = [];
    for (var d = 0; d < dropSpecs.length; d++) {
      var ds = dropSpecs[d];
      var dl = comp.layers.addShape();
      dl.name = "FX_LiquidDrop_" + d;
      dl.motionBlur = false; // Crisp droplets, no streak
      dl.inPoint = ds.tLaunch;
      dl.outPoint = ds.tLand;
      dl.moveBefore(frontWave);
      var dg = dl.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
      var dp = dg.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Group");
      var r = ds.sz * 0.5;
      var shD = new Shape();
      shD.vertices = [[0, -r * 1.35], [r, 0], [0, r * 1.05], [-r, 0]];
      shD.inTangents = [[0, 0], [0, -r * 0.55], [r * 0.55, 0], [0, r * 0.55]];
      shD.outTangents = [[0, 0], [0, r * 0.55], [-r * 0.55, 0], [0, -r * 0.55]];
      shD.closed = true;
      dp.property("ADBE Vector Shape").setValue(shD);
      dg.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Color").setValue(ds.col);

      var yOff = (ds.edge === "top") ? (-hh - 110) : (hh + 110);
      var yBotW = H + hh + 190;
      var yMidW = H * 0.5;
      var yTopW = -hh - 190;
      dl.property("ADBE Transform Group").property("ADBE Position").expression =
        "var t0 = " + tStart + "; var tM = " + tMid + "; var t1 = " + tEnd + ";\n" +
        "var wy = (time <= t0) ? " + yBotW + " : ((time < tM) ? (" + yBotW + " + (" + yMidW + " - " + yBotW + ") * Math.pow((time - t0)/(tM - t0), 2.4)) : ((time < t1) ? (" + yMidW + " + (" + yTopW + " - " + yMidW + ") * (1 - Math.pow(1 - (time - tM)/(t1 - tM), 2.4))) : " + yTopW + "));\n" +
        "var u = Math.min(Math.max((time - " + ds.tLaunch + ") / " + (ds.tLand - ds.tLaunch) + ", 0), 1);\n" +
        "var jump = 4 * " + ds.arc + " * u * (1 - u);\n" +
        "[" + ds.x + ", wy + (" + yOff + ") - jump];";
      dl.property("ADBE Transform Group").property("ADBE Opacity").expression =
        "(time < " + ds.tLaunch + " || time >= " + ds.tLand + ") ? 0 : 100";
      droplets.push(dl);
    }

    return { frontWave: frontWave, backWave: backWave, droplets: droplets };
  }

  /**
   * Stage 7D — 3D Camera Fly-Through Rig (One-node camera parented to 3D Null, subtle DOF, smooth focus pull).
   * opts: { startTime: 30/30, cutTime: 45/30, endTime: 60/30, zStart: -1600, zMid: 100, zEnd: 1000, zoom: 1400, aperture: 45, blurLevel: 65 }
   */
  function add3DCameraFlyThrough(comp, opts) {
    opts = opts || {};
    var fps = comp.frameRate || 30;
    var W = comp.width, H = comp.height;
    var t0 = (typeof opts.startTime === "number") ? opts.startTime : (30 / fps);
    var tM = (typeof opts.cutTime === "number") ? opts.cutTime : (45 / fps);
    var t1 = (typeof opts.endTime === "number") ? opts.endTime : (60 / fps);
    var z0 = (typeof opts.zStart === "number") ? opts.zStart : -1600;
    var zM = (typeof opts.zMid === "number") ? opts.zMid : 100;
    var z1 = (typeof opts.zEnd === "number") ? opts.zEnd : 1000;
    var zoom = (typeof opts.zoom === "number") ? opts.zoom : 1400;

    var camNull = comp.layers.addNull();
    camNull.name = "CTRL_Cam_Fly";
    camNull.threeDLayer = true;
    camNull.property("ADBE Transform Group").property("ADBE Position").expression =
      "var t0 = " + t0 + "; var tM = " + tM + "; var t1 = " + t1 + ";\n" +
      "var z0 = " + z0 + "; var zM = " + zM + "; var z1 = " + z1 + ";\n" +
      "if (time <= t0) { [" + (W * 0.5) + ", " + (H * 0.5) + ", z0]; }\n" +
      "else if (time < tM) {\n" +
      "  var u = Math.pow((time - t0) / (tM - t0), 2.4);\n" +
      "  [" + (W * 0.5) + ", " + (H * 0.5) + ", z0 + (zM - z0) * u];\n" +
      "} else if (time < t1) {\n" +
      "  var u = 1 - Math.pow(1 - (time - tM) / (t1 - tM), 2.4);\n" +
      "  [" + (W * 0.5) + ", " + (H * 0.5) + ", zM + (z1 - zM) * u];\n" +
      "} else { [" + (W * 0.5) + ", " + (H * 0.5) + ", z1 + (time - t1) * 35]; }";

    var cam = comp.layers.addCamera("Main_Camera", [W * 0.5, H * 0.5]);
    cam.autoOrient = AutoOrientType.NO_AUTO_ORIENT;
    cam.parent = camNull;
    cam.property("ADBE Transform Group").property("ADBE Position").setValue([0, 0, 0]);
    var camOpts = cam.property("ADBE Camera Options Group");
    camOpts.property("ADBE Camera Zoom").setValue(zoom);
    camOpts.property("ADBE Camera Depth of Field").setValue(1);
    camOpts.property("ADBE Camera Aperture").setValue(typeof opts.aperture === "number" ? opts.aperture : 45);
    camOpts.property("ADBE Camera Blur Level").setValue(typeof opts.blurLevel === "number" ? opts.blurLevel : 65);
    camOpts.property("ADBE Camera Focus Distance").expression =
      "var z = thisComp.layer('CTRL_Cam_Fly').transform.position[2];\n" +
      "var t = Math.min(Math.max((z - (" + z0 + ")) / (" + (z1 - z0) + "), 0), 1);\n" +
      zoom + " + 200 * Math.sin(t * Math.PI)";
    return { camNull: camNull, camera: cam };
  }

  /**
   * Stage 7D — Seamless Rotate Zoom (Content-only clockwise rotate + zoom with static oversized BG & peak Radial Blur).
   * opts: { startTime: 36/30, cutTime: 45/30, endTime: 54/30, aMaxScale: 180, bStartScale: 70, blurPeak: 28 }
   */
  function addSeamlessRotateZoom(comp, layerA, layerB, opts) {
    opts = opts || {};
    var fps = comp.frameRate || 30;
    var W = comp.width, H = comp.height;
    var t0 = (typeof opts.startTime === "number") ? opts.startTime : (36 / fps);
    var tCut = (typeof opts.cutTime === "number") ? opts.cutTime : (45 / fps);
    var t1 = (typeof opts.endTime === "number") ? opts.endTime : (54 / fps);
    var aMax = (typeof opts.aMaxScale === "number") ? opts.aMaxScale : 180;
    var bStart = (typeof opts.bStartScale === "number") ? opts.bStartScale : 70;
    var blurPeak = (typeof opts.blurPeak === "number") ? opts.blurPeak : 28;

    layerA.motionBlur = true;
    layerA.outPoint = tCut;
    layerA.property("ADBE Transform Group").property("ADBE Scale").expression =
      "if (time < " + t0 + ") { [100, 100]; } else { var u = Math.pow(Math.min(1, (time - " + t0 + ")/(" + (tCut - t0) + ")), 2.2); var s = 100 + " + (aMax - 100) + " * u; [s, s]; }";
    layerA.property("ADBE Transform Group").property("ADBE Rotate Z").expression =
      "if (time < " + t0 + ") { 0; } else { 90 * Math.pow(Math.min(1, (time - " + t0 + ")/(" + (tCut - t0) + ")), 2.2); }";

    layerB.motionBlur = true;
    layerB.inPoint = tCut;
    layerB.property("ADBE Transform Group").property("ADBE Scale").expression =
      "if (time >= " + t1 + ") { [100, 100]; } else { var u = 1 - Math.pow(1 - Math.max(0, (time - " + tCut + ")/(" + (t1 - tCut) + ")), 2.2); var s = " + bStart + " + " + (100 - bStart) + " * u; [s, s]; }";
    layerB.property("ADBE Transform Group").property("ADBE Rotate Z").expression =
      "if (time >= " + t1 + ") { 0; } else { var u = 1 - Math.pow(1 - Math.max(0, (time - " + tCut + ")/(" + (t1 - tCut) + ")), 2.2); -90 * (1 - u); }";

    var adj = comp.layers.addSolid([1, 1, 1], "FX_RotZoom_Blur", W, H, 1.0, comp.duration);
    adj.adjustmentLayer = true;
    adj.moveToBeginning();
    var rb = adj.property("ADBE Effect Parade").addProperty("ADBE Radial Blur");
    rb.property("ADBE Radial Blur-0001").expression =
      "var t = (time - " + (t0 + 2 / fps) + ") / (" + (t1 - t0 - 4 / fps) + "); (t >= 0 && t <= 1) ? " + blurPeak + " * Math.sin(t * Math.PI) : 0";
    rb.property("ADBE Radial Blur-0003").setValue(2);
    return { adj: adj };
  }

  /**
   * Stage 8 — Text Portal Transition (Exponential zoom centered on letter counter; bgLayerB stays 100% full-screen matted by O, contentLayerB scales bStart->100%).
   * opts: { portalCenter:[688,990], holeSize:[152,158], startTime:33/30, duration:24/30, maxScale:2400, bStartScale:35, portalLayers:[] }
   */
  function addTextPortal(comp, bgLayerB, contentLayerB, opts) {
    if (contentLayerB && !(contentLayerB instanceof Layer)) {
      opts = contentLayerB;
      contentLayerB = bgLayerB;
      bgLayerB = null;
    }
    opts = opts || {};
    var fps = comp.frameRate || 30;
    var W = comp.width, H = comp.height;
    var pC = opts.portalCenter || [688, 990];
    var hSz = opts.holeSize || [152, 158];
    var t0 = (typeof opts.startTime === "number") ? opts.startTime : (33 / fps);
    var dur = (typeof opts.duration === "number") ? opts.duration : (24 / fps);
    var maxSc = (typeof opts.maxScale === "number") ? opts.maxScale : 2400;
    var bStart = (typeof opts.bStartScale === "number") ? opts.bStartScale : 35;
    var EASE_IO = getEaseInOutSnippet(3);

    var ctrl = comp.layers.addNull();
    ctrl.name = "CTRL_Portal";
    ctrl.property("ADBE Transform Group").property("ADBE Position").setValue(pC);
    ctrl.property("ADBE Transform Group").property("ADBE Scale").expression =
      EASE_IO +
      "var t = Math.min(Math.max((time - " + t0 + ") / " + dur + ", 0), 1);\n" +
      "var s = 100 * Math.pow(" + (maxSc / 100) + ", eio(t));\n" +
      "[s, s];";

    var pLayers = opts.portalLayers || [];
    for (var i = 0; i < pLayers.length; i++) {
      pLayers[i].parent = ctrl;
    }

    function makeOMatte(name) {
      var m = comp.layers.addShape();
      m.name = name;
      m.property("ADBE Transform Group").property("ADBE Position").setValue(pC);
      m.parent = ctrl;
      var mog = m.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
      mog.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Ellipse").property("ADBE Vector Ellipse Size").setValue(hSz);
      mog.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Color").setValue([1, 1, 1, 1]);
      return m;
    }

    var mBg = null;
    if (bgLayerB) {
      mBg = makeOMatte("MATTE_O_BG");
      mBg.moveBefore(bgLayerB);
      bgLayerB.setTrackMatte(mBg, TrackMatteType.ALPHA);
    }

    var mContent = null;
    if (contentLayerB) {
      contentLayerB.motionBlur = true;
      contentLayerB.property("ADBE Transform Group").property("ADBE Scale").expression =
        EASE_IO +
        "var t = Math.min(Math.max((time - " + t0 + ") / " + dur + ", 0), 1);\n" +
        "var s = " + bStart + " + " + (100 - bStart) + " * eio(t);\n" +
        "[s, s];";
      contentLayerB.property("ADBE Transform Group").property("ADBE Position").expression =
        EASE_IO +
        "var t = Math.min(Math.max((time - " + t0 + ") / " + dur + ", 0), 1); var u = eio(t);\n" +
        "[" + pC[0] + " + (" + (W * 0.5 - pC[0]) + ") * u, " + pC[1] + " + (" + (H * 0.5 - pC[1]) + ") * u]";
      mContent = makeOMatte("MATTE_O_Content");
      mContent.moveBefore(contentLayerB);
      contentLayerB.setTrackMatte(mContent, TrackMatteType.ALPHA);
    }
    return { ctrl: ctrl, matteBg: mBg, matteContent: mContent };
  }

  /**
   * Stage 8 — Slice Flip Transition (3 vertical 3D slices, 14f/slice, 4f stagger, 80mm camera, #7A5A18 backplate, 90 deg swap, shading).
   * opts: { slices:3, sliceFrames:14, staggerFrames:4, startFrame:30, cameraZoom:2133, sliceHeight:compA.height, backplateColor:[122/255,90/255,24/255,1] }
   */
  function addSliceFlip(comp, compA, compB, opts) {
    opts = opts || {};
    var fps = comp.frameRate || 30;
    var W = comp.width, H = comp.height;
    var SH = opts.sliceHeight || compA.height || H;
    var n = opts.slices || 3;
    var sF = opts.sliceFrames || 14;
    var stF = opts.staggerFrames || 4;
    var startF = (typeof opts.startFrame === "number") ? opts.startFrame : 30;
    var endF = startF + (n - 1) * stF + sF;
    var camZoom = opts.cameraZoom || 2133;
    var bpCol = opts.backplateColor || [122 / 255, 90 / 255, 24 / 255, 1];
    var EASE_IO = getEaseInOutSnippet(3);

    var bp = comp.layers.addSolid([bpCol[0], bpCol[1], bpCol[2]], "BG_Backplate", W, H, 1, comp.duration);
    var fullA = comp.layers.add(compA); fullA.name = "Full_A"; fullA.outPoint = startF / fps;
    fullA.property("ADBE Transform Group").property("ADBE Position").setValue([W * 0.5, H * 0.5]);
    var fullB = comp.layers.add(compB); fullB.name = "Full_B"; fullB.inPoint = endF / fps;
    fullB.property("ADBE Transform Group").property("ADBE Position").setValue([W * 0.5, H * 0.5]);

    var sliceW = W / n;
    for (var k = 0; k < n; k++) {
      var xC = sliceW * 0.5 + k * sliceW;
      var t0 = (startF + k * stF) / fps;
      var tMid = (startF + k * stF + sF * 0.5) / fps;
      var t1 = (startF + k * stF + sF) / fps;

      var sA = comp.layers.add(compA);
      sA.name = "SliceA_" + k; sA.threeDLayer = true; sA.motionBlur = true;
      sA.inPoint = startF / fps; sA.outPoint = tMid;
      sA.property("ADBE Transform Group").property("ADBE Anchor Point").setValue([xC, SH * 0.5, 0]);
      sA.property("ADBE Transform Group").property("ADBE Position").setValue([xC, H * 0.5, 0]);
      sA.property("ADBE Transform Group").property("ADBE Rotate Y").expression =
        EASE_IO + "var u = eio(Math.min(1, Math.max(0, (time - " + t0 + ")/(" + (t1 - t0) + ")))); 180 * u;";
      sA.property("ADBE Effect Parade").addProperty("ADBE Brightness & Contrast 2")
        .property("ADBE Brightness & Contrast 2-0001").expression = "-90 * Math.abs(Math.sin(transform.yRotation * Math.PI / 180))";

      var mA = comp.layers.addShape();
      mA.name = "MatteA_" + k; mA.threeDLayer = true;
      mA.inPoint = startF / fps; mA.outPoint = tMid;
      mA.property("ADBE Transform Group").property("ADBE Position").setValue([xC, H * 0.5, 0]);
      var mAg = mA.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
      mAg.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Rect").property("ADBE Vector Rect Size").setValue([sliceW + 4, SH]);
      mAg.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Color").setValue([1, 1, 1, 1]);
      mA.property("ADBE Transform Group").property("ADBE Rotate Y").expression =
        EASE_IO + "var u = eio(Math.min(1, Math.max(0, (time - " + t0 + ")/(" + (t1 - t0) + ")))); 180 * u;";
      mA.moveBefore(sA); sA.setTrackMatte(mA, TrackMatteType.ALPHA);

      var sB = comp.layers.add(compB);
      sB.name = "SliceB_" + k; sB.threeDLayer = true; sB.motionBlur = true;
      sB.inPoint = tMid; sB.outPoint = endF / fps;
      sB.property("ADBE Transform Group").property("ADBE Anchor Point").setValue([xC, SH * 0.5, 0]);
      sB.property("ADBE Transform Group").property("ADBE Position").setValue([xC, H * 0.5, 0]);
      sB.property("ADBE Transform Group").property("ADBE Rotate Y").expression =
        EASE_IO + "var u = eio(Math.min(1, Math.max(0, (time - " + t0 + ")/(" + (t1 - t0) + ")))); 180 * u - 180;";
      sB.property("ADBE Effect Parade").addProperty("ADBE Brightness & Contrast 2")
        .property("ADBE Brightness & Contrast 2-0001").expression = "-90 * Math.abs(Math.sin(transform.yRotation * Math.PI / 180))";

      var mB = comp.layers.addShape();
      mB.name = "MatteB_" + k; mB.threeDLayer = true;
      mB.inPoint = tMid; mB.outPoint = endF / fps;
      mB.property("ADBE Transform Group").property("ADBE Position").setValue([xC, H * 0.5, 0]);
      var mBg = mB.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
      mBg.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Rect").property("ADBE Vector Rect Size").setValue([sliceW + 4, SH]);
      mBg.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Color").setValue([1, 1, 1, 1]);
      mB.property("ADBE Transform Group").property("ADBE Rotate Y").expression =
        EASE_IO + "var u = eio(Math.min(1, Math.max(0, (time - " + t0 + ")/(" + (t1 - t0) + ")))); 180 * u - 180;";
      mB.moveBefore(sB); sB.setTrackMatte(mB, TrackMatteType.ALPHA);
    }

    var cam = comp.layers.addCamera("Cam_80mm", [W * 0.5, H * 0.5]);
    cam.autoOrient = AutoOrientType.NO_AUTO_ORIENT;
    cam.property("ADBE Transform Group").property("ADBE Position").setValue([W * 0.5, H * 0.5, -camZoom]);
    cam.property("ADBE Camera Options Group").property("ADBE Camera Zoom").setValue(camZoom);
    return { backplate: bp, fullA: fullA, fullB: fullB, camera: cam };
  }

  /**
   * Stage 8 — Object Pass Transition (2-layer tilted parallax strip, off-screen start, 100% cover at cut, trailing-edge reveal).
   * opts: { startTime:36/30, duration:18/30, frontColor:[232/255,163/255,40/255,1], backColor:[122/255,90/255,24/255,1], accentColor:[20/255,12/255,8/255,1], tilt:-10 }
   */
  function addObjectPass(comp, layerA, layerB, opts) {
    opts = opts || {};
    var fps = comp.frameRate || 30;
    var W = comp.width, H = comp.height;
    var t0 = (typeof opts.startTime === "number") ? opts.startTime : (36 / fps);
    var dur = (typeof opts.duration === "number") ? opts.duration : (18 / fps);
    var t1 = t0 + dur;
    var tilt = (typeof opts.tilt === "number") ? opts.tilt : -10;
    var cFront = opts.frontColor || [232 / 255, 163 / 255, 40 / 255, 1];
    var cBack  = opts.backColor  || [122 / 255, 90 / 255, 24 / 255, 1];
    var cAcc   = opts.accentColor || [20 / 255, 12 / 255, 8 / 255, 1];
    var EASE_IO = getEaseInOutSnippet(3);

    layerA.outPoint = t1;
    layerB.inPoint = t0;

    var oxCalc = EASE_IO + "var u = eio(Math.min(1, Math.max(0, (time - " + t0 + ") / " + dur + ")));\nvar ox = -1100 + 3280 * u;\n";

    var mTrail = comp.layers.addShape();
    mTrail.name = "MATTE_TrailReveal";
    mTrail.inPoint = t0;
    mTrail.property("ADBE Transform Group").property("ADBE Rotate Z").setValue(tilt);
    mTrail.property("ADBE Transform Group").property("ADBE Position").expression = oxCalc + "[ox - 1200, " + (H * 0.5) + "]";
    var mtg = mTrail.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
    mtg.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Rect").property("ADBE Vector Rect Size").setValue([2400, 2600]);
    mtg.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Color").setValue([1, 1, 1, 1]);
    mTrail.moveBefore(layerB);
    layerB.setTrackMatte(mTrail, TrackMatteType.ALPHA);

    var pBack = comp.layers.addShape();
    pBack.name = "OBJ_Pass_BackParallax"; pBack.motionBlur = true;
    pBack.inPoint = t0; pBack.outPoint = t1;
    pBack.property("ADBE Transform Group").property("ADBE Rotate Z").setValue(tilt);
    pBack.property("ADBE Transform Group").property("ADBE Position").expression = oxCalc + "[ox - 140 + (u - 0.5) * 140, " + (H * 0.5) + "]";
    var pbg = pBack.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
    pbg.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Rect").property("ADBE Vector Rect Size").setValue([1580, 2600]);
    pbg.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Color").setValue(cBack);

    var pFront = comp.layers.addShape();
    pFront.name = "OBJ_Pass_Front"; pFront.motionBlur = true;
    pFront.inPoint = t0; pFront.outPoint = t1;
    pFront.property("ADBE Transform Group").property("ADBE Rotate Z").setValue(tilt);
    pFront.property("ADBE Transform Group").property("ADBE Position").expression = oxCalc + "[ox, " + (H * 0.5) + "]";
    var pfg = pFront.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
    pfg.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Rect").property("ADBE Vector Rect Size").setValue([1500, 2600]);
    pfg.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Color").setValue(cFront);
    var pfg2 = pFront.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
    var pfr2 = pfg2.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Rect");
    pfr2.property("ADBE Vector Rect Size").setValue([120, 2600]);
    pfr2.property("ADBE Vector Rect Position").setValue([320, 0]);
    pfg2.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Color").setValue(cAcc);
    return { front: pFront, back: pBack, matte: mTrail };
  }

  /**
   * Batch 1 — Anticipation + Overshoot + Follow-through Title (1080x1920, 30fps, 4s, CTRL_Push parented).
   * opts: { headline:"SHIFT FOCUS", subtext:"PRECISION TIMING & FOLLOW-THROUGH", eyebrow:"", fontSize:120, subSize:38, accentColor:[0.91,0.64,0.16,1] }
   */
  function addAnticipationLaunch(comp, ctrlPush, opts) {
    opts = opts || {};
    var fps = comp.frameRate || 30;
    function F(n) { return n / fps; }
    var cx = comp.width * 0.5, cy = comp.height * 0.5;
    var hSize = opts.fontSize || 120;
    var sSize = opts.subSize || 38;
    var acc = opts.accentColor || [0.91, 0.64, 0.16, 1];
    var textCol = opts.textColor || [0.97, 0.95, 0.91];
    var subCol = opts.subColor || [0.85, 0.81, 0.76];

    function addBoxMatte(name, mx, my, mw, mh) {
      var m = comp.layers.addShape();
      m.name = name;
      if (ctrlPush) m.parent = ctrlPush;
      m.property("ADBE Transform Group").property("ADBE Position").setValue([mx - cx, my - cy]);
      var g = m.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
      g.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Rect").property("ADBE Vector Rect Size").setValue([mw, mh]);
      g.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Color").setValue([1, 1, 1, 1]);
      return m;
    }

    var hero = comp.layers.addText(opts.headline || "SHIFT FOCUS");
    hero.name = "HERO_Anticipation";
    hero.motionBlur = true;
    var htd = hero.property("Source Text").value;
    htd.resetCharStyle();
    htd.font = opts.font || "Montserrat-ExtraBold";
    htd.fontSize = hSize;
    htd.tracking = -10;
    htd.applyFill = true;
    htd.fillColor = [textCol[0], textCol[1], textCol[2]];
    htd.justification = ParagraphJustification.CENTER_JUSTIFY;
    hero.property("Source Text").setValue(htd);
    var hr = hero.sourceRectAtTime(0, false);
    hero.property("ADBE Transform Group").property("ADBE Anchor Point").setValue([hr.left + hr.width * 0.5, hr.top + hr.height * 0.5]);
    if (ctrlPush) hero.parent = ctrlPush;

    var hPos = hero.property("ADBE Transform Group").property("ADBE Position");
    hPos.setValueAtTime(F(4),   [0, 190]);
    hPos.setValueAtTime(F(16),  [0, 0]);
    hPos.setValueAtTime(F(28),  [0, 0]);
    hPos.setValueAtTime(F(33),  [0, 16]);
    hPos.setValueAtTime(F(45),  [0, -126]);
    hPos.setValueAtTime(F(53),  [0, -120]);
    hPos.setValueAtTime(F(100), [0, -120]);
    hPos.setValueAtTime(F(114), [0, 190]);
    easeKey(hPos, 1, 0, 20, 0, 15);
    easeKey(hPos, 2, 0, 88, 0, 20);
    easeKey(hPos, 3, 0, 20, 0, 45);
    easeKey(hPos, 4, 0, 65, 0, 20);
    easeKey(hPos, 5, 0, 88, 0, 35);
    easeKey(hPos, 6, 0, 88, 0, 20);
    easeKey(hPos, 7, 0, 20, 0, 85);
    easeKey(hPos, 8, 0, 25, 0, 85);

    var hSc = hero.property("ADBE Transform Group").property("ADBE Scale");
    hSc.setValueAtTime(F(28), [100, 100, 100]);
    hSc.setValueAtTime(F(33), [97, 97, 100]);
    hSc.setValueAtTime(F(45), [104, 104, 100]);
    hSc.setValueAtTime(F(53), [100, 100, 100]);
    easeKey(hSc, 1, 0, 20, 0, 45);
    easeKey(hSc, 2, 0, 65, 0, 20);
    easeKey(hSc, 3, 0, 88, 0, 35);
    easeKey(hSc, 4, 0, 88, 0, 20);

    var mHero = addBoxMatte("MATTE_Hero_Anticipation", cx, cy - 70, 960, 280);
    mHero.moveBefore(hero);
    hero.setTrackMatte(mHero, TrackMatteType.ALPHA);

    var uLine = comp.layers.addShape();
    uLine.name = "GEO_Underline_Follow";
    uLine.motionBlur = true;
    if (ctrlPush) uLine.parent = ctrlPush;
    uLine.property("ADBE Transform Group").property("ADBE Position").setValue([0, -32]);
    var ug = uLine.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
    var up = ug.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Group");
    var ush = new Shape(); ush.vertices = [[-360, 0], [360, 0]]; ush.closed = false;
    up.property("ADBE Vector Shape").setValue(ush);
    var ust = ug.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Stroke");
    ust.property("ADBE Vector Stroke Color").setValue(acc);
    ust.property("ADBE Vector Stroke Width").setValue(9);
    ust.property("ADBE Vector Stroke Line Cap").setValue(2);
    var utrim = ug.property("ADBE Vectors Group").addProperty("ADBE Vector Filter - Trim");
    var uS = utrim.property("ADBE Vector Trim Start"), uE = utrim.property("ADBE Vector Trim End");
    uS.setValueAtTime(F(36), 50); uS.setValueAtTime(F(48), 0); uS.setValueAtTime(F(96), 0); uS.setValueAtTime(F(108), 50);
    applyPresetCurve(uS, 1, 2, "whip_in"); applyPresetCurve(uS, 3, 4, "accel_out");
    uE.setValueAtTime(F(36), 50); uE.setValueAtTime(F(48), 100); uE.setValueAtTime(F(96), 100); uE.setValueAtTime(F(108), 50);
    applyPresetCurve(uE, 1, 2, "whip_in"); applyPresetCurve(uE, 3, 4, "accel_out");
    var uSc = uLine.property("ADBE Transform Group").property("ADBE Scale");
    uSc.setValueAtTime(F(36), [95, 100, 100]); uSc.setValueAtTime(F(48), [104, 100, 100]); uSc.setValueAtTime(F(56), [100, 100, 100]);
    easeKey(uSc, 1, 0, 20, 0, 25); easeKey(uSc, 2, 0, 85, 0, 40); easeKey(uSc, 3, 0, 88, 0, 25);

    var sub = comp.layers.addText(opts.subtext || "PRECISION TIMING & FOLLOW-THROUGH");
    sub.name = "SUB_Follow";
    sub.motionBlur = true;
    var std = sub.property("Source Text").value;
    std.resetCharStyle();
    std.font = "Montserrat-Bold";
    std.fontSize = sSize;
    std.tracking = 12;
    std.applyFill = true;
    std.fillColor = [subCol[0], subCol[1], subCol[2]];
    std.justification = ParagraphJustification.CENTER_JUSTIFY;
    sub.property("Source Text").setValue(std);
    var sr = sub.sourceRectAtTime(0, false);
    sub.property("ADBE Transform Group").property("ADBE Anchor Point").setValue([sr.left + sr.width * 0.5, sr.top + sr.height * 0.5]);
    if (ctrlPush) sub.parent = ctrlPush;
    var sPos = sub.property("ADBE Transform Group").property("ADBE Position");
    sPos.setValueAtTime(F(36), [0, 45 + 90]); sPos.setValueAtTime(F(49), [0, 45 - 4]); sPos.setValueAtTime(F(56), [0, 45]);
    sPos.setValueAtTime(F(96), [0, 45]); sPos.setValueAtTime(F(108), [0, 45 + 90]);
    easeKey(sPos, 1, 0, 20, 0, 20); easeKey(sPos, 2, 0, 88, 0, 35); easeKey(sPos, 3, 0, 85, 0, 20);
    easeKey(sPos, 4, 0, 20, 0, 85); easeKey(sPos, 5, 0, 25, 0, 85);
    var mSub = addBoxMatte("MATTE_Sub_Follow", cx, cy + 45, 1000, 76);
    mSub.moveBefore(sub);
    sub.setTrackMatte(mSub, TrackMatteType.ALPHA);

    return { hero: hero, underline: uLine, subtext: sub };
  }

  /**
   * Batch 1 — Soft Spring Stacked Words (separate layers, 1 gentle bounce, fast 20f settle, zero leak/jitter).
   * words: [{ text, y, color, inF, outF }, ...]
   */
  function addSoftSpringWords(comp, ctrlPush, words, opts) {
    opts = opts || {};
    var fps = comp.frameRate || 30;
    function F(n) { return n / fps; }
    var cx = comp.width * 0.5, cy = comp.height * 0.5;
    var sz = opts.fontSize || 136;
    var outLayers = [];
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      var lyr = comp.layers.addText(w.text);
      lyr.name = "WORD_" + w.text;
      lyr.motionBlur = true;
      var td = lyr.property("Source Text").value;
      td.resetCharStyle();
      td.font = opts.font || "Montserrat-ExtraBold";
      td.fontSize = sz;
      td.tracking = -10;
      td.applyFill = true;
      td.fillColor = w.color;
      td.justification = ParagraphJustification.CENTER_JUSTIFY;
      lyr.property("Source Text").setValue(td);
      var r = lyr.sourceRectAtTime(0, false);
      lyr.property("ADBE Transform Group").property("ADBE Anchor Point").setValue([r.left + r.width * 0.5, r.top + r.height * 0.5]);
      if (ctrlPush) lyr.parent = ctrlPush;
      lyr.inPoint = F(w.inF);
      lyr.outPoint = F(w.outF + 13);

      var yLoc = w.y - cy;
      var pos = lyr.property("ADBE Transform Group").property("ADBE Position");
      pos.setValueAtTime(F(w.inF),       [0, yLoc + 200]);
      pos.setValueAtTime(F(w.inF + 11),  [0, yLoc - 8]);
      pos.setValueAtTime(F(w.inF + 20),  [0, yLoc]);
      pos.setValueAtTime(F(w.outF),      [0, yLoc]);
      pos.setValueAtTime(F(w.outF + 12), [0, yLoc + 200]);
      easeKey(pos, 1, 0, 20, 0, 15); easeKey(pos, 2, 0, 82, 0, 42); easeKey(pos, 3, 0, 88, 0, 20);
      easeKey(pos, 4, 0, 20, 0, 85); easeKey(pos, 5, 0, 25, 0, 85);

      var sc = lyr.property("ADBE Transform Group").property("ADBE Scale");
      sc.setValueAtTime(F(w.inF),      [88, 88, 100]);
      sc.setValueAtTime(F(w.inF + 11), [103, 103, 100]);
      sc.setValueAtTime(F(w.inF + 20), [100, 100, 100]);
      easeKey(sc, 1, 0, 20, 0, 20); easeKey(sc, 2, 0, 82, 0, 42); easeKey(sc, 3, 0, 88, 0, 20);

      var m = comp.layers.addShape();
      m.name = "MATTE_" + w.text;
      if (ctrlPush) m.parent = ctrlPush;
      m.property("ADBE Transform Group").property("ADBE Position").setValue([0, yLoc]);
      var mg = m.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
      mg.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Rect").property("ADBE Vector Rect Size").setValue([920, 160]);
      mg.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Color").setValue([1, 1, 1, 1]);
      m.moveBefore(lyr);
      lyr.setTrackMatte(m, TrackMatteType.ALPHA);
      outLayers.push(lyr);
    }
    return outLayers;
  }

  /**
   * Batch 2 — Shared Letter Morph ("CREATE" -> "REACT", separate editable letter layers, overhead arc, zero overlap).
   * opts: { fromWord:"CREATE", toWord:"REACT", fontSize:148, gap:14, arcY:-110, accentIndex:0 }
   */
  function addSharedLetterMorph(comp, ctrlPush, opts) {
    opts = opts || {};
    var fps = comp.frameRate || 30;
    function F(n) { return n / fps; }
    var FONT = opts.font || "Montserrat-ExtraBold";
    var SZ = opts.fontSize || 148;
    var GAP = (typeof opts.gap === "number") ? opts.gap : 14;
    var arcY = (typeof opts.arcY === "number") ? opts.arcY : -110;
    var COL_CREAM = opts.textColor || [0.97, 0.96, 0.93];
    var COL_AMBER = opts.accentColor || [0.91, 0.64, 0.16];
    var fromStr = opts.fromWord || "CREATE";
    var toStr = opts.toWord || "REACT";

    function makeChar(ch, idx, col) {
      var l = comp.layers.addText(ch);
      l.name = "LTR_" + idx + "_" + ch;
      l.motionBlur = true;
      var td = l.property("Source Text").value;
      td.resetCharStyle(); td.font = FONT; td.fontSize = SZ;
      td.applyFill = true; td.fillColor = col;
      td.justification = ParagraphJustification.CENTER_JUSTIFY;
      l.property("Source Text").setValue(td);
      var r = l.sourceRectAtTime(0, false);
      l.property("ADBE Transform Group").property("ADBE Anchor Point").setValue([r.left + r.width * 0.5, r.top + r.height * 0.5]);
      if (ctrlPush) l.parent = ctrlPush;
      return { layer: l, w: r.width, ch: ch };
    }

    var fromItems = [];
    for (var i = 0; i < fromStr.length; i++) {
      fromItems.push(makeChar(fromStr.charAt(i), i, (i === (opts.accentIndex || 0)) ? COL_AMBER : COL_CREAM));
    }

    // Match each target letter greedily to an available source item
    var used = [], toItems = [], mapTo = [];
    for (i = 0; i < fromItems.length; i++) { used.push(false); mapTo.push(-1); }
    for (var j = 0; j < toStr.length; j++) {
      var tch = toStr.charAt(j);
      for (i = 0; i < fromItems.length; i++) {
        if (!used[i] && fromItems[i].ch === tch) {
          used[i] = true; toItems.push(fromItems[i]); mapTo[i] = j; break;
        }
      }
    }

    function layoutXs(items) {
      var tot = 0;
      for (var k = 0; k < items.length; k++) { tot += items[k].w; if (k < items.length - 1) tot += GAP; }
      var cur = -tot * 0.5, xs = [];
      for (k = 0; k < items.length; k++) { xs.push(cur + items[k].w * 0.5); cur += items[k].w + GAP; }
      return xs;
    }
    var xFrom = layoutXs(fromItems), xTo = layoutXs(toItems);

    var mRow = comp.layers.addShape();
    mRow.name = "MATTE_Shared_Row";
    if (ctrlPush) mRow.parent = ctrlPush;
    mRow.property("ADBE Transform Group").property("ADBE Position").setValue([0, -60]);
    var mrg = mRow.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
    mrg.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Rect").property("ADBE Vector Rect Size").setValue([980, 290]);
    mrg.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Color").setValue([1, 1, 1, 1]);

    var sharedIdx = 0;
    for (i = 0; i < fromItems.length; i++) {
      var l = fromItems[i].layer;
      if (mapTo[i] >= 0) {
        var x0 = xFrom[i], x1 = xTo[mapTo[i]];
        var needsArc = Math.abs(x1 - x0) > fromItems[i].w * 1.5;
        var stIn = sharedIdx * 2, stOut = mapTo[i] * 2;
        l.inPoint = F(4 + stIn); l.outPoint = F(115);
        var m = mRow.duplicate(); m.name = "MATTE_" + l.name; m.moveBefore(l); l.setTrackMatte(m, TrackMatteType.ALPHA);
        var pos = l.property("ADBE Transform Group").property("ADBE Position");
        pos.setValueAtTime(F(4 + stIn), [x0, 185]); pos.setValueAtTime(F(18 + stIn), [x0, 0]);
        pos.setValueAtTime(F(36), [x0, 0]);
        if (needsArc) pos.setValueAtTime(F(46), [(x0 + x1) * 0.5, arcY]);
        pos.setValueAtTime(F(56), [x1, 0]);
        pos.setValueAtTime(F(98 + stOut), [x1, 0]); pos.setValueAtTime(F(110 + stOut), [x1, 185]);
        easeKey(pos, 1, 0, 20, 0, 15); easeKey(pos, 2, 0, 88, 0, 20); easeKey(pos, 3, 0, 20, 0, 65);
        if (needsArc) {
          easeKey(pos, 4, 0, 45, 0, 45); easeKey(pos, 5, 0, 75, 0, 20);
          easeKey(pos, 6, 0, 20, 0, 85); easeKey(pos, 7, 0, 25, 0, 85);
        } else {
          easeKey(pos, 4, 0, 75, 0, 20); easeKey(pos, 5, 0, 20, 0, 85); easeKey(pos, 6, 0, 25, 0, 85);
        }
        sharedIdx++;
      } else {
        l.inPoint = F(14); l.outPoint = F(43);
        var mEx = comp.layers.addShape(); mEx.name = "MATTE_Extra_" + l.name;
        if (ctrlPush) mEx.parent = ctrlPush;
        mEx.property("ADBE Transform Group").property("ADBE Position").setValue([xFrom[i], 0]);
        var meg = mEx.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
        meg.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Rect").property("ADBE Vector Rect Size").setValue([160, 170]);
        meg.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Color").setValue([1, 1, 1, 1]);
        mEx.moveBefore(l); l.setTrackMatte(mEx, TrackMatteType.ALPHA);
        var ePos = l.property("ADBE Transform Group").property("ADBE Position");
        ePos.setValueAtTime(F(14), [xFrom[i], 185]); ePos.setValueAtTime(F(28), [xFrom[i], 0]);
        ePos.setValueAtTime(F(32), [xFrom[i], 0]);   ePos.setValueAtTime(F(42), [xFrom[i], 185]);
        easeKey(ePos, 1, 0, 20, 0, 15); easeKey(ePos, 2, 0, 88, 0, 20);
        easeKey(ePos, 3, 0, 20, 0, 85); easeKey(ePos, 4, 0, 25, 0, 85);
      }
    }
    mRow.remove();
    return fromItems;
  }

  /**
   * Batch 2 — Shape to Word Morph (line -> box1 -> word1 (>=1s hold) -> line -> box2 -> word2 (>=1s hold) -> line -> 0).
   */
  function addShapeToWordMorph(comp, ctrlPush, word1, word2, opts) {
    opts = opts || {};
    var fps = comp.frameRate || 30;
    function F(n) { return n / fps; }
    var colBox = opts.boxColor || [0.91, 0.64, 0.16, 1];
    var colTxt = opts.textColor || [0.08, 0.05, 0.03];
    var sz = opts.fontSize || 136;

    function makeBox(name) {
      var sh = comp.layers.addShape();
      sh.name = name; sh.motionBlur = true;
      if (ctrlPush) sh.parent = ctrlPush;
      sh.property("ADBE Transform Group").property("ADBE Position").setValue([0, 0]);
      var g = sh.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
      g.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Rect");
      g.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Color").setValue(colBox);
      var rSize = g.property("ADBE Vectors Group").property("ADBE Vector Shape - Rect").property("ADBE Vector Rect Size");
      rSize.setValueAtTime(F(2), [0, 12]);     rSize.setValueAtTime(F(8), [640, 12]);
      rSize.setValueAtTime(F(15), [640, 195]); rSize.setValueAtTime(F(55), [640, 195]);
      rSize.setValueAtTime(F(62), [580, 12]);  rSize.setValueAtTime(F(69), [620, 195]);
      rSize.setValueAtTime(F(109), [620, 195]);rSize.setValueAtTime(F(115), [580, 12]);
      rSize.setValueAtTime(F(118), [0, 12]);
      easeKey(rSize, 1, 0, 20, 0, 15); easeKey(rSize, 2, 0, 88, 0, 35); easeKey(rSize, 3, 0, 82, 0, 20);
      easeKey(rSize, 4, 0, 20, 0, 65); easeKey(rSize, 5, 0, 75, 0, 65); easeKey(rSize, 6, 0, 82, 0, 20);
      easeKey(rSize, 7, 0, 20, 0, 65); easeKey(rSize, 8, 0, 75, 0, 35); easeKey(rSize, 9, 0, 25, 0, 85);
      return sh;
    }

    var boxVis = makeBox("GEO_Morph_Box");
    var opVis = boxVis.property("ADBE Transform Group").property("ADBE Opacity");
    opVis.setValueAtTime(F(1), 0); opVis.setValueAtTime(F(2), 100);
    opVis.setValueAtTime(F(118), 100); opVis.setValueAtTime(F(119), 0);

    function addWord(copy, nm, in0, in1, out0, out1) {
      var w = comp.layers.addText(copy);
      w.name = nm; w.motionBlur = true;
      var td = w.property("Source Text").value;
      td.resetCharStyle(); td.font = opts.font || "Montserrat-ExtraBold"; td.fontSize = sz; td.tracking = -8;
      td.applyFill = true; td.fillColor = colTxt; td.justification = ParagraphJustification.CENTER_JUSTIFY;
      w.property("Source Text").setValue(td);
      var r = w.sourceRectAtTime(0, false);
      w.property("ADBE Transform Group").property("ADBE Anchor Point").setValue([r.left + r.width * 0.5, r.top + r.height * 0.5]);
      if (ctrlPush) w.parent = ctrlPush;
      w.inPoint = F(in0); w.outPoint = F(out1 + 1);
      var pos = w.property("ADBE Transform Group").property("ADBE Position");
      pos.setValueAtTime(F(in0), [0, 195]); pos.setValueAtTime(F(in1), [0, 0]);
      pos.setValueAtTime(F(out0), [0, 0]);  pos.setValueAtTime(F(out1), [0, -195]);
      easeKey(pos, 1, 0, 20, 0, 15); easeKey(pos, 2, 0, 88, 0, 20);
      easeKey(pos, 3, 0, 20, 0, 85); easeKey(pos, 4, 0, 25, 0, 85);
      var m = makeBox("MATTE_" + nm); m.inPoint = F(in0); m.outPoint = F(out1 + 1);
      m.moveBefore(w); w.setTrackMatte(m, TrackMatteType.ALPHA);
      return w;
    }

    var w1 = addWord(word1 || "BUILD", "WORD_1", 12, 20, 51, 57);
    var w2 = addWord(word2 || "SHIFT", "WORD_2", 66, 74, 105, 111);
    return { box: boxVis, word1: w1, word2: w2 };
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
    addCounterText: addCounterText,
    addContinuousPush: addContinuousPush,
    addSmoothTextAnimator: addSmoothTextAnimator,
    animateCharsMaskedRise: animateCharsMaskedRise,
    animateWordsSnapAccent: animateWordsSnapAccent,
    animateLinesOppositeSlide: animateLinesOppositeSlide,
    buildSmoothTitleComp: buildSmoothTitleComp,
    animateCharsMaskedRise4s: animateCharsMaskedRise4s,
    animateWordLayerScale4s: animateWordLayerScale4s,
    animateLinesOppositeSlide4s: animateLinesOppositeSlide4s,
    addFramedHeaderTitle: addFramedHeaderTitle,
    addStaggeredBarsTitle: addStaggeredBarsTitle,
    addTiltedBarsTitle: addTiltedBarsTitle,
    getEaseInOutSnippet: getEaseInOutSnippet,
    addBeatPulseNull: addBeatPulseNull,
    addTextUnderline: addTextUnderline,
    addWhipPanTransition: addWhipPanTransition,
    addZoomThroughTransition: addZoomThroughTransition,
    addColourShapeWipeTransition: addColourShapeWipeTransition,
    addCupZoomThroughTransition: addCupZoomThroughTransition,
    addMatchCutMorph: addMatchCutMorph,
    addMaskRevealTransition: addMaskRevealTransition,
    addPushTransition: addPushTransition,
    makeCircleShape: makeCircleShape,
    makeCoffeeBeanShape: makeCoffeeBeanShape,
    makeCoffeeCupBowlShape: makeCoffeeCupBowlShape,
    addLiquidWipe: addLiquidWipe,
    add3DCameraFlyThrough: add3DCameraFlyThrough,
    addSeamlessRotateZoom: addSeamlessRotateZoom,
    addTextPortal: addTextPortal,
    addSliceFlip: addSliceFlip,
    addObjectPass: addObjectPass,
    addAnticipationLaunch: addAnticipationLaunch,
    addSoftSpringWords: addSoftSpringWords,
    addSharedLetterMorph: addSharedLetterMorph,
    addShapeToWordMorph: addShapeToWordMorph
  };
})();
