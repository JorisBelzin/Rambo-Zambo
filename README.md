# Rambo Zambo

Partyspiel im Browser: 20 Minispiele, 8 Modi, 1 bis 6 Spieler. Allein gegen Computer, zu zweit an einem Gerät oder online mit Raumcode. Kein Konto, keine Installation.

## Starten

`index.html` im Browser öffnen oder das Repository mit GitHub Pages veröffentlichen (Settings → Pages → Branch `main`, Ordner `/ (root)`).

## Dateien

- `spiele.js`: Regeln, Physik und Computergegner. Ein neues Minispiel ist ein weiterer Eintrag in `GAMES`, dazu ein Bild in `DRAW`.
- `bild.js`: Figuren, Hüte, Arenen, Geräusche und Musik
- `app.js`: Menüs, Ablauf, Eingabe
- `netz.js`: Online-Räume ohne Konto

## Online-Räume

Die Geräte finden sich über kostenlose öffentliche MQTT-Vermittler und verbinden sich dann möglichst direkt (WebRTC). Klappt das nicht, läuft das Spiel über den Vermittler. Die Nachrichten sind mit einem Schlüssel aus dem Raumcode verschlüsselt. Der Code ist kurz, also bitte nur Spitznamen verwenden. Eigene Vermittler lassen sich mit `window.RZ_BROKERS` eintragen.
