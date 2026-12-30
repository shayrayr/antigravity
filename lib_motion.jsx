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
    addPushTransition: addPushTransition
  };
})();
