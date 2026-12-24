import test from 'node:test'
import assert from 'node:assert/strict'
import {analyze,speeds,presets} from './orbit.ts'
const {circular,escape}=speeds(400)
test('ISS scale',()=>{
 const x=analyze(400,circular)
 assert.ok(Math.abs(x.period-5545)<3 && Math.abs(x.acceleration-8.694)<0.01)
})
test('all presets use full precision',()=>{
 for(const h of Object.values(presets)) assert.equal(analyze(h,speeds(h).circular).kind,'circular')
})
test('suborbital',()=>{for(const v of [0,2,4,6]) assert.equal(analyze(400,v).kind,'impact')})
test('ellipse',()=>assert.equal(analyze(400,9).kind,'elliptical'))
test('threshold',()=>assert.equal(analyze(400,escape).kind,'parabolic'))
test('unbound',()=>assert.equal(analyze(400,12).kind,'hyperbolic'))
test('radial direction matters',()=>{
 assert.equal(analyze(400,12,-90).kind,'impact')
 assert.equal(analyze(400,12,90).kind,'hyperbolic')
})
test('mass scaling',()=>assert.equal(speeds(400,4).circular,2*circular))
test('invalid inputs',()=>assert.throws(()=>analyze(400,NaN),RangeError))
