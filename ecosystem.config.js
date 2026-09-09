// ============================================================================
//  ATENCION 1: CAMBIAR ALGO AQUI NO BASTA CON `pm2 restart <nombre>`
//
//  pm2 NO relee este fichero al reiniciar por nombre. Reinicia con la
//  definicion que ya tiene en memoria: el proceso se reinicia, el cambio NO se
//  aplica, y un `pm2 save` posterior persiste la configuracion VIEJA.
//  Todo parece haber funcionado. No ha funcionado.
//
//  Comprobado el 2026-08-27 anadiendo max_memory_restart a beshy-whisper.
//  NO aplican el cambio:
//      pm2 restart <nombre> --update-env
//      pm2 restart ecosystem.config.js --update-env
//
//  SI lo aplica (recrea la definicion desde el fichero; segundos de corte):
//      pm2 delete <nombre> && pm2 start ecosystem.config.js && pm2 save
//
//  VERIFICAR DESPUES, siempre. Que el fichero este escrito no significa que
//  este en vigor:
//      pm2 jlist        -> pm2_env.<campo>   (estado vivo)
//      ~/.pm2/dump.pm2  -> <campo>           (lo que se restaura al arrancar)
//  Si el dump no lo tiene, el cambio se pierde en el proximo reinicio.
//
//  ATENCION 2: COMPROBAR QUE UN LIMITE ESTA APLICADO NO ES COMPROBAR QUE PROTEGE
//
//  `max_memory_restart` vigila UNICAMENTE el proceso que PM2 arranco. Si aqui
//  el `script` es un envoltorio (npm, npx, yarn, pnpm, sh -c, un lanzador),
//  PM2 mide el envoltorio -- que no crece nunca -- y el servidor real es un
//  HIJO al que no mira. El limite entonces es DECORATIVO: esta puesto, sale en
//  `pm2 jlist`, sale en el dump, y no se disparara jamas.
//
//  Comprobado el 2026-08-30 auditando los 14 procesos vivos. 5 eran decorativos.
//  Uno de ellos era el limite de 512M que habiamos puesto NOSOTROS en
//  beshy-whisper tres dias antes, tras verificarlo en el estado vivo Y en el
//  dump. Lo verificamos todo menos si el numero apuntaba a algo que crece.
//
//  VERIFICACION CORRECTA, ademas de que el valor este en jlist y en el dump:
//      pm2 jlist  -> monit.memory   (lo que PM2 mide)
//      luego, el arbol real del proceso:
//          ps -o pid,ppid,rss,comm --ppid <pid>     (o recorrer /proc)
//      Si RSS(pm2) << RSS(arbol), el limite es DECORATIVO.
//
//  Ejemplos reales medidos ese dia:
//      beshy-whisper     PM2 medía  63 MB   arbol   349 MB   limite  512M
//      scraper-gmail     PM2 medía  82 MB   arbol  1732 MB   limite 1024M
//      deru-telegram     PM2 medía  70 MB   arbol   244 MB   limite  200M (rebasado)
//
//  Se arregla apuntando `script` al binario real en vez de al lanzador, y
//  aplicandolo con delete + start (ver ATENCION 1 arriba).
//
//  ATENCION 3: VERIFICAR UN CASO NO ES VERIFICAR EL SIGUIENTE
//
//  Modo de fallo repetido CINCO veces el 2026-08-30. Siempre igual: se
//  comprueba algo en un sitio, sale bien, y se aplica al de al lado SIN volver
//  a comprobarlo. El segundo caso es distinto y rompe.
//
//  El ejemplo caro: para quitar el envoltorio `npm start` de beshy-whisper se
//  verifico que en management-ttcamper `node_modules/.bin/next` es un fichero
//  JS ('#!/usr/bin/env node'). En beshy-whisper el MISMO fichero es un
//  envoltorio '#!/bin/sh'. PM2 lo ejecuto con node -> SyntaxError -> la app
//  quedo 'errored'. ~2 min de corte en un servicio de otro usuario.
//  La ruta buena ahi era './node_modules/next/dist/bin/next'.
//
//  Otro del mismo dia: un restaurador de crontab cuyo `sed` se probo en seco y
//  funcionaba, pero cuya GUARDA (`grep -q`) tenia un espacio de mas y nunca
//  coincidia. Escribio "ya estaba restaurado" siendo falso.
//
//  REGLA: comprobar CADA instancia, no la familia. En concreto, antes de
//  apuntar `script:` a un binario de node_modules/.bin:
//      head -1 <ruta>     ->  '#!/usr/bin/env node'  = vale
//                             '#!/bin/sh'            = NO vale, buscar el JS
//  Y al validar un script, probar tambien la rama que decide si actuar, no
//  solo la que actua.
//
//  ATENCION 4: UN LIMITE POR DEBAJO DEL USO NORMAL ES PEOR QUE NO TENER LIMITE
//
//  Antes de hacer EFECTIVO cualquier max_memory_restart, comprobar que esta
//  holgadamente POR ENCIMA del RSS estable del arbol. Un limite decorativo no
//  hace nada; uno mal dimensionado mete el servicio en bucle de reinicios.
//
//  Caso real (2026-08-31): deru-telegram tiene limite de 200M. Su arbol lleva
//  32 h medido cada 15 min y es PLANO en 244 MB (suelo 242-243, pendiente
//  -0,02 MB/h, sin fuga). Es decir: el limite esta un 22% POR DEBAJO de su
//  tamano de trabajo normal. Mientras fue decorativo daba igual. El dia que se
//  apunte al proceso real, reiniciaria el servicio cada pocos minutos desde el
//  primer arranque, y pareceria una fuga cuando no lo es.
//
//  ORDEN CORRECTO al arreglar un limite decorativo:
//    1. medir el RSS estable del ARBOL durante horas (no una foto suelta)
//    2. fijar el limite con margen sobre ese valor (2-3x esta bien)
//    3. y SOLO ENTONCES apuntar `script` al proceso real
//  Hacerlo al reves convierte un problema latente en una caida inmediata.
// ============================================================================




module.exports = {
  apps: [{
    name: 'beshy-whisper',
    // ARREGLO 2026-08-30: antes era `script: 'npm', args: 'start'`, que encadena
    //     npm start (64 MB) -> sh -c next start -> next-server (285 MB)
    // y PM2 medía el PRIMERO. El limite de 512M puesto el 27-ago era DECORATIVO
    // pese a estar verificado en jlist Y en el dump: vigilaba el proceso que no
    // crece. Apuntando al binario real, PM2 mide el servidor.
    //
    // OJO: NO usar 'node_modules/.bin/next'. En esta instalacion ese fichero es
    // un envoltorio /bin/sh, y PM2 lo ejecuta con node -> SyntaxError y la app
    // queda 'errored'. (Comprobado en produccion el 2026-08-30, ~2 min de corte.)
    // Hay que apuntar al JS real, que si empieza por '#!/usr/bin/env node'.
    script: './node_modules/next/dist/bin/next',
    args: 'start -p 4000',
    cwd: __dirname,
    env_file: '.env.local',
    // Añadido 2026-08-27: único proceso pm2 activo sin techo de memoria.
    // RSS observado ~78 MB; 512 MB deja ~6,5x de margen.
    max_memory_restart: '512M'
  }]
};
