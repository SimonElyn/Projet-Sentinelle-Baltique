import {
  buildModuleUrl, Cartesian3, Color, GeoJsonDataSource, ImageryLayer,
  ScreenSpaceEventType, TileMapServiceImageryProvider, Viewer,
} from "cesium";
import "cesium/Build/Cesium/Widgets/widgets.css";
import { useEffect, useRef } from "react";

const CABLE_COLORS = { telecom: Color.CYAN, power: Color.YELLOW, pipeline: Color.ORANGE };

function createViewer(container) {
  return new Viewer(container, {
    // Fond de carte livré avec Cesium : aucun compte ni clé nécessaire.
    baseLayer: ImageryLayer.fromProviderAsync(
      TileMapServiceImageryProvider.fromUrl(buildModuleUrl("Assets/Textures/NaturalEarthII")),
    ),
    // L'image n'est redessinée que si quelque chose change : économise la machine.
    requestRenderMode: true,
    animation: false, timeline: false, geocoder: false, homeButton: false, infoBox: false,
    baseLayerPicker: false, sceneModePicker: false, navigationHelpButton: false,
    fullscreenButton: false, selectionIndicator: false,
  });
}

export default function Globe({ cables, alerts, selected, onSelect }) {
  const container = useRef(null);
  const viewerRef = useRef(null);

  useEffect(() => {
    const viewer = createViewer(container.current);
    viewerRef.current = viewer;
    viewer.camera.setView({ destination: Cartesian3.fromDegrees(20.5, 58.5, 1_900_000) });

    GeoJsonDataSource.load(cables, { strokeWidth: 3 }).then((source) => {
      for (const entity of source.entities.values) {
        entity.polyline.material = CABLE_COLORS[entity.properties.kind.getValue()];
      }
      if (!viewer.isDestroyed()) viewer.dataSources.add(source);
    });

    for (const alert of alerts.features) {
      viewer.entities.add({
        id: `alert-${alert.properties.id}`,
        position: Cartesian3.fromDegrees(...alert.geometry.coordinates),
        point: { pixelSize: 12, color: Color.RED, outlineColor: Color.WHITE, outlineWidth: 2 },
      });
    }
    viewer.screenSpaceEventHandler.setInputAction((click) => {
      const id = viewer.scene.pick(click.position)?.id?.id;
      const alert = alerts.features.find((a) => `alert-${a.properties.id}` === id);
      if (alert) onSelect(alert);
    }, ScreenSpaceEventType.LEFT_CLICK);

    return () => viewer.destroy();
  }, [cables, alerts, onSelect]);

  useEffect(() => {
    if (!selected) return;
    const [lon, lat] = selected.geometry.coordinates;
    viewerRef.current.camera.flyTo({ destination: Cartesian3.fromDegrees(lon, lat, 60_000), duration: 1.5 });
  }, [selected]);

  return <div id="globe" ref={container} />;
}
