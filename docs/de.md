# EG4 Web Monitor

EG4- und Luxpower-Hybridwechselrichter: Solar, Batterie, Netz, lokal oder per Cloud

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store für externe Integrationen.
2. Suchen Sie **EG4 Web Monitor** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

Öffnen Sie den Tab **Konfiguration** und tragen Sie ein:

- Seriennummer: auf dem Typenschild des Wechselrichters (erforderlich). Sie identifiziert das Gerät in Gladys.
- Lokale Verbindung (optional): Adresse, Port (standardmäßig 502) und Geräte-ID eines Modbus-TCP-Gateways am RS485-Anschluss des Wechselrichters. Nichts verlässt Ihr Zuhause.
- Cloud-Verbindung (optional): das Portal (EG4 Electronics, Luxpower Europa oder Amerika), Konto und Passwort der EG4-Überwachungswebsite.
- Optionen: Aktualisierungsintervall (mindestens 60 s) und Schwelle für schwache Batterie.

Bei beiden Kanälen entscheidet der Standardschalter **Lokale Verbindung bevorzugen**, welcher zuerst gelesen wird; der andere dient als Ersatz und wird am Gerät als eingeschränktes Badge angezeigt.

Prüfen Sie die Einstellungen mit **Verbindung testen**. Fügen Sie den Wechselrichter dann im Tab **Erkennung** hinzu.

## Geräte

Ein Gerät pro Wechselrichter, nur lesend: Solarleistung und Tagesenergie, Batteriestand, Spannung, Lade- und Entladeleistung, Netzbezug, Einspeisung und Netzspannung, Hausverbrauch und Wechselrichtertemperatur.

## Szenen und Dashboards

- Auslöser: **Batterie schwach** (unter der Schwelle), **Netzstatus geändert** (ausgefallen oder wiederhergestellt), **Wechselrichterfehler** (neuer Fehlercode). Jeder löst einmal pro Änderung aus.
- Aktion: **Wechselrichterdaten aktualisieren**, mit Batteriestand, Solarleistung und Netzverfügbarkeit als Ausgabe.
- Widget: **Wechselrichterstatus**, mit Live-Kacheln (Batterie, Solar, Haus, Netz), Verbindung, Netz- und Fehlerstatus und einer Schaltfläche zum Aktualisieren.

## Hinweise

- Der lokale Modus liest die Standard-Eingangsregister von Luxpower über Modbus TCP; der Cloud-Modus nutzt dieselbe Web-API wie die EG4-Überwachungswebsite, die nicht offiziell dokumentiert ist und sich ändern kann.
- Der EG4-WLAN-Dongle (Port 8000) wird nicht unterstützt: Verwenden Sie ein Modbus-TCP-Gateway.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/gboulvin/gladys-eg4-web-monitor/issues).
