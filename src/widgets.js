// -----------------------------------------------------------------------------
// Dashboard widget: the essentials of the inverter. Device-bound tiles follow
// the published states live; the status rows and the button are computed here.
// -----------------------------------------------------------------------------

import { createLogger, DEVICE_TRANSPORTS, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { FEATURE, getInverterState, inverter, pollInverter } from './devices/inverter.js';

const logger = createLogger({ name: 'widgets' });

export const INVERTER_STATUS_WIDGET = 'inverter_status';
const ACTIONS = { REFRESH: 'refresh' };

const CONNECTION = {
  [DEVICE_TRANSPORTS.LOCAL]: {
    value: { en: 'Local', fr: 'Locale', de: 'Lokal', es: 'Local' },
    color: WIDGET_COLORS.SUCCESS,
  },
  [DEVICE_TRANSPORTS.CLOUD]: {
    value: { en: 'Cloud', fr: 'Cloud', de: 'Cloud', es: 'Nube' },
    color: WIDGET_COLORS.INFO,
  },
  [DEVICE_TRANSPORTS.UNREACHABLE]: {
    value: { en: 'Unreachable', fr: 'Injoignable', de: 'Nicht erreichbar', es: 'Inaccesible' },
    color: WIDGET_COLORS.DANGER,
  },
};

const tile = (gladys, config, key, label, icon) => ({
  type: 'value',
  label,
  icon,
  device_feature: gladys.externalIds('inverter', config.serial_number).feature(key),
});

function statusItems(gladys, config) {
  const { transport, degraded } = inverter.transport(gladys, config);
  const connection = CONNECTION[transport];
  const { reading } = getInverterState();
  const items = [
    {
      label: { en: 'Connection', fr: 'Connexion', de: 'Verbindung', es: 'Conexión' },
      icon: 'wifi',
      value: connection.value,
      color: degraded ? WIDGET_COLORS.WARNING : connection.color,
    },
  ];
  if (reading) {
    items.push({
      label: { en: 'Grid', fr: 'Réseau', de: 'Netz', es: 'Red' },
      icon: 'zap',
      value: reading.gridAvailable
        ? { en: 'Available', fr: 'Disponible', de: 'Verfügbar', es: 'Disponible' }
        : { en: 'Lost', fr: 'Coupé', de: 'Ausgefallen', es: 'Cortada' },
      color: reading.gridAvailable ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.DANGER,
    });
    items.push({
      label: { en: 'Fault', fr: 'Défaut', de: 'Fehler', es: 'Fallo' },
      icon: 'alert-triangle',
      value:
        reading.faultCode === 0
          ? { en: 'None', fr: 'Aucun', de: 'Keiner', es: 'Ninguno' }
          : `#${reading.faultCode}`,
      color: reading.faultCode === 0 ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.DANGER,
    });
  }
  return items;
}

export const WIDGETS = {
  [INVERTER_STATUS_WIDGET]: {
    async get(gladys, { config }) {
      logger.debug(`onWidgetGet <- ${INVERTER_STATUS_WIDGET}`);
      if (config.serial_number === '') {
        return {
          ttl_seconds: 300,
          components: [
            {
              type: 'text',
              text: {
                en: 'Enter the inverter serial number in the integration configuration.',
                fr: "Saisissez le numéro de série de l'onduleur dans la configuration de l'intégration.",
                de: 'Geben Sie die Seriennummer des Wechselrichters in der Konfiguration ein.',
                es: 'Introduzca el número de serie del inversor en la configuración.',
              },
            },
          ],
        };
      }
      return {
        ttl_seconds: 300,
        components: [
          tile(
            gladys,
            config,
            FEATURE.BATTERY_LEVEL,
            { en: 'Battery', fr: 'Batterie', de: 'Batterie', es: 'Batería' },
            'battery',
          ),
          tile(
            gladys,
            config,
            FEATURE.PV_POWER,
            { en: 'Solar', fr: 'Solaire', de: 'Solar', es: 'Solar' },
            'sun',
          ),
          tile(
            gladys,
            config,
            FEATURE.HOME_POWER,
            { en: 'Home', fr: 'Maison', de: 'Haus', es: 'Casa' },
            'home',
          ),
          tile(
            gladys,
            config,
            FEATURE.GRID_IMPORT,
            { en: 'Grid import', fr: 'Soutirage', de: 'Netzbezug', es: 'Consumo de red' },
            'zap',
          ),
          { type: 'status', items: statusItems(gladys, config) },
          {
            type: 'button',
            label: {
              en: 'Refresh now',
              fr: 'Actualiser',
              de: 'Jetzt aktualisieren',
              es: 'Actualizar',
            },
            icon: 'refresh-cw',
            style: 'secondary',
            action: { key: ACTIONS.REFRESH },
          },
        ],
      };
    },

    async action(gladys, { actionKey, config, deps }) {
      logger.info(`onWidgetAction <- ${INVERTER_STATUS_WIDGET}.${actionKey}`);
      if (actionKey === ACTIONS.REFRESH) {
        await pollInverter(gladys, config, deps);
        return {
          en: 'Inverter data refreshed.',
          fr: "Données de l'onduleur actualisées.",
          de: 'Wechselrichterdaten aktualisiert.',
          es: 'Datos del inversor actualizados.',
        };
      }
      throw new Error(`Unknown widget action: ${actionKey}`);
    },
  },
};

/** Ask the core to re-pull every widget now (config or status changed). */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
