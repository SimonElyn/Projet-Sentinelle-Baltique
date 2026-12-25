import {
  ArcType, BoundingSphere, Cartesian3, Color, GeoJsonDataSource, HeadingPitchRange, ImageryLayer,
  Math as CesiumMath, NearFarScalar, PolylineDashMaterialProperty,
  ScreenSpaceEventType, Viewer,
} from "cesium";
import "cesium/Build/Cesium/Widgets/widgets.css";
import { useEffect, useRef } from "react";
import { hologramProvider } from "./hologram.js";
import { ALWAYS_ON_TOP_METERS, shipsLayer, targetIcon } from "./ships.js";

const CABLE_COLORS = {
  telecom: Color.fromCssColorString("#c58bff"),
  power: Color.fromCssColorString("#ffe27a"),
  unknown: Color.fromCssColorString("#8fa6b8"),
  pipeline: Color.fromCssColorString("#ff9d3c"),
};

// Point visé, inclinaison de la caméra (-90 = vue du dessus) et distance en mètres.
const VIEWS = {
  planet: { lon: 15, lat: 38, pitch: -90, range: 13_500_000 },
  baltic: { lon: 20.5, lat: 59, pitch: -48, range: 2_400_000 },
};
const ALERT_VIEW = { pitch: -60, range: 60_000 };
const CLOSEST_METERS = 8_000;

// Mêmes limites que le filtre des positions dans sentinelle/ais.py.
const ZONE = [9, 53, 31, 53, 31, 66, 9, 66, 9, 53];

function flyTo(viewer, { lon, lat, pitch, range }, duration) {
  viewer.camera.flyToBoundingSphere(new BoundingSphere(Cartesian3.fromDegrees(lon, lat)), {
    offset: new HeadingPitchRange(0, CesiumMath.toRadians(pitch), range),
    duration,
  });
}

function createViewer(container) {
  const viewer = new Viewer(container, {
    baseLayer: new ImageryLayer(hologramProvider()),
    skyBox: false,
    // L'image n'est redessinée que si quelque chose change : économise la machine.
    requestRenderMode: true,
    animation: false, timeline: false, geocoder: false, homeButton: false, infoBox: false,
    baseLayerPicker: false, sceneModePicker: false, navigationHelpButton: false,
    fullscreenButton: false, selectionIndicator: false,
  });
  const { scene } = viewer;
  scene.backgroundColor = Color.fromCssColorString("#01060b");
  scene.globe.baseColor = Color.fromCssColorString("#041a2b");
  scene.globe.showGroundAtmosphere = false;
  scene.skyAtmosphere.atmosphereLightIntensity = 90; // halo plus lumineux
  // De loin, on devine les pays de l'autre côté ; de près, la sphère est opaque.
  scene.globe.translucency.enabled = true;
  scene.globe.translucency.frontFaceAlphaByDistance = new NearFarScalar(4e6, 1, 9e6, 0.82);
  scene.postProcessStages.fxaa.enabled = true; // bords lissés
  viewer.useBrowserRecommendedResolution = false; // net sur les écrans haute densité
  return viewer;
}

async function addCables(viewer, cables, width, alpha) {
  // Plaqués au sol : sinon, de près, les lignes passent en partie sous la surface.
  const source = await GeoJsonDataSource.load(cables, { clampToGround: true });
  for (const entity of source.entities.values) {
    entity.polyline.width = width;
    entity.polyline.material = CABLE_COLORS[entity.properties.kind.getValue()].withAlpha(alpha);
  }
  if (!viewer.isDestroyed()) viewer.dataSources.add(source);
}

export default function Globe({ cables, alerts, selected, onSelect, view }) {
  const container = useRef(null);
  const viewerRef = useRef(null);

  useEffect(() => {
    const viewer = createViewer(container.current);
    viewerRef.current = viewer;
    flyTo(viewer, VIEWS.planet, 0);

    viewer.entities.add({
      polyline: {
        positions: Cartesian3.fromDegreesArray(ZONE),
        arcType: ArcType.RHUMB, // suit les parallèles, comme le filtre
        clampToGround: true,
        width: 1.5,
        material: new PolylineDashMaterialProperty({ color: Color.WHITE.withAlpha(0.55), dashLength: 14 }),
      },
    });

    // Un large trait transparent sous un trait fin : l'effet lumineux de Cesium
    // blanchit le centre des lignes, on ne distinguerait plus les couleurs.
    addCables(viewer, cables, 8, 0.16).then(() => addCables(viewer, cables, 1.8, 1));

    viewer.dataSources.add(shipsLayer(alerts));
    viewer.screenSpaceEventHandler.setInputAction((click) => {
      const picked = viewer.scene.pick(click.position)?.id;
      if (Array.isArray(picked)) {
        const sphere = BoundingSphere.fromPoints(picked.map((ship) => ship.position.getValue()));
        const range = Math.max(sphere.radius * 4, CLOSEST_METERS);
        viewer.camera.flyToBoundingSphere(sphere, {
          offset: new HeadingPitchRange(0, CesiumMath.toRadians(ALERT_VIEW.pitch), range), duration: 1.5,
        });
        return;
      }
      const alert = alerts.features.find((a) => String(a.properties.id) === picked?.id);
      if (alert) onSelect(alert);
    }, ScreenSpaceEventType.LEFT_CLICK);

    return () => viewer.destroy();
  }, [cables, alerts, onSelect]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!selected) {
      flyTo(viewer, VIEWS[view.name], 2);
      return undefined;
    }
    const [lon, lat] = selected.geometry.coordinates;
    flyTo(viewer, { lon, lat, ...ALERT_VIEW }, 2);
    const target = viewer.entities.add({
      position: Cartesian3.fromDegrees(lon, lat),
      billboard: { image: targetIcon(), scale: 0.7, disableDepthTestDistance: ALWAYS_ON_TOP_METERS },
    });
    return () => !viewer.isDestroyed() && viewer.entities.remove(target);
  }, [selected, view]);

  return <div id="globe" ref={container} />;
}
