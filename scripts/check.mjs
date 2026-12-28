// Syntax-checks every game module; works the same in any shell.
import {readdirSync} from 'node:fs';import {spawnSync} from 'node:child_process';
const files=readdirSync('dist').filter(f=>f.endsWith('.js'));let failed=0;
for(const f of files)if(spawnSync(process.execPath,['--check',`dist/${f}`],{stdio:'inherit'}).status)failed++;
console.log(`${files.length-failed}/${files.length} modules parse`);process.exit(failed?1:0);
