// Grid search over world balance: node sim/grid.js
const { execFileSync } = require('child_process');
const configs = JSON.parse(process.argv[2]);
for (const c of configs) {
  const out = execFileSync('node', ['-e', `globalThis.ETT_TUNE={world:${JSON.stringify(c)}};process.argv[2]='12';process.argv[3]='2';require('./sim/sim.js')`], { encoding: 'utf8' });
  const worlds = out.split('\n').filter((l) => l.includes('WORLD'));
  const goal = out.split('\n').find((l) => l.includes('GOAL')) || 'no goal';
  const sample = worlds.filter((_, i) => i % 5 === 4).map((l) => l.replace(/\s+/g, ' ').replace(/\[ ?/, '').replace(/\] WORLD/, ' W').replace(/\(run took /, '(').trim());
  console.log(JSON.stringify(c), '\n  ', sample.join(' | '), '\n  ', goal.trim(), '\n');
}
