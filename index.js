// -----------------------------------------------------------------------------
// Entry point of the Gladys external integration: SDK wiring only. The logic
// lives in src/ (devices, scenes, widgets, eg4 protocols). Handlers are
// registered BEFORE connect(). The SDK reads GLADYS_HOST_API_URL,
// GLADYS_INTEGRATION_TOKEN and GLADYS_INTEGRATION_SELECTOR by itself.
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './src/config.js';
import {
  buildDiscoveredDevices,
  buildTransportEntries,
  createPoller,
} from './src/devices/index.js';
import { pollInverter, resetInverterState } from './src/devices/inverter.js';
import { SCENE_ACTIONS } from './src/scenes.js';
import { WIDGETS, refreshWidgets } from './src/widgets.js';

const gladys = new GladysIntegration();

// Current configuration (hot-reloaded via onConfigUpdated).
let config = normalizeConfig();

async function publishDevices() {
  await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, config));
}

async function publishDeviceTransports() {
  const entries = buildTransportEntries(gladys, config);
  if (entries.length > 0) {
    await gladys.publishTransports(entries);
  }
}

// --- Discovery ---------------------------------------------------------------
gladys.onScanRequest(async () => {
  logger.info('onScanRequest -> publishing discovered devices');
  await publishDevices();
});

// --- Polling: the inverter is read at the user's `poll_frequency` ------------
const pollDevice = createPoller();
gladys.onPoll(async (device) => {
  try {
    if (await pollDevice(gladys, device, config)) {
      await publishDeviceTransports();
      refreshWidgets(gladys);
    }
  } catch (err) {
    // The failure is already logged; show the device as unreachable.
    await publishDeviceTransports().catch(() => {});
    await gladys.setConnectionStatus(false, {
      en: 'The inverter does not answer, check the connection settings.',
      fr: "L'onduleur ne répond pas, vérifiez les réglages de connexion.",
      de: 'Der Wechselrichter antwortet nicht, prüfen Sie die Verbindungseinstellungen.',
      es: 'El inversor no responde, compruebe los ajustes de conexión.',
    });
    throw err;
  }
  await gladys.setConnectionStatus(true);
});

// --- The inverter is read-only: no onSetValue --------------------------------

// --- Manifest action: "Test the connection" button ---------------------------
gladys.onAction('test_connection', async () => {
  if (config.serial_number === '') {
    return {
      en: 'Enter the serial number first.',
      fr: "Saisissez d'abord le numéro de série.",
      de: 'Geben Sie zuerst die Seriennummer ein.',
      es: 'Introduzca primero el número de serie.',
    };
  }
  try {
    const reading = await pollInverter(gladys, config);
    await publishDeviceTransports();
    return {
      en: `Connected: battery at ${reading.batteryLevel}%, solar ${reading.pvPower} W.`,
      fr: `Connecté : batterie à ${reading.batteryLevel} %, solaire ${reading.pvPower} W.`,
      de: `Verbunden: Batterie bei ${reading.batteryLevel} %, Solar ${reading.pvPower} W.`,
      es: `Conectado: batería al ${reading.batteryLevel} %, solar ${reading.pvPower} W.`,
    };
  } catch (err) {
    // The message may reach the screen: it never contains credentials.
    return {
      en: `Connection failed: ${err.message}`,
      fr: `Échec de la connexion : ${err.message}`,
      de: `Verbindung fehlgeschlagen: ${err.message}`,
      es: `Conexión fallida: ${err.message}`,
    };
  }
});

// --- Scene actions -----------------------------------------------------------
for (const [actionKey, handler] of Object.entries(SCENE_ACTIONS)) {
  gladys.onSceneAction(actionKey, (fields) => handler(gladys, { fields, config }));
}

// --- Dashboard widgets -------------------------------------------------------
for (const [widgetKey, widget] of Object.entries(WIDGETS)) {
  gladys.onWidgetGet(widgetKey, (request) => widget.get(gladys, { ...request, config }));
  if (typeof widget.action === 'function') {
    gladys.onWidgetAction(widgetKey, (actionKey, params, { settings }) =>
      widget.action(gladys, { actionKey, params, settings, config }),
    );
  }
}

// --- Configuration updated by the user ---------------------------------------
gladys.onConfigUpdated(async (newConfig) => {
  logger.info('onConfigUpdated -> new configuration received');
  const serialChanged = newConfig?.serial_number !== config.serial_number;
  config = normalizeConfig(newConfig);
  if (serialChanged) resetInverterState();
  await publishDevices();
  await publishDeviceTransports();
  refreshWidgets(gladys);
});

// --- Connection lifecycle ----------------------------------------------------
gladys.on('connected', async () => {
  try {
    config = normalizeConfig(await gladys.getConfig());
    await publishDevices();
    await publishDeviceTransports();
    refreshWidgets(gladys);
    await gladys.setConnectionStatus(true);
  } catch (err) {
    logger.error('Post-connection initialization failed', err);
    await gladys
      .setConnectionStatus(false, {
        en: 'Initialization failed, check the integration logs.',
        fr: "L'initialisation a échoué, consultez les logs de l'intégration.",
        de: 'Initialisierung fehlgeschlagen, siehe Logs der Integration.',
        es: 'La inicialización falló, consulte los logs de la integración.',
      })
      .catch(() => {});
  }
});

gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
});

logger.info('Starting the EG4 Web Monitor integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
