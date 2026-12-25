// Dessine les navires en alerte : un point rouge fin par navire.
import { Cartesian3, Color, CustomDataSource, NearFarScalar } from "cesium";

const RED = Color.fromCssColorString("#ff3b50");
const DARK = Color.fromCssColorString("#1a0308");
// De près, le sol ne coupe pas le point en deux ; de loin, la Terre le cache bien.
export const ALWAYS_ON_TOP_METERS = 4e6;

/** Viseur posé sur le navire choisi. */
export function targetIcon() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 80; // affiché plus petit pour rester net
  const ctx = canvas.getContext("2d");
  ctx.translate(40, 40);
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 4;
  for (let corner = 0; corner < 4; corner += 1) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(36, 20);
    ctx.lineTo(36, 36);
    ctx.lineTo(20, 36);
    ctx.stroke();
  }
  return canvas;
}

export function shipsLayer(alerts) {
  const source = new CustomDataSource("navires");
  for (const alert of alerts.features) {
    const [lon, lat] = alert.geometry.coordinates;
    source.entities.add({
      id: String(alert.properties.id),
      position: Cartesian3.fromDegrees(lon, lat),
      point: {
        pixelSize: 5,
        color: RED,
        outlineColor: DARK, // sépare les points voisins
        outlineWidth: 1,
        scaleByDistance: new NearFarScalar(1e5, 1.4, 1e7, 0.6),
        disableDepthTestDistance: ALWAYS_ON_TOP_METERS,
      },
    });
  }
  return source;
}
