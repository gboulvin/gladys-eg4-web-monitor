# EG4 Web Monitor

EG4 and Luxpower hybrid inverters: production, battery, grid, local (Modbus) or cloud

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **EG4 Web Monitor** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

Open the **Configuration** tab and fill in:

- Serial number: printed on the inverter label (required). It identifies the device in Gladys.
- Local connection (optional): address, port (502 by default) and unit id of a Modbus TCP gateway wired to the inverter RS485 port. Nothing leaves your home.
- Cloud connection (optional): the portal (EG4 Electronics, Luxpower Europe or America), account and password of the EG4 monitoring site.
- Options: refresh interval (60 s minimum) and low battery threshold.

With both channels, the standard **Prefer the local connection** switch decides which one is read first; the other one is the fallback, shown as a degraded badge on the device.

Use **Test the connection** to check the settings. Then, in the **Discovery** tab, add the inverter.

## Devices

One device per inverter, read-only: solar power and energy of the day, battery level, voltage, charge and discharge power, grid import, export and voltage, home consumption and inverter temperature.

## Scenes and dashboards

- Triggers: **Battery low** (below the threshold), **Grid status changed** (lost or restored), **Inverter fault** (new fault code). Each fires once per transition.
- Action: **Refresh the inverter data**, with the battery level, solar power and grid availability as outputs.
- Widget: **Inverter status**, with live battery, solar, home and grid tiles, the connection, grid and fault status, and a refresh button.

## Notes

- Local mode reads the standard Luxpower input registers over Modbus TCP; the cloud mode uses the same web API as the EG4 monitoring site, which is not officially documented and may change.
- The EG4 WiFi dongle (port 8000) is not supported: use a Modbus TCP gateway.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/gboulvin/gladys-eg4-web-monitor/issues).
