// Dev-only contact sheet of actual WebGL renders for the preset picker.
import { Universe, opts } from "./scene";
import { preset } from "./presets";
import { Engine } from "./physics";
export async function preview(world: Universe) {
  await world.map.image?.decode?.().catch(() => {});
  const size = 96,
    strip = document.createElement("canvas");
  strip.width = size;
  strip.height = size * 8;
  strip.style.cssText = "position:fixed;top:0;left:0;z-index:999;";
  document.body.append(strip);
  const c = strip.getContext("2d")!;
  world.renderer.setPixelRatio(1);
  world.renderer.setSize(288, 288, false);
  world.camera.aspect = 1;
  for (let i = 0; i < 8; i++) {
    const setup = preset(i),
      s = setup.state,
      sim = new Engine(s);
    opts.orbits = i === 1 || i === 2;
    world.load(s, i, setup);
    world.camera.position.multiplyScalar(
      [0.64, 0.85, 0.61, 0.95, 0.75, 0.55, 0.71, 0.58][i],
    );
    opts.scale = [1.45, 2, 1.6, 2, 1.7, 1.9, 1.8, 1.08][i];
    const steps = [1100, 0, 0, 2600, 2500, 20, 555, 0][i];
    for (let j = 0; j < steps; j++) {
      sim.step();
      if (j % 5 === 0) world.samples(s, [s.b.map((b) => b.p)]);
    }
    opts.labels = false;
    opts.barycentre = false;
    world.draw(s, sim.a, 0.001, false);
    c.drawImage(world.canvas, 0, i * size, size, size);
  }
  world.canvas.style.display = "none";
  document.title = "Orbit Lab preview strip";
}
