# pdf-sync-viewer
Auf der linken Seite steht eine Seite aus dem PDF (Inhalt der Texterkennung); auf der rechten die eingescannte Seite als JPEG.

## Expertenmodus

Der Expertenmodus wird zentral in `app.js` über `EXPERT_MODE` gesteuert. Standardmäßig ist er ausgeschaltet:

```js
const EXPERT_MODE = false;
const EXPERT_PDF_FILE = './document.pdf';
const EXPERT_PAGES_DIRECTORY = './pages';
```

Beim Aktivieren lädt die Anwendung beim Start die feste PDF-Datei und die Seitenbilder automatisch. Die Datei- und Ordnerauswahl wird ausgeblendet.

Für die Seitendateien kann optional `pages/manifest.json` verwendet werden. Die JSON-Datei enthält entweder ein Array mit Dateinamen oder ein Objekt mit einem `files`-Array:

```json
["001.jpg", "002.jpg", "003.jpg"]
```

Ohne Manifest versucht die Anwendung, die Seitenbilder über die serverseitige Verzeichnisliste zu ermitteln. Die Anwendung muss daher über einen Webserver gestartet werden; lokale Browser-Zugriffe wie `file://` können feste Dateien und Verzeichnisse nicht zuverlässig laden.
