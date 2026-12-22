import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, modalAnimation } from '../theme';

const safeJson = (value) => JSON.stringify(value).replace(/</g, '\\u003c');

function buildHtml(initialData) {
  return `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
<style>
  html, body, #map { height: 100%; margin: 0; padding: 0; background: #2b2c2e; }
  .leaflet-tile-pane { filter: invert(1) hue-rotate(180deg) brightness(0.85) contrast(0.9) grayscale(0.4); }
  .leaflet-control-attribution { background: rgba(30,30,30,0.75) !important; color: #c9c9c9 !important; font-size: 10px; }
  .leaflet-control-attribution a { color: #c9c9c9 !important; }
  .leaflet-popup-content-wrapper, .leaflet-popup-tip { background: #242526; color: #fff; }
  .leaflet-popup-content { margin: 10px 12px; font: 13px sans-serif; }
  .num { display:inline-block; min-width:18px; padding:0 4px; border-radius:9px; background:#F7CB45; color:#000; font-weight:bold; text-align:center; margin-right:6px; }
  #err { position:absolute; inset:0; display:none; align-items:center; justify-content:center; color:#9EA2A8; font:14px sans-serif; text-align:center; padding:20px; }
</style>
</head>
<body>
<div id="map"></div>
<div id="err">Nie udało się wczytać mapy.<br/>Sprawdź połączenie z internetem.</div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
(function () {
  var send = function (obj) { if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(obj)); };
  if (typeof L === 'undefined') { document.getElementById('err').style.display = 'flex'; return; }
  var map = L.map('map', { zoomControl: false, attributionControl: true });
  map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors'
  }).addTo(map);
  var layer = L.layerGroup().addTo(map);
  var current = null;
  var colors = { pending: '#3EA6FF', completed: '#00B843', done: '#00B843', skipped: '#E52521', selected: '#F7CB45', depot: '#00B843' };

  function esc(s) { return String(s || '').replace(/[&<>"]/g, function (c) { return ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' })[c]; }); }

  function boundsOf(d) {
    var pts = d.points.filter(function (p) { return p.lat != null && p.lng != null; }).map(function (p) { return [p.lat, p.lng]; });
    if (d.depot && d.depot.lat != null) pts.push([d.depot.lat, d.depot.lng]);
    return pts;
  }

  window.fitAll = function () {
    if (!current) return;
    var pts = boundsOf(current);
    if (pts.length === 0) { map.setView([51.11, 17.03], 10); return; }
    if (pts.length === 1) { map.setView(pts[0], 13); return; }
    map.fitBounds(pts, { padding: [28, 28] });
  };

  window.setData = function (d, refit) {
    var first = current === null;
    current = d;
    layer.clearLayers();
    var withCoords = d.points.filter(function (p) { return p.lat != null && p.lng != null; });
    var depot = d.depot && d.depot.lat != null ? [d.depot.lat, d.depot.lng] : null;

    if (d.showFullRoute) {
      var line = depot ? [depot] : [];
      withCoords.forEach(function (p) { if (p.status !== 'skipped') line.push([p.lat, p.lng]); });
      if (line.length > 1) L.polyline(line, { color: '#3EA6FF', weight: 3, opacity: 0.85 }).addTo(layer);
    } else if (d.selectedId) {
      var idx = -1;
      for (var i = 0; i < d.points.length; i++) if (d.points[i].id === d.selectedId) idx = i;
      var sel = idx >= 0 ? d.points[idx] : null;
      if (sel && sel.lat != null) {
        var from = depot;
        for (var j = idx - 1; j >= 0; j--) { if (d.points[j].lat != null) { from = [d.points[j].lat, d.points[j].lng]; break; } }
        if (from) L.polyline([from, [sel.lat, sel.lng]], { color: '#3EA6FF', weight: 3, opacity: 0.9 }).addTo(layer);
      }
    }

    if (depot) {
      L.circleMarker(depot, { radius: 7, color: '#ffffff', weight: 2, fillColor: colors.depot, fillOpacity: 1 })
        .bindPopup('<b>Start:</b> ' + esc(d.depot.name)).addTo(layer);
    }
    withCoords.forEach(function (p) {
      var isSel = p.id === d.selectedId;
      var color = isSel ? colors.selected : (colors[p.status] || colors.pending);
      var m = L.circleMarker([p.lat, p.lng], { radius: isSel ? 8 : 6, color: '#ffffff', weight: 2, fillColor: color, fillOpacity: 1 });
      m.bindPopup('<span class="num">' + p.index + '</span>' + esc(p.name) + '<br/><span style="color:#9EA2A8">' + esc(p.address) + '</span>');
      m.on('click', function () { send({ type: 'select', id: p.id }); });
      m.addTo(layer);
    });
    if (first || refit) window.fitAll();
  };

  window.addEventListener('resize', function () { map.invalidateSize(); });
  window.setData(${safeJson(initialData)}, true);
})();
</script>
</body>
</html>`;
}

function MapWebView({ data, onSelect, controlsRef, style }) {
  const webRef = useRef(null);
  const loadedRef = useRef(false);
  const html = useMemo(() => buildHtml(data), []);

  const inject = (code) => {
    if (loadedRef.current && webRef.current) webRef.current.injectJavaScript(`${code};true;`);
  };

  useEffect(() => {
    inject(`window.setData && window.setData(${safeJson(data)}, false)`);
  }, [data]);

  useEffect(() => {
    if (controlsRef) controlsRef.current = { fit: () => inject('window.fitAll && window.fitAll()') };
  });

  return (
    <WebView
      ref={webRef}
      style={[{ backgroundColor: '#2b2c2e' }, style]}
      originWhitelist={['*']}
      source={{ html, baseUrl: 'https://example.com/' }}
      javaScriptEnabled
      domStorageEnabled
      scrollEnabled={false}
      overScrollMode="never"
      setSupportMultipleWindows={false}
      onLoadEnd={() => {
        loadedRef.current = true;
        inject(`window.setData && window.setData(${safeJson(data)}, true)`);
      }}
      onMessage={(e) => {
        try {
          const msg = JSON.parse(e.nativeEvent.data);
          if (msg.type === 'select' && onSelect) onSelect(msg.id);
        } catch (err) {
        }
      }}
    />
  );
}

function MapControls({ onFit, onToggleRoute, showFullRoute, fullscreen, onToggleFullscreen }) {
  return (
    <>
      <Pressable style={[styles.ctrl, styles.ctrlTL]} onPress={onFit} hitSlop={8}>
        <MaterialCommunityIcons name="map-marker-radius" size={26} color="#D0D3D8" />
      </Pressable>
      <Pressable style={[styles.ctrl, styles.ctrlTR]} onPress={onToggleRoute} hitSlop={8}>
        <MaterialCommunityIcons
          name="map-marker-path"
          size={26}
          color={showFullRoute ? COLORS.blue : '#D0D3D8'}
        />
      </Pressable>
      <Pressable style={[styles.ctrl, styles.ctrlBL]} onPress={onToggleFullscreen} hitSlop={8}>
        <MaterialCommunityIcons name={fullscreen ? 'fullscreen-exit' : 'fullscreen'} size={28} color="#D0D3D8" />
      </Pressable>
    </>
  );
}

export default function RouteMap({ depot, points, selectedId, onSelect }) {
  const insets = useSafeAreaInsets();
  const [showFullRoute, setShowFullRoute] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const previewCtrl = useRef(null);
  const fullCtrl = useRef(null);

  const data = useMemo(
    () => ({ depot, points, selectedId: selectedId || null, showFullRoute }),
    [depot, points, selectedId, showFullRoute]
  );

  return (
    <View style={styles.wrap}>
      <MapWebView data={data} onSelect={onSelect} controlsRef={previewCtrl} style={StyleSheet.absoluteFill} />
      <MapControls
        onFit={() => previewCtrl.current?.fit()}
        onToggleRoute={() => setShowFullRoute((v) => !v)}
        showFullRoute={showFullRoute}
        fullscreen={false}
        onToggleFullscreen={() => setFullscreen(true)}
      />
      <Modal visible={fullscreen} animationType={modalAnimation('slide')} onRequestClose={() => setFullscreen(false)}>
        <View style={[styles.fullWrap, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
          <View style={styles.fullHeader}>
            <Text style={styles.fullTitle}>Mapa trasy</Text>
            <Pressable onPress={() => setFullscreen(false)} hitSlop={12}>
              <MaterialCommunityIcons name="close" size={28} color={COLORS.text} />
            </Pressable>
          </View>
          <View style={{ flex: 1 }}>
            <MapWebView
              data={data}
              onSelect={(id) => {
                if (onSelect) onSelect(id);
              }}
              controlsRef={fullCtrl}
              style={StyleSheet.absoluteFill}
            />
            <MapControls
              onFit={() => fullCtrl.current?.fit()}
              onToggleRoute={() => setShowFullRoute((v) => !v)}
              showFullRoute={showFullRoute}
              fullscreen
              onToggleFullscreen={() => setFullscreen(false)}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    height: 300,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#2b2c2e',
    marginHorizontal: 12,
  },
  ctrl: {
    position: 'absolute',
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
    backgroundColor: 'rgba(36,37,38,0.6)',
  },
  ctrlTL: { top: 10, left: 10 },
  ctrlTR: { top: 10, right: 10 },
  ctrlBL: { bottom: 26, left: 10 },
  fullWrap: { flex: 1, backgroundColor: COLORS.bg },
  fullHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  fullTitle: { color: COLORS.text, fontSize: 20, fontWeight: '500' },
});
