import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const [which='game/engine',years='1',seed='20270103',genre='xianxia']=process.argv.slice(2);
const {createCampaign}=await import(pathToFileURL(resolve(which,'integral-engine.mjs'))),{totals,populationTotal}=await import(pathToFileURL(resolve(which,'integral-world.mjs')));
const begin=performance.now(),initial=createCampaign({seed:Number(seed),prologueYears:0,genre,ruleset:'integrated'}).save().world, elapsedInit=performance.now()-begin;
const start=performance.now(),game=createCampaign({seed:Number(seed),prologueYears:Number(years),genre,ruleset:'integrated'}),elapsed=performance.now()-start,save=game.save();const i=totals(initial),f=totals(save.world),metric=save.world.metrics;const ledger=Object.fromEntries(Object.keys(i).map(k=>[k,f[k]-i[k]===metric.created[k]-metric.consumed[k]-metric.lost[k]]));
const out={implementation:which,years:Number(years),seed:Number(seed),genre,elapsedMs:elapsed,initMs:elapsedInit,userCpuMs:process.cpuUsage().user/1000,systemCpuMs:process.cpuUsage().system/1000,rss:process.memoryUsage().rss,stateHash:save.stateHash,hash: createHash('sha256').update(JSON.stringify(save)).digest('hex'),events:save.world.events.length,eventsHash:createHash('sha256').update(JSON.stringify(save.world.events)).digest('hex'),archive:save.world.archive,population:game.summary().population,populationLedger:populationTotal(save.world)-populationTotal(initial)===metric.births-metric.deaths,ledger,saveBytes:Buffer.byteLength(JSON.stringify(save)),metrics:metric,actorStates:game.summary().actors};console.log(JSON.stringify(out));
if(!Object.values(ledger).every(Boolean)||!out.populationLedger)process.exitCode=1;
