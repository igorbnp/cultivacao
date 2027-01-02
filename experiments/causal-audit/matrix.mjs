import {runAudit, mutants} from './audit.mjs';
let failed=false;
for(const variant of ['real',...mutants]){
 const results=runAudit(variant), killed=results.filter(x=>!x.pass);
 if((variant==='real' && killed.length) || (variant!=='real' && !killed.length))failed=true;
 console.log(JSON.stringify({variant,checks:results.length,passes:results.length-killed.length,rejections:killed.map(x=>x.name)}));
}
process.exitCode=failed?1:0;
