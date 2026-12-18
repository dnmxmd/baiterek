/* Baiterek, Astana -- tunables. Heights are metres / 10, so the tower is 9.7 tall. */
window.LB = window.LB || {};
(function (L) {
  'use strict';

  const C = L.config = {
    WIDTH: 1080, HEIGHT: 1920,
    FPS: 30,
    LOOP_SECONDS: 13.0,
    START_ANGLE: 24.0,
    BACKGROUND: [5, 6, 11],
    SEED: 97,

    INTRO_SECONDS: 4.5,
    INTRO_FLIGHT: 0.22,
    INTRO_DOTS: 40000,
    INTRO_DOT_SIZE: 2.6,
    INTRO_TURNS: 1.3,
    INTRO_GLOW: 0.14,

    /* the sphere warming up from night to lit, over the same window as the dust */
    GLOW_START: 0.55, GLOW_END: 1.05,
    GLOW_PULSE: 0.07,

    /* --- the monument --- */
    TOWER_TOP: 11.10,         /* 97 m of tower, plus mast and flag */
    SPHERE_CENTRE: 8.58,
    SPHERE_RADIUS: 1.10,      /* 22 m across */
    SHAFT_BOTTOM: 0.62,
    SHAFT_TOP: 7.35,
    SHAFT_MEMBERS: 7,        /* per helix family; two families cross into a diagrid */
    SHAFT_TWIST: 1.18,
    SHAFT_RINGS: 9,
    CROWN_BRANCHES: 12,
    MEMBER_RADIUS: 0.050,
    PLAZA_RADIUS: 5.4,

    /* profile of the hyperboloid shaft: radius against height */
    PROFILE_Y: [0.00, 0.62, 1.60, 3.20, 4.60, 5.60, 6.50, 7.35],
    PROFILE_R: [1.62, 1.44, 1.06, 0.70, 0.54, 0.55, 0.66, 0.86],

    BIRDS: true,
    BIRD_COUNT: 5,
    BIRD_SPAN: 1.45,
    BIRD_FLAPS: 11,

    CAPSULE: true,

    FLAG: true,
    FLAG_WIDTH: 1.56,
    FLAG_HEIGHT: 0.78,
    MAST_LENGTH: 1.45,

    CLOSEUP_ZOOM: 2.3,
    CLOSEUP_TIMES: [0.18, 0.40, 0.62, 0.86],
    CLOSEUP_SLOWDOWN: 0.58,

    CAMERA_TILT: 9.0,
    CAMERA_DISTANCE: 26.0,
    VIEW_WIDTH: 7.6,
    CENTER_HEIGHT: 5.30,

    CHAR_SIZE: 10,
    LINE_HEIGHT: 0.95,
    BOLD: true,
    CELL_FILL: 0.56,
    BRIGHTNESS: 1.22,
    OUTLINE: 0.55,
    PREVIEW_DETAIL: 0.45,

    /* --- palette --- */
    STEEL_LIGHT: [240, 244, 252], STEEL_DARK: [74, 88, 116],
    GOLD_LIGHT: [255, 222, 128], GOLD_MID: [238, 168, 44], GOLD_DARK: [120, 64, 12],
    GOLD_SEAM: [86, 48, 14],
    GLASS_LIGHT: [255, 206, 112], GLASS_DARK: [112, 66, 20],
    STONE_LIGHT: [166, 172, 188], STONE_DARK: [44, 50, 64],
    PLAZA_LIGHT: [62, 72, 94], PLAZA_DARK: [12, 14, 22],
    LIFT_COLOR: [188, 236, 255],
    BIRD_LIGHT: [252, 240, 214], BIRD_MID: [226, 176, 86], BIRD_EDGE: [78, 56, 30],
    FLAG_FIELD: [38, 190, 214], FLAG_SHADE: [10, 92, 112],
    FLAG_GOLD: [253, 201, 42], FLAG_GOLD_DARK: [150, 108, 16],
    DUST_COLOR: [176, 214, 255],

    USERNAME: 'dimash.dev',
    HUD_SIZE: 25,
    HUD_MARGIN: 56,
    HUD_COLOR: 'rgb(196,192,184)',
    HUD_DIM: 'rgb(132,130,126)',
    FONT_STACK: '"JetBrains Mono","Cascadia Mono",Consolas,"DejaVu Sans Mono",Menlo,"Courier New",monospace'
  };

  /* material ids */
  L.M = {
    EMPTY: 0, STEEL: 1, GOLD: 2, GLASS: 3, STONE: 4,
    PLAZA: 5, LIFT: 6, BIRD: 7, SPARK: 8, FLAG: 9
  };

  L.TOKENS = [
    [' ', ' ', ' '],
    ['|:', 'steel[]', 'baiterek()'],
    ['o*', 'gold()', 'samruk{}egg'],
    [':.', 'glass[]', 'panel{}'],
    ['..', 'base=', 'stone[]='],
    [',.', 'astana;', 'plaza()'],
    ['i;', 'lift()', '01'],
    ['\\/', 'fly()', 'samruk{}'],
    ['o', 'o', '@'],
    ['-=', 'flag()', 'qazaqstan']
  ];

  /* lighting */
  L.TAU = Math.PI * 2;
  L.GOLDEN = Math.PI * (3 - Math.sqrt(5));
  L.DOME_CENTER = [0.0, 0.0, 0.0];
  C.KEY_LIGHT = (function (v) {
    const n = Math.hypot(v[0], v[1], v[2]); return [v[0] / n, v[1] / n, v[2] / n];
  })([-0.46, 0.62, 0.64]);
  C.RIM_LIGHT = (function (v) {
    const n = Math.hypot(v[0], v[1], v[2]); return [v[0] / n, v[1] / n, v[2] / n];
  })([0.82, 0.30, 0.12]);
})(window.LB);
