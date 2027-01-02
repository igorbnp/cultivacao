import test from 'node:test';
import assert from 'node:assert/strict';
import {runAudit,cases,mutants} from './audit.mjs';
for (const [name,run] of cases) test(name,()=>run('real'));
for (const mutant of mutants) test('negative control: '+mutant,()=>assert.ok(runAudit(mutant).some(x=>!x.pass),'mutant survived'));
