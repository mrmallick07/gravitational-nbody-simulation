// Generate a static, non-georeferenced mask for the Earth shader.
import { feature } from "topojson-client";
import { geoEquirectangular, geoPath } from "d3-geo";
import { readFileSync, writeFileSync } from "node:fs";
const topology = JSON.parse(
  readFileSync("node_modules/world-atlas/land-110m.json"),
);
const path = geoPath(
  geoEquirectangular()
    .translate([1024, 512])
    .scale(1024 / Math.PI),
).digits(1);
writeFileSync(
  "public/land.svg",
  `<svg xmlns="http://www.w3.org/2000/svg" width="2048" height="1024"><path fill="white" d="${path(feature(topology, topology.objects.land))}"/></svg>`,
);
