import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root=fileURLToPath(new URL('.',import.meta.url));
await build({
  absWorkingDir:root,
  stdin:{
    contents:[
      "export { World } from './src/world.js';",
      "export { Joystick } from './src/pointer.js';",
      "export { loadRace, discard } from './src/race.js';"
    ].join('\n'),
    resolveDir:root,loader:'js'
  },
  bundle:true,format:'esm',minify:true,legalComments:'none',
  target:['chrome96','safari15','firefox97'],
  loader:{'.glsl':'text','.vert':'text','.frag':'text'},
  banner:{js:'/*! The Last Lap | Three.js, meshoptimizer, fflate | See /notices.txt */'},
  outfile:join(root,'../web/assets/engine.js'),
  logLevel:'info'
});
