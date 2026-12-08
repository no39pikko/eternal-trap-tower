// node sim/tune.js '<ETT_TUNE json>' [fishEvery] [catalysts]  -> runs sim.js quietly with overrides
globalThis.ETT_TUNE = JSON.parse(process.argv[2] || '{}');
process.env.SIM_QUIET = '1';
process.argv = [process.argv[0], 'sim', '8', '2', process.argv[3] ?? '12', process.argv[4] ?? '1'];
require('./sim.js');
