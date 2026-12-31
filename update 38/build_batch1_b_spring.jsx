// build_batch1_b_spring.jsx
// Advanced Typography Batch 1 - Demo B: Soft Spring Words (max 1 gentle bounce, fast settle, zero jitter)
// 1080x1920, 30 fps, 4.0s (f000-f119), masked reveal, separate word layers, CTRL_Push null, AfterFX -s

$.evalFile("D:/Specialist/AE_Specialist/Motion_Design_Academy/09_Reusable_JSX/lib_motion.jsx");

(function () {
  var baseDir = "D:/Specialist/AE_Specialist/Motion_Design_Academy/Advanced_Typography_Easing/Batch1_New_Standard";
  var W = 1080, H = 1920, FPS = 30, DUR = 4.0;
  function F(n) { return n / FPS; }

  app.beginUndoGroup("Build Batch1 Demo B");
  try {
    var comp = MotionLib.setupComp("Batch1_B_Soft_Spring_Words", W, H, DUR, FPS, 180);
    MotionLib.addDepthBackground(comp, [0.05, 0.07, 0.12], [0.02, 0.03, 0.05], 50);

    // Master continuous push null (100% -> 104% across 0..4s)
    var ctrlPush = MotionLib.addContinuousPush(comp, 100, 104);

    // Eyebrow
    var eyebrow = MotionLib.addText(
      comp,
      "BATCH 01 // SOFT SPRING WORDS",
      "TXT_Eyebrow",
      26,
      [0.36, 0.88, 0.90],
      140,
      ParagraphJustification.CENTER_JUSTIFY
    );
    eyebrow.parent = ctrlPush;
    eyebrow.property("ADBE Transform Group").property("ADBE Position").setValue([0, 645 - 960]);
    var ebOp = eyebrow.property("ADBE Transform Group").property("ADBE Opacity");
    ebOp.setValueAtTime(F(2), 0);
    ebOp.setValueAtTime(F(12), 100);
    ebOp.setValueAtTime(F(98), 100);
    ebOp.setValueAtTime(F(108), 0);
    MotionLib.applyPresetCurve(ebOp, 1, 2, "snappy_in");
    MotionLib.applyPresetCurve(ebOp, 3, 4, "accel_out");

    var words = [
      { text: "MOVE",   y: 805,  color: [0.97, 0.97, 0.99], inF: 6,  outF: 102 },
      { text: "WITH",   y: 965,  color: [0.97, 0.97, 0.99], inF: 11, outF: 98  },
      { text: "WEIGHT", y: 1125, color: [0.36, 0.88, 0.90], inF: 16, outF: 94  }
    ];

    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      var lyr = comp.layers.addText(w.text);
      lyr.name = "WORD_" + w.text;
      lyr.motionBlur = true;

      var td = lyr.property("Source Text").value;
      td.resetCharStyle();
      td.font = "Montserrat-ExtraBold";
      td.fontSize = 136;
      td.tracking = -10;
      td.applyFill = true;
      td.fillColor = w.color;
      td.justification = ParagraphJustification.CENTER_JUSTIFY;
      lyr.property("Source Text").setValue(td);

      // Anchor point at exact visual center of each separate word layer
      var r = lyr.sourceRectAtTime(0, false);
      lyr.property("ADBE Transform Group").property("ADBE Anchor Point").setValue([r.left + r.width * 0.5, r.top + r.height * 0.5]);
      lyr.parent = ctrlPush;

      // Soft Spring: 1 gentle bounce (-8px / 103% scale), fast 20f settle, zero post-settle wobble
      // +200px hidden offset + tight inPoint/outPoint guarantees zero sliver leak before/after matte
      var yLoc = w.y - 960;
      lyr.inPoint = F(w.inF);
      lyr.outPoint = F(w.outF + 13);
      var pos = lyr.property("ADBE Transform Group").property("ADBE Position");
      pos.setValueAtTime(F(w.inF),      [0, yLoc + 200]); // completely below matte
      pos.setValueAtTime(F(w.inF + 11), [0, yLoc - 8]);   // 1 soft bounce past target
      pos.setValueAtTime(F(w.inF + 20), [0, yLoc]);       // locked settle
      pos.setValueAtTime(F(w.outF),     [0, yLoc]);       // hold end
      pos.setValueAtTime(F(w.outF + 12),[0, yLoc + 200]); // completely below matte before outPoint
      MotionLib.easeKey(pos, 1, 0, 20, 0, 15);
      MotionLib.easeKey(pos, 2, 0, 82, 0, 42);
      MotionLib.easeKey(pos, 3, 0, 88, 0, 20);
      MotionLib.easeKey(pos, 4, 0, 20, 0, 85);
      MotionLib.easeKey(pos, 5, 0, 25, 0, 85);

      var sc = lyr.property("ADBE Transform Group").property("ADBE Scale");
      sc.setValueAtTime(F(w.inF),      [88, 88, 100]);
      sc.setValueAtTime(F(w.inF + 11), [103, 103, 100]);   // matching 1 soft bounce
      sc.setValueAtTime(F(w.inF + 20), [100, 100, 100]);   // fast settle
      MotionLib.easeKey(sc, 1, 0, 20, 0, 20);
      MotionLib.easeKey(sc, 2, 0, 82, 0, 42);
      MotionLib.easeKey(sc, 3, 0, 88, 0, 20);

      // Alpha Track Matte for clean masked reveal
      var m = comp.layers.addShape();
      m.name = "MATTE_" + w.text;
      m.parent = ctrlPush;
      m.property("ADBE Transform Group").property("ADBE Position").setValue([0, yLoc]);
      var mg = m.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
      mg.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Rect").property("ADBE Vector Rect Size").setValue([920, 160]);
      mg.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Color").setValue([1, 1, 1, 1]);
      m.moveBefore(lyr);
      lyr.setTrackMatte(m, TrackMatteType.ALPHA);
    }

    app.project.save(new File(baseDir + "/Batch1_B_Soft_Spring_Words.aep"));
  } finally {
    app.endUndoGroup();
    app.quit();
  }
})();
