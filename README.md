# pdf-sync-viewer
Auf der linken Seite steht eine Seite aus dem PDF (Inhalt der Texterkennung); auf der rechten die eingescannte Seite als JPEG.

## Historische Dokumente

`hist_docs.html` bietet eine Dokumentenauswahl. Für jeden Eintrag wird `<WERT>.PDF` und der Ordner `seiten<WERT>` geladen. Die Seitendateien werden bevorzugt über `manifest.json` in diesem Ordner ermittelt. Die JSON-Datei enthält entweder ein Array mit Dateinamen oder ein Objekt mit einem `files`-Array:

```json
["001.jpg", "002.jpg", "003.jpg"]
```

Die Auswahl enthält `J50`, `P01`, `SH_1965_01`, `SH_1978_16` und `SH_1979_06`.
Mit Manifest ist keine Verzeichnisauflistung des Servers erforderlich. Ohne Manifest versucht die Anwendung, die Seitenbilder über eine serverseitige Verzeichnisliste zu ermitteln. Die Anwendung muss über einen Webserver gestartet werden; lokale Browser-Zugriffe wie `file://` können Dateien und Verzeichnisse nicht zuverlässig laden.
