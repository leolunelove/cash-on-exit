// All fittings are in vehicle space before the static merge. Separate
// hardware on each leaf follows both the opening swing and the drive-off.
export function fitBulkhead(w) {
  const box = w.box.bind(w),
    rubber = "#1c2424",
    iron = "#414948",
    rib = "#787f79";
  const wall = w.library.materials.metal;
  box(0, 1.11, 9.267, 2.11, 2.13, 0.022, wall);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const x = side * (0.104 + i * 0.245);
      box(x, 0.6, 9.235, 0.156, 0.92, 0.043, iron);
      box(x, 0.6, 9.205, 0.116, 0.846, 0.021, rib);
    }
    box(side * 0.985, 1.121, 9.205, 0.084, 2.13, 0.108, rubber);
    for (let i = 0; i < 6; i++)
      box(
        side * 0.989,
        0.235 + i * 0.367,
        9.149,
        0.025,
        0.025,
        0.013,
        "#a8a59b",
      );
  }
  for (const h of [0.14, 1.097, 2.095])
    box(0, h, 9.201, 2.12, 0.062, 0.075, rib);
  // Recessed intercom behind a stamped vent.
  box(-0.084, 1.651, 9.192, 1.125, 0.567, 0.057, iron);
  box(-0.084, 1.651, 9.156, 1.034, 0.485, 0.029, rubber);
  for (let n = 0; n < 12; n++)
    box(
      -0.084,
      1.437 + n * 0.039,
      9.13,
      1.021,
      0.015,
      0.041,
      "#515754",
    ).rotation.x = -0.38;
  for (const x of [-0.44, 0.254])
    box(x, 1.65, 9.099, 0.016, 0.49, 0.018, rubber);
  // First aid tin with rolled edges, clasp and a faded enamel cross.
  box(0.735, 1.551, 9.15, 0.361, 0.453, 0.141, "#304b40");
  box(0.735, 1.551, 9.066, 0.343, 0.422, 0.052, "#426254");
  for (const [width, height] of [
    [0.16, 0.054],
    [0.054, 0.16],
  ])
    box(0.735, 1.579, 9.036, width, height, 0.008, "#dcd5ba");
  for (const y of [1.355, 1.75]) box(0.735, y, 9.032, 0.065, 0.078, 0.023, rib);
  box(-0.814, 1.54, 9.14, 0.12, 0.311, 0.125, rubber);
  for (const x of [-0.843, -0.807, -0.771])
    box(x, 1.61, 9.075, 0.02, 0.033, 0.01, "#928a74");
  w.cable(
    [
      [-0.811, 1.405, 9.15],
      [-0.814, 1.203, 9.101],
      [-0.592, 1.135, 9.133],
      [-0.44, 1.432, 9.183],
    ],
    0.008,
    rubber,
  );
  for (const z of [6.53, 7.34, 8.36, 9.08]) {
    box(0, 2.21, z, 2.198, 0.061, 0.117, rib);
    for (const x of [-0.874, 0.874]) box(x, 2.18, z, 0.061, 0.026, 0.14, iron);
  }
  // Tie-down channels run the length of the nonslip load floor.
  for (const side of [-1, 1]) {
    box(side * 0.42, 0.017, 7.615, 0.066, 0.013, 3.325, iron);
    for (let i = 0; i < 17; i++)
      box(side * 0.42, 0.026, 6.075 + i * 0.192, 0.023, 0.006, 0.083, rubber);
  }
}
export function fitRearDoor(w, leaf, width, glass) {
  const raised = (x, y, z, b, h, d, m) =>
    w.box(x, y, z, b, h, d, m, false, leaf);
  for (const side of [-1, 1]) {
    const face = side * 0.06;
    // Rubber trims, lower kick plate, rivet lines and worn stripe.
    raised(width / 2, 0.172, face, width - 0.105, 0.179, 0.032, "#505754");
    for (const x of [0.109, width - 0.109]) {
      raised(x, 0.719, face, 0.039, 1.11, 0.023, "#797f76");
      for (const y of [0.157, 0.485, 0.829, 1.202])
        raised(x, y, side * 0.076, 0.017, 0.017, 0.009, "#343a36");
    }
    raised(width * 0.5, 1.269, face, width - 0.163, 0.024, 0.023, "#384344");
    raised(0.209, 0.961, face, 0.087, 0.349, 0.027, "#9b9f94");
    raised(0.209, 0.961, side * 0.077, 0.052, 0.272, 0.012, "#646b64");
    for (let j = 0; j < 7; j++)
      raised(
        0.216 + j * 0.088,
        0.194,
        side * 0.078,
        0.065,
        0.07,
        0.006,
        j % 2 ? "#b29654" : "#272b27",
      ).rotation.z = 0.29;
    raised(width - 0.233, 1.067, side * 0.064, 0.093, 0.235, 0.023, "#333938");
    raised(width - 0.234, 1.16, side * 0.078, 0.056, 0.018, 0.012, "#a0452a");
  }
  // Condensation catches ambient light. In the rain faint rivulets run
  // down the glass. Texture coordinates stay fixed to the moving window.
  const wet = w.siteId === "wash";
  glass.customProgramCacheKey = () => "rear-glass-" + wet;
  glass.onBeforeCompile = (shader) => {
    shader.uniforms.glassClock = w.glassClock ??= { value: 0 };
    shader.vertexShader =
      "varying vec2 pane;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\npane=uv;",
      );
    shader.fragmentShader =
      `varying vec2 pane;uniform float glassClock;
   float paneNoise(vec2 v){vec3 h=fract(v.xyx*vec3(.103,.107,.116));h+=dot(h,h.zyx+19.7);return fract((h.x+h.y)*h.z);}
   ` +
      shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
   vec2 border=min(pane,vec2(.876,.76)-pane);
   float frost=1.-smoothstep(0.,.092,min(border.x,border.y));
   float grit=paneNoise(floor(pane*330.));
   float mist=frost*(.68+.32*grit);
   ${
     wet
       ? `
   vec2 drops=pane*vec2(41.,13.);
   float phase=paneNoise(vec2(floor(drops.x),.19));
   drops.y+=glassClock*(.29+phase*.65)+phase*37.;
   vec2 loc=fract(drops)-.5;
   float line=1.-smoothstep(.03,.134,abs(loc.x+.035*sin(loc.y*8.)));
   mist+=step(.42,phase)*line*(.34-.38*loc.y);
   mist+=.54*(1.-smoothstep(.12,.241,length(loc*vec2(1.,2.))))*phase;
   `
       : ""
   }
   diffuseColor.a=clamp(.274+.28*mist+.051*grit,.24,.79);
   outgoingLight+=vec3(.095,.121,.13)*mist;
   #include <opaque_fragment>`,
      );
  };
}
