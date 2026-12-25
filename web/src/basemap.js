// Dessine un fond de carte sobre, sans photo. Comme une carte en ligne, la Terre
// est découpée en tuiles, redessinées à chaque niveau de zoom : tout reste net.
import { Event, GeographicTilingScheme, WebMercatorTilingScheme } from "cesium";
import { feature, mesh } from "topojson-client";
import world from "world-atlas/countries-50m.json";

const SEA = "#0d1417";
const LAND = "#1c2528";
const GRID = "rgb(150 175 185 / 9%)";
const BORDERS = "#445359";
const COASTS = "#80939a";

const TILE = 512; // pixels
const GRID_STEP = 5; // degrés
const DETAILED_BELOW = 12; // côtes précises quand une tuile fait moins de 12 degrés
const MAX_LEVEL = 11;

// La carte plate utilise la projection de Mercator, comme les cartes en ligne :
// les pays gardent leur forme. Le globe veut de simples degrés.
const MERCATOR_MAX_LAT = 85.05;
function mercatorY(lat) {
  const phi = (Math.max(-MERCATOR_MAX_LAT, Math.min(MERCATOR_MAX_LAT, lat)) * Math.PI) / 180;
  return (-Math.log(Math.tan(Math.PI / 4 + phi / 2)) * 180) / Math.PI;
}
const FLAT = { scheme: WebMercatorTilingScheme, toY: mercatorY, topSize: 360 };
const GLOBE = { scheme: GeographicTilingScheme, toY: (lat) => -lat, topSize: 180 };

/** Prépare un tracé (x = longitude, y vers le bas) et son cadre. */
function toShape(lines, isLand, toY) {
  const path = new Path2D();
  const box = { west: Infinity, east: -Infinity, north: Infinity, south: -Infinity };
  for (const line of lines) {
    let previous = line[0][0];
    line.forEach(([rawLon, lat], i) => {
      const y = toY(lat);
      // Longitudes déroulées : un pays à cheval sur 180° n'est pas coupé en deux.
      const lon = rawLon + 360 * Math.round((previous - rawLon) / 360);
      previous = lon;
      path[i === 0 ? "moveTo" : "lineTo"](lon, y);
      box.west = Math.min(box.west, lon);
      box.east = Math.max(box.east, lon);
      box.north = Math.min(box.north, y);
      box.south = Math.max(box.south, y);
    });
    // L'Antarctique fait le tour du globe : on ferme son contour par le pôle Sud.
    if (isLand && Math.abs(previous - line[0][0]) > 180) {
      box.south = toY(-90);
      path.lineTo(previous, box.south);
      path.lineTo(line[0][0], box.south);
    }
  }
  return { path, box };
}

function toMap(topology, toY) {
  const polygons = feature(topology, topology.objects.land).features.flatMap((f) => f.geometry.coordinates);
  // Chaque ligne n'existe qu'une fois. Une frontière sépare deux pays, une côte un seul.
  const toLines = (filter) => mesh(topology, topology.objects.countries, filter)
    .coordinates.map((line) => toShape([line], false, toY));
  return {
    land: polygons.map((rings) => toShape(rings, true, toY)),
    borders: toLines((a, b) => a !== b),
    coasts: toLines((a, b) => a === b),
  };
}

function drawTile(map, { toY, topSize }, x, y, size) {
  const west = x * size - 180;
  const north = y * size - topSize / 2;
  const scale = TILE / size; // pixels par degré
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = TILE;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = SEA;
  ctx.fillRect(0, 0, TILE, TILE);

  const margin = 6 / scale; // le halo d'une ligne voisine peut déborder ici
  function drawShapes(shapes, draw) {
    for (const { path, box } of shapes) {
      for (const shift of [-360, 0, 360]) {
        const visible = box.west + shift < west + size + margin && box.east + shift > west - margin
          && box.north < north + size + margin && box.south > north - margin;
        if (!visible) continue;
        ctx.setTransform(scale, 0, 0, scale, (shift - west) * scale, -north * scale);
        draw(path);
      }
    }
  }

  ctx.fillStyle = LAND;
  drawShapes(map.land, (path) => ctx.fill(path, "evenodd"));

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = GRID;
  for (let deg = -180; deg <= 180; deg += GRID_STEP) {
    ctx.fillRect((deg - west) * scale - 0.75, 0, 1.5, TILE);
    ctx.fillRect(0, (toY(deg) - north) * scale - 0.75, TILE, 1.5);
  }

  ctx.lineJoin = "round";
  for (const [shapes, color, width] of [[map.borders, BORDERS, 1.4], [map.coasts, COASTS, 1.7]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width / scale;
    drawShapes(shapes, (path) => ctx.stroke(path));
  }
  return canvas;
}

/** Fournit les tuiles à Cesium, à la place d'un serveur d'images. */
export function basemapProvider(flat) {
  const projection = flat ? FLAT : GLOBE;
  const tilingScheme = new projection.scheme();
  const simpleMap = toMap(world, projection.toY);
  let detailedMap; // chargée au premier zoom, car elle pèse 3,6 Mo
  function loadDetailedMap() {
    detailedMap ??= import("world-atlas/countries-10m.json")
      .then((module) => toMap(module.default, projection.toY));
    return detailedMap;
  }
  return {
    tilingScheme,
    rectangle: tilingScheme.rectangle,
    // On annonce des tuiles deux fois plus petites : Cesium les affiche plus serrées,
    // donc deux fois plus nettes.
    tileWidth: TILE / 2,
    tileHeight: TILE / 2,
    minimumLevel: 0,
    maximumLevel: MAX_LEVEL,
    hasAlphaChannel: false,
    errorEvent: new Event(),
    getTileCredits: () => [],
    pickFeatures: () => undefined,
    requestImage: async (x, y, level) => {
      const size = projection.topSize / 2 ** level; // largeur de la tuile en degrés
      return drawTile(size > DETAILED_BELOW ? simpleMap : await loadDetailedMap(), projection, x, y, size);
    },
  };
}
