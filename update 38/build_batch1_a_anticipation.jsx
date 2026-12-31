// build_batch1_a_anticipation.jsx
// Advanced Typography Batch 1 - Demo A: Masked Rise -> 12f Center Hold -> 5f 16px/97% Anticipation -> 120px Up Launch + 104% Overshoot -> 3f Follow-through
// 1080x1920, 30 fps, 4.0s (f000-f119), CTRL_Push null, AfterFX -s

$.evalFile("D:/Specialist/AE_Specialist/Motion_Design_Academy/09_Reusable_JSX/lib_motion.jsx");

(function () {
  var baseDir = "D:/Specialist/AE_Specialist/Motion_Design_Academy/Advanced_Typography_Easing/Batch1_New_Standard";
  var W = 1080, H = 1920, FPS = 30, DUR = 4.0;
  function F(n) { return n / FPS; }

  app.beginUndoGroup("Build Batch1 Demo A");
  try {
    var comp = MotionLib.setupComp("Batch1_A_Anticipation_Overshoot", W, H, DUR, FPS, 180);
    MotionLib.addDepthBackground(comp, [0.10, 0.08, 0.07], [0.04, 0.03, 0.03], 50);

    // Master continuous push null (100% -> 104% across 0..4s)
    var ctrlPush = MotionLib.addContinuousPush(comp, 100, 104);

    // Eyebrow (+30% size: 34px, positioned above final hero y=840)
    var eyebrow = MotionLib.addText(
      comp,
      "BATCH 01 // ANTICIPATION & FOLLOW-THROUGH",
      "TXT_Eyebrow",
      34,
      [0.91, 0.64, 0.16],
      60,
      ParagraphJustification.CENTER_JUSTIFY
    );
    eyebrow.parent = ctrlPush;
    eyebrow.property("ADBE Transform Group").property("ADBE Position").setValue([0, 695 - 960]);
    var ebOp = eyebrow.property("ADBE Transform Group").property("ADBE Opacity");
    ebOp.setValueAtTime(F(2), 0);
    ebOp.setValueAtTime(F(12), 100);
    ebOp.setValueAtTime(F(98), 100);
    ebOp.setValueAtTime(F(108), 0);
    MotionLib.applyPresetCurve(ebOp, 1, 2, "snappy_in");
    MotionLib.applyPresetCurve(ebOp, 3, 4, "accel_out");

    function addRectMatte(name, cx, cy, w, h) {
      var m = comp.layers.addShape();
      m.name = name;
      m.parent = ctrlPush;
      m.property("ADBE Transform Group").property("ADBE Position").setValue([cx - 540, cy - 960]);
      var g = m.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
      g.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Rect").property("ADBE Vector Rect Size").setValue([w, h]);
      g.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Color").setValue([1, 1, 1, 1]);
      return m;
    }

    // 1. HERO HEADLINE: "SHIFT FOCUS" (120px)
    // f004->f016: masked rise to screen center (y=960, local 0)
    // f016->f028: 12f hold at center
    // f028->f033: 5f visible anticipation (+16px down, 97% scale)
    // f033->f045: launch up 120px to y=840 (local -120) with single 104% overshoot
    // f045->f053: soft settle to 100%
    // f100->f114: clean masked exit
    var hero = comp.layers.addText("SHIFT FOCUS");
    hero.name = "HERO_Shift_Focus";
    hero.motionBlur = true;
    var htd = hero.property("Source Text").value;
    htd.resetCharStyle();
    htd.font = "Montserrat-ExtraBold";
    htd.fontSize = 120;
    htd.tracking = -10;
    htd.applyFill = true;
    htd.fillColor = [0.97, 0.95, 0.91];
    htd.justification = ParagraphJustification.CENTER_JUSTIFY;
    hero.property("Source Text").setValue(htd);
    var hr = hero.sourceRectAtTime(0, false);
    hero.property("ADBE Transform Group").property("ADBE Anchor Point").setValue([hr.left + hr.width * 0.5, hr.top + hr.height * 0.5]);
    hero.parent = ctrlPush;

    var hPos = hero.property("ADBE Transform Group").property("ADBE Position");
    hPos.setValueAtTime(F(4),   [0, 190]);   // hidden below matte bottom (y=1030)
    hPos.setValueAtTime(F(16),  [0, 0]);     // screen center y=960
    hPos.setValueAtTime(F(28),  [0, 0]);     // 12f center hold
    hPos.setValueAtTime(F(33),  [0, 16]);    // 5f visible anticipation (+16px down)
    hPos.setValueAtTime(F(45),  [0, -126]);  // 120px upward launch + slight overshoot
    hPos.setValueAtTime(F(53),  [0, -120]);  // soft settle at y=840
    hPos.setValueAtTime(F(100), [0, -120]);  // hold
    hPos.setValueAtTime(F(114), [0, 190]);   // masked exit before f119
    MotionLib.easeKey(hPos, 1, 0, 20, 0, 15);
    MotionLib.easeKey(hPos, 2, 0, 88, 0, 20);
    MotionLib.easeKey(hPos, 3, 0, 20, 0, 45);
    MotionLib.easeKey(hPos, 4, 0, 65, 0, 20);
    MotionLib.easeKey(hPos, 5, 0, 88, 0, 35);
    MotionLib.easeKey(hPos, 6, 0, 88, 0, 20);
    MotionLib.easeKey(hPos, 7, 0, 20, 0, 85);
    MotionLib.easeKey(hPos, 8, 0, 25, 0, 85);

    var hScale = hero.property("ADBE Transform Group").property("ADBE Scale");
    hScale.setValueAtTime(F(28), [100, 100, 100]);
    hScale.setValueAtTime(F(33), [97, 97, 100]);   // 5f anticipation 97%
    hScale.setValueAtTime(F(45), [104, 104, 100]); // single 104% overshoot
    hScale.setValueAtTime(F(53), [100, 100, 100]); // soft settle
    MotionLib.easeKey(hScale, 1, 0, 20, 0, 45);
    MotionLib.easeKey(hScale, 2, 0, 65, 0, 20);
    MotionLib.easeKey(hScale, 3, 0, 88, 0, 35);
    MotionLib.easeKey(hScale, 4, 0, 88, 0, 20);

    // Matte covers y=750..1030 (center y=890, height=280) so both center hold (y=960) and launched position (y=840) are crisp, while y=1150 is hidden
    var mHero = addRectMatte("MATTE_Hero", 540, 890, 960, 280);
    mHero.moveBefore(hero);
    hero.setTrackMatte(mHero, TrackMatteType.ALPHA);

    // 2. FOLLOW-THROUGH UNDERLINE (3f after launch f033 -> f036..f048, settle f056)
    var uLine = comp.layers.addShape();
    uLine.name = "GEO_Underline_Follow";
    uLine.motionBlur = true;
    uLine.parent = ctrlPush;
    uLine.property("ADBE Transform Group").property("ADBE Position").setValue([0, 928 - 960]);
    var ug = uLine.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
    var up = ug.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Group");
    var ush = new Shape();
    ush.vertices = [[-360, 0], [360, 0]];
    ush.closed = false;
    up.property("ADBE Vector Shape").setValue(ush);
    var ust = ug.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Stroke");
    ust.property("ADBE Vector Stroke Color").setValue([0.91, 0.64, 0.16, 1]);
    ust.property("ADBE Vector Stroke Width").setValue(9);
    ust.property("ADBE Vector Stroke Line Cap").setValue(2);
    var utrim = ug.property("ADBE Vectors Group").addProperty("ADBE Vector Filter - Trim");
    var uStart = utrim.property("ADBE Vector Trim Start");
    var uEnd = utrim.property("ADBE Vector Trim End");
    uStart.setValueAtTime(F(36), 50);
    uStart.setValueAtTime(F(48), 0);
    uStart.setValueAtTime(F(96), 0);
    uStart.setValueAtTime(F(108), 50);
    MotionLib.applyPresetCurve(uStart, 1, 2, "whip_in");
    MotionLib.applyPresetCurve(uStart, 3, 4, "accel_out");
    uEnd.setValueAtTime(F(36), 50);
    uEnd.setValueAtTime(F(48), 100);
    uEnd.setValueAtTime(F(96), 100);
    uEnd.setValueAtTime(F(108), 50);
    MotionLib.applyPresetCurve(uEnd, 1, 2, "whip_in");
    MotionLib.applyPresetCurve(uEnd, 3, 4, "accel_out");

    var uScale = uLine.property("ADBE Transform Group").property("ADBE Scale");
    uScale.setValueAtTime(F(36), [95, 100, 100]);
    uScale.setValueAtTime(F(48), [104, 100, 100]);
    uScale.setValueAtTime(F(56), [100, 100, 100]);
    MotionLib.easeKey(uScale, 1, 0, 20, 0, 25);
    MotionLib.easeKey(uScale, 2, 0, 85, 0, 40);
    MotionLib.easeKey(uScale, 3, 0, 88, 0, 25);

    // 3. FOLLOW-THROUGH SUBTEXT (+30% size: 38px, tracking 12 -> fits comfortably inside safe zone)
    var sub = comp.layers.addText("PRECISION TIMING & FOLLOW-THROUGH");
    sub.name = "SUB_Follow";
    sub.motionBlur = true;
    var std = sub.property("Source Text").value;
    std.resetCharStyle();
    std.font = "Montserrat-Bold";
    std.fontSize = 38;
    std.tracking = 12;
    std.applyFill = true;
    std.fillColor = [0.85, 0.81, 0.76];
    std.justification = ParagraphJustification.CENTER_JUSTIFY;
    sub.property("Source Text").setValue(std);
    var sr = sub.sourceRectAtTime(0, false);
    sub.property("ADBE Transform Group").property("ADBE Anchor Point").setValue([sr.left + sr.width * 0.5, sr.top + sr.height * 0.5]);
    sub.parent = ctrlPush;

    var sPos = sub.property("ADBE Transform Group").property("ADBE Position");
    var sy = 1005 - 960;
    sPos.setValueAtTime(F(36),  [0, sy + 90]);
    sPos.setValueAtTime(F(49),  [0, sy - 4]);
    sPos.setValueAtTime(F(56),  [0, sy]);
    sPos.setValueAtTime(F(96),  [0, sy]);
    sPos.setValueAtTime(F(108), [0, sy + 90]);
    MotionLib.easeKey(sPos, 1, 0, 20, 0, 20);
    MotionLib.easeKey(sPos, 2, 0, 88, 0, 35);
    MotionLib.easeKey(sPos, 3, 0, 85, 0, 20);
    MotionLib.easeKey(sPos, 4, 0, 20, 0, 85);
    MotionLib.easeKey(sPos, 5, 0, 25, 0, 85);

    var mSub = addRectMatte("MATTE_Sub", 540, 1005, 1000, 76);
    mSub.moveBefore(sub);
    sub.setTrackMatte(mSub, TrackMatteType.ALPHA);

    app.project.save(new File(baseDir + "/Batch1_A_Anticipation_Overshoot.aep"));
  } finally {
    app.endUndoGroup();
    app.quit();
  }
})();
