# EG4 Web Monitor

Onduleurs hybrides EG4 et Luxpower : solaire, batterie, réseau, en local ou via le cloud

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **EG4 Web Monitor** et cliquez sur **Installer**.
3. Attendez le démarrage du conteneur : l'intégration apparaît dans la liste.

## Configuration

Ouvrez l'onglet **Configuration** et renseignez :

- Numéro de série : imprimé sur l'étiquette de l'onduleur (obligatoire). Il identifie l'appareil dans Gladys.
- Connexion locale (facultative) : adresse, port (502 par défaut) et identifiant d'unité d'une passerelle Modbus TCP reliée au port RS485 de l'onduleur. Rien ne sort de chez vous.
- Connexion cloud (facultative) : le portail (EG4 Electronics, Luxpower Europe ou Amérique), le compte et le mot de passe du site de supervision EG4.
- Options : intervalle de rafraîchissement (60 s minimum) et seuil de batterie faible.

Avec les deux canaux, l'interrupteur standard **Préférer la connexion locale** choisit celui lu en premier ; l'autre sert de secours, signalé par un badge dégradé sur l'appareil.

Utilisez **Tester la connexion** pour vérifier les réglages. Puis, dans l'onglet **Découverte**, ajoutez l'onduleur.

## Appareils

Un appareil par onduleur, en lecture seule : puissance solaire et énergie du jour, niveau de batterie, tension, puissance de charge et de décharge, soutirage, injection et tension du réseau, consommation de la maison et température de l'onduleur.

## Scènes et tableaux de bord

- Déclencheurs : **Batterie faible** (sous le seuil), **État du réseau modifié** (coupé ou rétabli), **Défaut de l'onduleur** (nouveau code de défaut). Chacun se déclenche une fois par changement.
- Action : **Actualiser les données de l'onduleur**, avec le niveau de batterie, la puissance solaire et la disponibilité du réseau en sortie.
- Widget : **État de l'onduleur**, avec des tuiles en direct (batterie, solaire, maison, réseau), la connexion, l'état du réseau et des défauts, et un bouton d'actualisation.

## Remarques

- Le mode local lit les registres d'entrée Luxpower standard en Modbus TCP ; le mode cloud utilise la même API web que le site de supervision EG4, non documentée officiellement et susceptible de changer.
- Le dongle WiFi EG4 (port 8000) n'est pas pris en charge : utilisez une passerelle Modbus TCP.

## Aide

Une question ou un problème ? Demandez sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/gboulvin/gladys-eg4-web-monitor/issues).
