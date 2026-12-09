# Micro:bit → ThingSpeak · PWA

Aplicació web estàtica per visualitzar lectures de micro:bit localment des de Chrome (ChromeOS, Windows, macOS i Linux) mitjançant **Web Serial i USB**, amb enviament opcional a ThingSpeak.

## Autoria i crèdits

**Ideació, disseny pedagògic i coordinació del desenvolupament:** Ignasi Sánchez Rodríguez.

**Marc educatiu:** Mentoria 4.0 — CRP Anoia.

**Desenvolupament tecnològic:** assistit amb eines d'intel·ligència artificial, sota la direcció, supervisió i validació del mentor.

Aquesta menció reconeix les aportacions a la proposta i al seu desenvolupament; no estableix una declaració de titularitat exclusiva ni substitueix els crèdits de les llibreries, eines o recursos de tercers.

## Actualització: CSV i NOMS

- [Tutorials i ajuda](tutorials.html), amb captures de MakeCode, esquemes dels blocs i exemples de l’observatori amb dades simulades.
- Desconnecta WebUSB de MakeCode després de transferir el programa; mantén el cable USB i connecta l’observatori per Web Serial.
- Format automàtic, CSV o noms. CSV conserva l’ordre dels camps i la configuració local anterior. En mode NOMS, els noms habituals alimenten els gràfics locals i els camps de ThingSpeak s’assignen independentment amb desament automàtic.
- S’ometen les lectures -999 i els camps sense valor; es mantenen les posicions dels camps CSV. S’envien les lectures vàlides disponibles sense esperar tots els sensors.
- La freqüència s’estima després de tres lectures del mateix sensor i els avisos s’adapten a l’interval; abans d’aprendre’l no s’imposa una alarma fixa de 45 segons.
- Amb la Write API Key, s’intenta identificar el canal amb una entrada d’estat, sense mesures inventades. La Read API Key és opcional per recuperar els noms privats. Les claus es desen localment al navegador, sense xifrar. Només s’indica confirmació si l’API retorna un entry_id vàlid.
- Proves: `node test-protocol.cjs`; per al navegador, instal·la Playwright i executa `node qa.cjs` en un entorn amb Chrome. El test usa dades i respostes simulades, no un canal real.

## Ús en mode local (sense compte ni clau de ThingSpeak)
1. Obre la [PWA publicada](https://isanch45.github.io/microbit-thingspeak-pwa/) amb Chrome.
2. Programa les micro:bits perquè l'emissora enviï les lectures CSV per ràdio (grup 23) i la receptora escrigui cada missatge al port sèrie USB a 115200 bauds.
3. Connecta la receptora al port USB i prem **Connecta micro:bit**; selecciona el dispositiu al selector de ports de Chrome.
4. Assigna els camps als sensors i consulta els gràfics locals.

## Enviament opcional al núvol
- A **ThingSpeak · opcional**, introdueix la Write API Key i prem **Desa la clau**. Les lectures següents es poden enviar a ThingSpeak sense reconnectar la micro:bit.
- Les claus que ja estaven desades continuen funcionant.
- **Desactiva l'enviament** elimina la clau desada i atura les noves peticions, sense interrompre els gràfics locals.
- Comprova el canal a ThingSpeak (Private View). L'interval mínim entre enviaments és de 15 s.

### Evitar la suspensió en Chromebook

En connectar la micro:bit per USB, l'opció **Evita la suspensió** està
activada per defecte. Si Chrome disposa de l'API **Screen Wake Lock** i la
concedeix, la pantalla es manté encesa i es redueix el risc de suspensió
automàtica durant la recollida. L'estat indica si realment està **Actiu**,
**Pausat** o **No disponible**.

- El bloqueig es retira quan es desconnecta la micro:bit o es desmarca l'opció.
- Chrome pot alliberar-lo quan la pàgina deixa de ser visible o per restriccions
  d'energia, de bateria o de l'administrador. En tornar a la pàgina es torna
  a sol·licitar.
- **No manté els enviaments amb la pàgina tancada**, ni garanteix el
  funcionament amb la tapa del Chromebook tancada. No substitueix un emissor
  autònom que disposi de Wi-Fi.

### Tauler de gràfics en directe

- Quatre gràfics **condicionals**: temperatura (°C), humitat (%), pressió (hPa) i lluminositat (nivell del sensor).
- **Compatibilitat per defecte amb el programa original**: camp 1 = temperatura, camp 2 = llum, camp 3 = lectura analògica sense gràfic; **mai** s'interpreta automàticament el camp 2 com humitat.
- A **Configurar sensors, escales i valors vàlids** es pot assignar qualsevol dels 8 camps a un sensor (per al format nou recomanat: camp 1 temperatura, camp 2 humitat, camp 3 pressió, camp 4 llum).
- Cada gràfic només es mostra si rep valors numèrics vàlids del sensor associat.
- Períodes: últims 30 min, 2 h, 24 h, 7 dies, tot l'historial **local disponible**.
- Botó **⚙ Opcions del gràfic** a cada targeta: títol, noms dels eixos, color, color de fons, tipus `line/bar/column/spline/step`, actualització dinàmica, dies o resultats, Timescale/mitjana/mediana/suma per intervals, arrodoniment i límits de dades o de l'eix Y.
- Escala Y automàtica o mínim/màxim manuals per sensor; filtratge opcional per valors admissibles (no afecta els enviaments).
- Indicadors de mínim, mitjana, màxim i última lectura. Els gràfics no uneixen línies durant interrupcions llargues.
- **Veure demostració**: visualitza les quatre gràfiques amb dades simulades **sense enviar res a ThingSpeak**.
- Desament local limitat a 9.000 missatges o 30 dies (el primer límit que s'assoleixi), subjecte a capacitat del navegador. No es garanteix una sèrie local de tot l'any.
- La PWA mostra **lectures rebudes** per USB, encara que ThingSpeak no accepti algun enviament. Per a dades anuals utilitza els gràfics del canal ThingSpeak.

**Nota:** la configuració s’inspira en ThingSpeak però els càlculs es fan localment sobre un historial limitat (9.000 lectures i fins a 30 dies). Per obtenir un registre anual complet, consulta les dades de ThingSpeak. La selecció de dies no pot mostrar informació que no s’hagi desat en aquest navegador.

### Última lectura i últim enviament

El panell lateral separa l'última lectura rebuda per USB de l'última petició a ThingSpeak. Mostra els camps efectivament inclosos (field1…field8), els valors i l'hora local de la petició. Les lectures descartades per l'interval de 15 segons no canvien l'últim enviament. Una petició enviada no equival a una acceptació confirmada: comprova Private View. L'indicador no mostra la clau API.

### Format de dades
La receptora envia una línia CSV com `23,157,623`, que es publica en `field1`, `field2` i `field3`. Per a les micro:bits de mostra: temperatura, llum i lectura analògica P0. Es poden enviar fins a 8 camps.

**Seguretat:** no incloguis mai claus Write API Key als fitxers d'aquest repositori. La clau desada al navegador és per ús local; no introdueixis claus compartides en equips sense confiança.

**Limitacions:** la web necessita HTTPS i permís del port sèrie. L'accés a Internet és necessari per carregar inicialment la PWA i enviar dades a ThingSpeak; els gràfics locals no depenen de ThingSpeak. Les polítiques dels Chromebooks gestionats poden bloquejar Web Serial. L'estat d'enviament indica que s'ha fet la petició, no garanteix que ThingSpeak l'hagi acceptada: valida-ho al canal.

Codi inicial: `Microbit-ThingSpeak-Chromebook-PWA.zip` (7/10/2026), amb ajustaments menors per fer-la instal·lable com a PWA i limitar la memòria cau del service worker al propi lloc web.