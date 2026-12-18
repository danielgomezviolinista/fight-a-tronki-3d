# Fight a Tronki 3D (Three.js + Mixamo FBX + Patio 3D)

- PWA 3D en Three.js 0.170.0 sin bundlers (ES Modules + Import Map en `index.html`), optimizada con `--app-h` (`window.visualViewport.height`) para Chrome móvil/PC sin instalar.
- Escenario del patio real al atardecer en `buildPatioStage()`: cielo degradado 360°, plano de pista (`assets/stage/patio_floor.*`) con sombras reales y ciclorama curvo (`assets/stage/patio_bg.*`) con espejo interior corregido (`repeat.x = -1`).
- Los 10 luchadores (`CHARACTERS`) cargan automáticamente `assets/models/p1.fbx`..`p10.fbx` (Mixamo With Skin + Fighting Idle; texturas embebidas a 2048 px JPEG para móvil: no subir modelos con texturas 4096), reutilizando las 6 animaciones compartidas en `assets/animations/` (`walk`, `punch`, `kick`, `block`, `hit`, `ko`, Without Skin + In Place) mediante `retargetClipForModel()`.
- Audio híbrido (`AudioManager`): usa `assets/audio/` y `assets/audio/voices/` (mismos MP3 que la versión 2D) con cadena de megafonía UFC (pasa-altos, presencia 3 kHz, saturación cálida, compresor, eco de estadio, auto-ducking de música y campana metálica sintetizada). Sin ruido blanco artificial de aplausos.
- Controles simplificados: D-pad grande + 4 botones (`PUÑO`, `PATADA`, `BLOQ` y `SUPER` gigante). Mantiene combo de 3 puñetazos, lanzador aéreo (`▼ + PATADA`) con juggle, rebote en esquina, hitstop y cámara orbital + cámara lenta en los 10 ataques especiales.
- Efectos en `vfx.js`: golpes normales discretos; lo grande (ondas, luces, humo, pulso blanco) solo en los 10 especiales. Las luces son fijas y reutilizadas: no crear luces en combate.
- `sw.js` sirve `assets/` desde caché primero: subir `CACHE_NAME` siempre que cambie algún asset.
