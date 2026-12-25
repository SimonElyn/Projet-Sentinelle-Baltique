// Dessine les navires en alerte. Ceux qui se touchent à l'écran sont regroupés
// sous un chiffre, qui se sépare quand on zoome.
import { Cartesian3, CustomDataSource, EntityCluster } from "cesium";

const RED = "#ff4a5e";
const DARK = "rgb(20 4 10 / 88%)";
const SIZE = 80; // pixels du dessin, affiché deux fois plus petit pour rester net
const CENTER = SIZE / 2;
const CLUSTER_PIXELS = 1; // écart minimal entre deux icônes
// De près, le sol ne coupe pas l'icône en deux ; de loin, la Terre la cache bien.
export const ALWAYS_ON_TOP_METERS = 4e6;

function draw(paint) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  ctx.translate(CENTER, CENTER);
  paint(ctx);
  return canvas;
}

function disc(ctx, radius) {
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, 2 * Math.PI);
}

/** Navire vu du dessus, dans un anneau rempli selon le risque (0 à 1). */
function shipIcon(score) {
  return draw((ctx) => {
    ctx.fillStyle = DARK;
    disc(ctx, 27);
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = "rgb(255 74 94 / 28%)";
    ctx.stroke();
    ctx.strokeStyle = RED;
    ctx.shadowColor = RED;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(0, 0, 27, -Math.PI / 2, -Math.PI / 2 + score * 2 * Math.PI);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.moveTo(0, -17);
    ctx.quadraticCurveTo(9, -7, 8, 14);
    ctx.lineTo(-8, 14);
    ctx.quadraticCurveTo(-9, -7, 0, -17);
    ctx.fill();
  });
}

function clusterIcon(count) {
  return draw((ctx) => {
    ctx.fillStyle = DARK;
    disc(ctx, 30);
    ctx.fill();
    ctx.shadowColor = RED;
    ctx.shadowBlur = 10;
    ctx.lineWidth = 4;
    ctx.strokeStyle = RED;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#fff";
    ctx.font = '700 30px "Oxanium Variable", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(count, 0, 2);
  });
}

/** Viseur posé sur le navire choisi. */
export function targetIcon() {
  return draw((ctx) => {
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
  });
}

export function shipsLayer(alerts) {
  const source = new CustomDataSource("navires");
  source.clustering = new EntityCluster({
    enabled: true, pixelRange: CLUSTER_PIXELS, minimumClusterSize: 2,
  });
  source.clustering.clusterEvent.addEventListener((entities, { label, billboard }) => {
    label.show = false;
    billboard.show = true;
    billboard.id = entities; // le clic renvoie la liste des navires du groupe
    billboard.image = clusterIcon(entities.length);
    billboard.scale = 0.5;
    billboard.disableDepthTestDistance = ALWAYS_ON_TOP_METERS;
  });
  for (const alert of alerts.features) {
    const [lon, lat] = alert.geometry.coordinates;
    source.entities.add({
      id: String(alert.properties.id),
      position: Cartesian3.fromDegrees(lon, lat),
      billboard: {
        image: shipIcon(alert.properties.score),
        scale: 0.45,
        disableDepthTestDistance: ALWAYS_ON_TOP_METERS,
      },
    });
  }
  return source;
}
