'use strict';
const assert=require('node:assert/strict');
const {samples,roles,question,propose,cleanClaim,won}=require('../docs/diagnosis.js');
for(const [id,s] of samples.entries()){
 const r=propose(s.a)
 assert.equal(r.items.length,3)
 assert.equal(r.industry,id)
 assert.match(r.items[0].name,/老板/)
 assert.match(r.items[1].name,/销冠/)
 assert.ok(r.items[2].name.includes(['续约','验收','量房'][id]))
 for(const x of r.items){
   assert.equal(x.fees[0],3000*x.days[0])
   assert.equal(x.fees[1],3000*x.days[1])
   assert.ok(x.test&&x.owner&&x.input)
 }
 for(const role of roles){
    const a=[role,...s.a.slice(1)]
    assert.equal(propose(a).role,role)
    assert.equal(new Set(a.map((_,n)=>question(a,n).q)).size,10)
    assert.equal(question(a,10),null)
 }
}
for(const v of ['能不能保证利润','每月多赚三万','ROI 翻番','多久回本','能帮我省下10万吗','每月多卖三套','每单少付500元','翻两番','营 收＋10%','年收入保证','稳赚','成本减半'])assert(!cleanClaim(v).includes(v),v)
assert(!won({stage:'已约演示',proof:'演示表'}))
assert(!won({stage:'已签订单',proof:''}))
assert(won({stage:'已签订单',proof:'试点订单已核验',checked:true}))
let a=samples[0].a.slice()
a[6]='无授权'
assert.match(propose(a).gate,/虚构/)
a[6]='经授权的脱敏样例'
a[8]='3000 元'
assert.match(propose(a).gate,/预算/)
a[8]='未知'
a[7]='无权签约，需报老板'
assert.equal(propose(a).direct,false)
a=samples[0].a.slice();a[4]='老板没明确支持'
assert.match(question(a,9).q,/一号位/)
assert.match(propose(a).gate,/先约/)
console.log('角色、三行业、十问、三项工期与报价、收益红线、无授权、成交凭证验证通过')
